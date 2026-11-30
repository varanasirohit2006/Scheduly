import { GoogleGenAI } from "@google/genai";
import { Response } from "express";
import mongoose from "mongoose";
import cloudinary from "../config/cloudinary.js";
import { AuthRequest } from "../middleware/authmiddleware.js";
import { Generation } from "../models/Generation.js";
import { Post } from "../models/Post.js";
import { isValidPlatform, Platform } from "../utils/platforms.js";
import {
    extractErrorMessage,
    parseAndValidatePlatforms,
    parseGeminiJson,
    parsePlatformContents,
    PlatformContentsMap,
    publishToZernio,
    resolveConnectedZernioPlatforms,
} from "../utils/postHelpers.js";

const GEMINI_MODEL = "gemma-4-31b-it";
const IMMEDIATE_PUBLISH_WINDOW_MS = 60_000;
const BEST_SLOT_MIN_GAP_MS = 60 * 60 * 1000;

// Helper: Generate image URL via Pollinations.ai (free, no API key needed)
const generateImageUrl = (prompt: string): string => {
    const truncated = prompt.length > 500 ? prompt.substring(0, 500) : prompt;
    const encoded = encodeURIComponent(truncated);
    return `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&nologo=true`;
};

const getGeminiClient = (): GoogleGenAI | null => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({ apiKey });
};

const clampScore = (val: unknown, fallback = 70): number => {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(100, Math.max(0, Math.round(num)));
};

const truncateTweet = (text: string, maxLen = 280): string => {
    const trimmed = text.trim();
    if (trimmed.length <= maxLen) return trimmed;
    const slice = trimmed.slice(0, maxLen - 3);
    const lastSpace = slice.lastIndexOf(" ");
    if (lastSpace > maxLen * 0.6) {
        return `${slice.slice(0, lastSpace).trimEnd()}...`;
    }
    return `${slice.trimEnd()}...`;
};

// POST /api/posts/generate
export const generatePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { prompt, tone, generateImage } = req.body;

        if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
            res.status(400).json({ message: "Prompt is required" });
            return;
        }

        const ai = getGeminiClient();
        if (!ai) {
            res.status(500).json({ message: "Gemini API key is missing. Please add GEMINI_API_KEY to .env file" });
            return;
        }

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Generate a social media post based on this prompt: "${prompt}". Tone: ${tone || "professional"}. Include relevant hashtags. Return only the post text, no extra commentary.`,
        });

        const content = response.text || "";

        if (!content.trim()) {
            res.status(500).json({ message: "AI returned empty content. Please try again with a different prompt." });
            return;
        }

        let mediaUrl: string | undefined;
        let mediaType: "image" | "video" | undefined;

        if (generateImage !== false) {
            const imagePrompt = `Social media post image: ${prompt}, professional, high quality, vibrant`;
            mediaUrl = generateImageUrl(imagePrompt);
            mediaType = "image";
        }

        const generation = await Generation.create({
            user: req.user._id,
            prompt,
            content,
            mediaUrl,
            mediaType,
            tone: tone || "professional",
        });

        res.status(201).json({
            message: "Post generated successfully",
            generation,
        });
    } catch (error: unknown) {
        console.error("Error generating post:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to generate post") });
    }
};

// GET /api/posts/generations
export const getGenerations = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const generations = await Generation.find({ user: req.user._id })
            .sort({ createdAt: -1 });
        res.json({ generations });
    } catch (error: unknown) {
        console.error("Error fetching generations:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to fetch generations") });
    }
};

// GET /api/posts/
export const getPosts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const posts = await Post.find({ user: req.user._id })
            .sort({ createdAt: -1 });
        res.json({ posts });
    } catch (error: unknown) {
        console.error("Error fetching posts:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to fetch posts") });
    }
};

// POST /api/posts/adapt
export const adaptPost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { content, platforms } = req.body;

        if (!content || typeof content !== "string" || !content.trim()) {
            res.status(400).json({ message: "Post content is required" });
            return;
        }

        const { platforms: normalizedPlatforms, error: platformError } = parseAndValidatePlatforms(platforms);
        if (platformError) {
            res.status(400).json({ message: platformError });
            return;
        }

        const ai = getGeminiClient();
        if (!ai) {
            res.status(500).json({ message: "Gemini API key is missing. Please add GEMINI_API_KEY to .env file" });
            return;
        }

        const prompt = `Adapt the following social media draft separately for each requested platform: ${normalizedPlatforms.join(", ")}.

Original draft:
"""
${content.trim()}
"""

Platform guidelines:
- twitter: Punchy, concise, strictly <= 280 characters total (including spaces and hashtags), max 1-2 hashtags.
- linkedin / linkedin_page: Professional, structured with clear line breaks, insightful hook and subtle CTA, 3-5 relevant hashtags at the end.
- instagram / instagram_business: Engaging opening hook, visual storytelling tone, readable spacing, 5-8 relevant hashtags at the end.
- facebook / facebook_page: Warm, conversational, community-oriented with an engaging question or CTA, 1-3 hashtags.

Return ONLY valid JSON with no extra prose in this exact shape:
{
  "adapted": {
    ${normalizedPlatforms.map((p) => `"${p}": "..."`).join(",\n    ")}
  }
}`;

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: prompt,
        });

        const rawText = response.text || "";
        const parsed = parseGeminiJson<Record<string, unknown>>(rawText);
        const rawAdapted =
            parsed.adapted && typeof parsed.adapted === "object" && !Array.isArray(parsed.adapted)
                ? (parsed.adapted as Record<string, unknown>)
                : parsed;

        const adapted: Record<string, string> = {};
        for (const platform of normalizedPlatforms) {
            const candidate = rawAdapted[platform];
            let caption = typeof candidate === "string" && candidate.trim()
                ? candidate.trim()
                : content.trim();

            if (platform === "twitter") {
                caption = truncateTweet(caption, 280);
            }
            adapted[platform] = caption;
        }

        res.json({ adapted });
    } catch (error: unknown) {
        console.error("Error adapting post:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to adapt post for platforms") });
    }
};

// POST /api/posts
export const schedulePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { content, platforms, scheduledFor, platformContents: rawPlatformContents } = req.body;

        if (!content || typeof content !== "string" || !content.trim()) {
            res.status(400).json({ message: "Post content is required" });
            return;
        }

        const { platforms: normalizedPlatforms, error: platformError } = parseAndValidatePlatforms(platforms);
        if (platformError) {
            res.status(400).json({ message: platformError });
            return;
        }

        const { platformContents, error: platformContentsError } = parsePlatformContents(rawPlatformContents);
        if (platformContentsError) {
            res.status(400).json({ message: platformContentsError });
            return;
        }

        const scheduleDate = new Date(scheduledFor);
        if (!scheduledFor || Number.isNaN(scheduleDate.getTime())) {
            res.status(400).json({ message: "Invalid schedule date" });
            return;
        }

        let mediaUrl: string | undefined = req.body.mediaUrl;
        let mediaType: "image" | "video" | undefined = req.body.mediaType;

        if (mediaType && !["image", "video"].includes(mediaType)) {
            mediaType = undefined;
        }

        if (req.file) {
            const result = await new Promise<{ secure_url: string; resource_type: string }>((resolve, reject) => {
                const stream = cloudinary.uploader.upload_stream(
                    { resource_type: "auto", folder: "social-scheduler" },
                    (error, uploadResult) => {
                        if (error || !uploadResult) reject(error || new Error("Cloudinary upload failed"));
                        else resolve(uploadResult);
                    }
                );
                stream.end(req.file!.buffer);
            });

            mediaUrl = result.secure_url;
            mediaType = result.resource_type === "video" ? "video" : "image";
        }

        const { zernioPlatforms, missingPlatforms } = await resolveConnectedZernioPlatforms(
            req.user._id,
            normalizedPlatforms
        );

        if (missingPlatforms.length > 0) {
            res.status(400).json({
                message: `No connected account found for: ${missingPlatforms.join(", ")}. Please connect these accounts first.`,
            });
            return;
        }

        if (zernioPlatforms.length === 0) {
            res.status(400).json({
                message: "No connected accounts with valid provider credentials found for the selected platforms.",
            });
            return;
        }

        const publishNow = scheduleDate.getTime() <= Date.now() + IMMEDIATE_PUBLISH_WINDOW_MS;
        let zernioPostId: string | undefined;

        if (publishNow) {
            zernioPostId = await publishToZernio({
                content: content.trim(),
                zernioPlatforms,
                platformContents,
                mediaUrl,
                mediaType,
            });
        }

        const post = await Post.create({
            user: req.user._id,
            content: content.trim(),
            ...(platformContents ? { platformContents } : {}),
            platforms: normalizedPlatforms,
            mediaUrl,
            mediaType,
            scheduledFor: scheduleDate,
            status: publishNow ? "published" : "scheduled",
            zernioPostId,
        });

        res.status(201).json(post);
    } catch (error: unknown) {
        console.error("Error scheduling post:", error);
        res.status(500).json({ message: extractErrorMessage(error) });
    }
};

// PATCH /api/posts/:id
export const updatePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const id = String(req.params.id);
        if (!mongoose.Types.ObjectId.isValid(id)) {
            res.status(400).json({ message: "Invalid post ID" });
            return;
        }

        const post = await Post.findOne({ _id: id, user: req.user._id });
        if (!post) {
            res.status(404).json({ message: "Post not found" });
            return;
        }

        if (post.status === "published" || post.status === "publishing") {
            res.status(post.status === "publishing" ? 409 : 400).json({
                message: `Cannot edit a post that is ${post.status}`,
            });
            return;
        }

        const { content, platformContents: rawPlatformContents, platforms, scheduledFor } = req.body;

        if (content !== undefined) {
            if (typeof content !== "string" || !content.trim()) {
                res.status(400).json({ message: "Post content cannot be empty" });
                return;
            }
            post.content = content.trim();
        }

        if (platforms !== undefined) {
            const { platforms: normalizedPlatforms, error: platformError } = parseAndValidatePlatforms(platforms);
            if (platformError) {
                res.status(400).json({ message: platformError });
                return;
            }
            const { missingPlatforms, zernioPlatforms } = await resolveConnectedZernioPlatforms(
                req.user._id,
                normalizedPlatforms
            );
            if (missingPlatforms.length > 0) {
                res.status(400).json({
                    message: `No connected account found for: ${missingPlatforms.join(", ")}. Please connect these accounts first.`,
                });
                return;
            }
            if (zernioPlatforms.length === 0) {
                res.status(400).json({
                    message: "No connected accounts with valid provider credentials found for the selected platforms.",
                });
                return;
            }
            post.platforms = normalizedPlatforms;
        }

        if (rawPlatformContents !== undefined) {
            if (rawPlatformContents === null || rawPlatformContents === "") {
                post.set("platformContents", undefined);
            } else {
                const { platformContents, error: platformContentsError } = parsePlatformContents(rawPlatformContents);
                if (platformContentsError) {
                    res.status(400).json({ message: platformContentsError });
                    return;
                }
                post.set("platformContents", platformContents);
            }
        }

        if (scheduledFor !== undefined) {
            const scheduleDate = new Date(scheduledFor);
            if (Number.isNaN(scheduleDate.getTime())) {
                res.status(400).json({ message: "Invalid schedule date" });
                return;
            }
            post.scheduledFor = scheduleDate;
        }

        const shouldPublishNow =
            post.scheduledFor.getTime() <= Date.now() + IMMEDIATE_PUBLISH_WINDOW_MS &&
            (scheduledFor !== undefined || post.status !== "draft");

        if (shouldPublishNow) {
            const { zernioPlatforms, missingPlatforms } = await resolveConnectedZernioPlatforms(
                req.user._id,
                post.platforms
            );

            if (missingPlatforms.length > 0) {
                res.status(400).json({
                    message: `No connected account found for: ${missingPlatforms.join(", ")}.`,
                });
                return;
            }

            if (zernioPlatforms.length === 0) {
                res.status(400).json({
                    message: "No connected accounts with valid provider credentials found for the selected platforms.",
                });
                return;
            }

            try {
                const zernioPostId = await publishToZernio({
                    content: post.content,
                    zernioPlatforms,
                    platformContents: post.platformContents,
                    mediaUrl: post.mediaUrl ?? undefined,
                    mediaType: post.mediaType ?? undefined,
                });
                post.status = "published";
                post.zernioPostId = zernioPostId;
                await post.save();
                res.json(post);
                return;
            } catch (publishErr: unknown) {
                post.status = "failed";
                await post.save();
                res.status(500).json({
                    message: extractErrorMessage(publishErr, "Failed to publish updated post"),
                    post,
                });
                return;
            }
        }

        if (post.status === "failed" || (post.status === "draft" && scheduledFor !== undefined)) {
            post.status = "scheduled";
        }

        await post.save();
        res.json(post);
    } catch (error: unknown) {
        console.error("Error updating post:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to update post") });
    }
};

// DELETE /api/posts/:id
export const deletePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const id = String(req.params.id);
        if (!mongoose.Types.ObjectId.isValid(id)) {
            res.status(400).json({ message: "Invalid post ID" });
            return;
        }

        const post = await Post.findOne({ _id: id, user: req.user._id });
        if (!post) {
            res.status(404).json({ message: "Post not found" });
            return;
        }

        if (post.status === "publishing") {
            res.status(409).json({ message: "Cannot delete a post while it is currently publishing" });
            return;
        }

        await post.deleteOne();
        res.json({ message: "Post deleted successfully" });
    } catch (error: unknown) {
        console.error("Error deleting post:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to delete post") });
    }
};

// POST /api/posts/:id/retry
export const retryPost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const id = String(req.params.id);
        if (!mongoose.Types.ObjectId.isValid(id)) {
            res.status(400).json({ message: "Invalid post ID" });
            return;
        }

        const post = await Post.findOneAndUpdate(
            { _id: id, user: req.user._id, status: "failed" },
            { $set: { status: "publishing" } },
            { returnDocument: "after" }
        );

        if (!post) {
            const existing = await Post.findOne({ _id: id, user: req.user._id });
            if (!existing) {
                res.status(404).json({ message: "Post not found" });
                return;
            }
            res.status(400).json({
                message: `Only failed posts can be retried (current status: ${existing.status})`,
            });
            return;
        }

        const { zernioPlatforms, missingPlatforms } = await resolveConnectedZernioPlatforms(
            req.user._id,
            post.platforms
        );

        if (missingPlatforms.length > 0 || zernioPlatforms.length === 0) {
            post.status = "failed";
            await post.save();
            res.status(400).json({
                message:
                    missingPlatforms.length > 0
                        ? `No connected account found for: ${missingPlatforms.join(", ")}.`
                        : "No connected accounts with valid provider credentials found for this post.",
                post,
            });
            return;
        }

        try {
            const zernioPostId = await publishToZernio({
                content: post.content,
                zernioPlatforms,
                platformContents: post.platformContents,
                mediaUrl: post.mediaUrl ?? undefined,
                mediaType: post.mediaType ?? undefined,
            });

            post.status = "published";
            post.zernioPostId = zernioPostId;
            await post.save();
            res.json(post);
        } catch (publishErr: unknown) {
            post.status = "failed";
            await post.save();
            res.status(500).json({
                message: extractErrorMessage(publishErr, "Failed to retry publishing post"),
                post,
            });
        }
    } catch (error: unknown) {
        console.error("Error retrying post:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to retry post") });
    }
};

// POST /api/posts/campaign
export const generateCampaign = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { topic, tone, days, platforms, startDate, generateImages } = req.body;

        if (!topic || typeof topic !== "string" || !topic.trim()) {
            res.status(400).json({ message: "Campaign topic is required" });
            return;
        }

        const clampedDays = Math.min(7, Math.max(2, Math.round(Number(days) || 3)));

        let targetPlatforms: Platform[] = ["linkedin", "twitter"];
        if (platforms !== undefined && !(Array.isArray(platforms) && platforms.length === 0)) {
            const { platforms: validated, error: platformError } = parseAndValidatePlatforms(platforms);
            if (platformError) {
                res.status(400).json({ message: platformError });
                return;
            }
            targetPlatforms = validated;
        }

        let baseStartDate: Date;
        if (startDate !== undefined && startDate !== null && String(startDate).trim() !== "") {
            const rawStart = String(startDate).trim();
            baseStartDate = /^\d{4}-\d{2}-\d{2}$/.test(rawStart)
                ? new Date(`${rawStart}T09:00:00`)
                : new Date(rawStart);
            if (Number.isNaN(baseStartDate.getTime())) {
                res.status(400).json({ message: "Invalid start date" });
                return;
            }
        } else {
            baseStartDate = new Date();
            baseStartDate.setDate(baseStartDate.getDate() + 1);
            baseStartDate.setHours(9, 0, 0, 0);
        }

        const ai = getGeminiClient();
        if (!ai) {
            res.status(500).json({ message: "Gemini API key is missing. Please add GEMINI_API_KEY to .env file" });
            return;
        }

        const twitterOnly = targetPlatforms.length === 1 && targetPlatforms[0] === "twitter";
        const prompt = `Create a cohesive ${clampedDays}-day social media campaign on the topic: "${topic.trim()}".
Tone: ${tone || "professional"}.
Target platforms: ${targetPlatforms.join(", ")}.
${twitterOnly ? "Keep each post's content strictly under 280 characters." : "Include a strong hook, value/insight, clear CTA, and 2-4 relevant hashtags in each post."}

Make each day build naturally on the previous day (e.g., teaser/problem, key benefit/story, social proof/deep dive, actionable tip, launch/CTA).

Return ONLY valid JSON with no extra commentary in this exact structure:
{
  "campaign": [
    {
      "day": 1,
      "title": "Short theme title",
      "angle": "Strategic angle for this day",
      "content": "Full ready-to-publish post caption with hashtags",
      "imagePrompt": "Concise visual description for an accompanying social media image"
    }
  ]
}`;

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: prompt,
        });

        const parsed = parseGeminiJson<{ campaign?: Array<Record<string, unknown>> }>(response.text || "");
        const rawItems = Array.isArray(parsed)
            ? (parsed as Array<Record<string, unknown>>)
            : Array.isArray(parsed?.campaign)
            ? parsed.campaign
            : [];

        if (rawItems.length === 0) {
            res.status(500).json({ message: "AI did not return any campaign posts. Please try again." });
            return;
        }

        const shouldGenerateImages = generateImages !== false;
        const nowMs = Date.now();

        const campaign = Array.from({ length: clampedDays }, (_, index) => {
            const item = rawItems[index] || rawItems[rawItems.length - 1];
            const slotDate = new Date(baseStartDate.getTime() + index * 24 * 60 * 60 * 1000);
            if (index === 0 && slotDate.getTime() <= nowMs + 5 * 60 * 1000) {
                slotDate.setTime(nowMs + 60 * 60 * 1000);
            }

            const title =
                typeof item.title === "string" && item.title.trim()
                    ? item.title.trim()
                    : `Day ${index + 1}: ${topic.trim()}`;
            const angle =
                typeof item.angle === "string" && item.angle.trim()
                    ? item.angle.trim()
                    : "Audience engagement & value";
            let content =
                typeof item.content === "string" && item.content.trim()
                    ? item.content.trim()
                    : `${topic.trim()} — Day ${index + 1}`;
            if (twitterOnly) {
                content = truncateTweet(content, 280);
            }

            const imgPrompt =
                typeof item.imagePrompt === "string" && item.imagePrompt.trim()
                    ? item.imagePrompt.trim()
                    : `Social media campaign graphic for ${topic.trim()}: ${title}, modern, high quality`;

            return {
                day: index + 1,
                title,
                angle,
                content,
                scheduledFor: slotDate.toISOString(),
                ...(shouldGenerateImages
                    ? {
                          mediaUrl: generateImageUrl(imgPrompt),
                          mediaType: "image" as const,
                      }
                    : {}),
            };
        });

        res.json({ campaign });
    } catch (error: unknown) {
        console.error("Error generating campaign:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to generate campaign") });
    }
};

// POST /api/posts/bulk
export const bulkSchedulePosts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { posts } = req.body;

        if (!Array.isArray(posts) || posts.length === 0) {
            res.status(400).json({ message: "At least one post is required for bulk scheduling" });
            return;
        }

        if (posts.length > 30) {
            res.status(400).json({ message: "Cannot bulk schedule more than 30 posts at once" });
            return;
        }

        interface NormalizedBulkItem {
            content: string;
            platformContents?: PlatformContentsMap;
            platforms: Platform[];
            scheduledFor: Date;
            mediaUrl?: string;
            mediaType?: "image" | "video";
        }

        const normalizedItems: NormalizedBulkItem[] = [];
        const allPlatformsSet = new Set<Platform>();

        for (let i = 0; i < posts.length; i++) {
            const entry = posts[i];
            if (!entry || typeof entry !== "object") {
                res.status(400).json({ message: `Post #${i + 1} is invalid` });
                return;
            }

            if (!entry.content || typeof entry.content !== "string" || !entry.content.trim()) {
                res.status(400).json({ message: `Post #${i + 1} content is required` });
                return;
            }

            const { platforms: itemPlatforms, error: platformError } = parseAndValidatePlatforms(entry.platforms);
            if (platformError) {
                res.status(400).json({ message: `Post #${i + 1}: ${platformError}` });
                return;
            }

            const { platformContents, error: platformContentsError } = parsePlatformContents(entry.platformContents);
            if (platformContentsError) {
                res.status(400).json({ message: `Post #${i + 1}: ${platformContentsError}` });
                return;
            }

            const scheduleDate = new Date(entry.scheduledFor);
            if (!entry.scheduledFor || Number.isNaN(scheduleDate.getTime())) {
                res.status(400).json({ message: `Post #${i + 1} has an invalid schedule date` });
                return;
            }

            let mediaType: "image" | "video" | undefined =
                entry.mediaType === "image" || entry.mediaType === "video" ? entry.mediaType : undefined;
            const mediaUrl =
                typeof entry.mediaUrl === "string" && entry.mediaUrl.trim() ? entry.mediaUrl.trim() : undefined;
            if (!mediaUrl) {
                mediaType = undefined;
            }

            itemPlatforms.forEach((p) => allPlatformsSet.add(p));
            normalizedItems.push({
                content: entry.content.trim(),
                platformContents,
                platforms: itemPlatforms,
                scheduledFor: scheduleDate,
                mediaUrl,
                mediaType,
            });
        }

        const allPlatforms = Array.from(allPlatformsSet);
        const { zernioPlatforms, missingPlatforms } = await resolveConnectedZernioPlatforms(
            req.user._id,
            allPlatforms
        );

        if (missingPlatforms.length > 0) {
            res.status(400).json({
                message: `No connected account found for: ${missingPlatforms.join(", ")}. Please connect these accounts first.`,
            });
            return;
        }

        const zernioMap = new Map<string, { platform: string; accountId: string }>();
        for (const zp of zernioPlatforms) {
            zernioMap.set(zp.platform, zp);
        }

        for (const item of normalizedItems) {
            const missingCreds = item.platforms.filter((p) => !zernioMap.has(p));
            if (missingCreds.length > 0) {
                res.status(400).json({
                    message: `No connected accounts with valid provider credentials found for: ${missingCreds.join(", ")}.`,
                });
                return;
            }
        }

        const createdPosts = [];
        for (const item of normalizedItems) {
            const publishNow = item.scheduledFor.getTime() <= Date.now() + IMMEDIATE_PUBLISH_WINDOW_MS;
            let zernioPostId: string | undefined;

            if (publishNow) {
                const itemZernioPlatforms = item.platforms
                    .map((p) => zernioMap.get(p))
                    .filter((v): v is { platform: string; accountId: string } => Boolean(v));

                zernioPostId = await publishToZernio({
                    content: item.content,
                    zernioPlatforms: itemZernioPlatforms,
                    platformContents: item.platformContents,
                    mediaUrl: item.mediaUrl,
                    mediaType: item.mediaType,
                });
            }

            const post = await Post.create({
                user: req.user._id,
                content: item.content,
                ...(item.platformContents ? { platformContents: item.platformContents } : {}),
                platforms: item.platforms,
                mediaUrl: item.mediaUrl,
                mediaType: item.mediaType,
                scheduledFor: item.scheduledFor,
                status: publishNow ? "published" : "scheduled",
                zernioPostId,
            });
            createdPosts.push(post);
        }

        res.status(201).json({
            message: `Successfully scheduled ${createdPosts.length} post(s)`,
            posts: createdPosts,
        });
    } catch (error: unknown) {
        console.error("Error bulk scheduling posts:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to bulk schedule posts") });
    }
};

// GET /api/posts/best-slots
export const getBestSlots = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const count = Math.min(12, Math.max(1, Math.round(Number(req.query.count) || 5)));

        let targetPlatforms: Platform[] = ["twitter", "linkedin", "instagram", "facebook"];
        if (typeof req.query.platforms === "string" && req.query.platforms.trim()) {
            const requested = req.query.platforms
                .split(",")
                .map((p) => p.trim().toLowerCase())
                .filter(isValidPlatform);
            if (requested.length > 0) {
                targetPlatforms = Array.from(new Set(requested));
            }
        }

        const now = new Date();
        const horizon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const queryStart = new Date(now.getTime() - BEST_SLOT_MIN_GAP_MS);

        const existingScheduled = await Post.find({
            user: req.user._id,
            status: "scheduled",
            scheduledFor: { $gte: queryStart, $lte: new Date(horizon.getTime() + BEST_SLOT_MIN_GAP_MS) },
        }).select("scheduledFor platforms");

        const existingTimestamps = existingScheduled.map((p) => new Date(p.scheduledFor).getTime());
        const postsPerDayCount = new Map<string, number>();
        for (const ts of existingTimestamps) {
            const key = new Date(ts).toDateString();
            postsPerDayCount.set(key, (postsPerDayCount.get(key) || 0) + 1);
        }

        const platformWindows: Record<string, Array<{ hour: number; minute: number; baseScore: number; tag: string }>> = {
            linkedin: [
                { hour: 8, minute: 30, baseScore: 93, tag: "B2B morning commute" },
                { hour: 10, minute: 0, baseScore: 95, tag: "Mid-morning professional peak" },
                { hour: 12, minute: 0, baseScore: 89, tag: "Lunch break scroll" },
                { hour: 17, minute: 0, baseScore: 86, tag: "End-of-workday wrap-up" },
            ],
            twitter: [
                { hour: 9, minute: 0, baseScore: 94, tag: "Morning news & tech spike" },
                { hour: 12, minute: 30, baseScore: 91, tag: "Midday feed velocity" },
                { hour: 15, minute: 0, baseScore: 88, tag: "Afternoon engagement wave" },
                { hour: 18, minute: 0, baseScore: 85, tag: "Evening conversation peak" },
            ],
            instagram: [
                { hour: 11, minute: 0, baseScore: 92, tag: "Late-morning discovery" },
                { hour: 13, minute: 30, baseScore: 90, tag: "Post-lunch visual browsing" },
                { hour: 18, minute: 30, baseScore: 95, tag: "Evening prime scroll" },
                { hour: 20, minute: 0, baseScore: 89, tag: "Nighttime high-reach window" },
            ],
            facebook: [
                { hour: 9, minute: 30, baseScore: 89, tag: "Morning community check-in" },
                { hour: 13, minute: 0, baseScore: 92, tag: "Afternoon engagement peak" },
                { hour: 16, minute: 0, baseScore: 88, tag: "Late-afternoon reach" },
                { hour: 19, minute: 0, baseScore: 90, tag: "Evening leisure browsing" },
            ],
        };

        const resolveBasePlatform = (p: Platform): string => p.replace(/_(page|business)$/, "");

        interface CandidateSlot {
            timestamp: number;
            scheduledFor: string;
            label: string;
            reason: string;
            score: number;
            dayKey: string;
        }

        const candidates: CandidateSlot[] = [];
        const minAllowedTs = now.getTime() + 30 * 60 * 1000;

        for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
            const baseDay = new Date(now);
            baseDay.setDate(now.getDate() + dayOffset);
            const dow = baseDay.getDay(); // 0=Sun .. 6=Sat
            const isMidWeek = dow >= 2 && dow <= 4; // Tue-Thu
            const isWeekend = dow === 0 || dow === 6;

            // Gather unique candidate hours across selected platforms + balanced cross-platform times
            const candidateTimes = new Map<string, { hour: number; minute: number; notes: string[] }>();
            for (const plat of targetPlatforms) {
                const windows = platformWindows[resolveBasePlatform(plat)] || platformWindows.twitter;
                for (const w of windows) {
                    const key = `${w.hour}:${w.minute}`;
                    const existing = candidateTimes.get(key);
                    if (existing) {
                        existing.notes.push(w.tag);
                    } else {
                        candidateTimes.set(key, { hour: w.hour, minute: w.minute, notes: [w.tag] });
                    }
                }
            }

            for (const { hour, minute, notes } of candidateTimes.values()) {
                const slotDate = new Date(baseDay);
                slotDate.setHours(hour, minute, 0, 0);
                const ts = slotDate.getTime();

                if (ts < minAllowedTs || ts > horizon.getTime()) continue;

                const hasConflict = existingTimestamps.some(
                    (existingTs) => Math.abs(existingTs - ts) < BEST_SLOT_MIN_GAP_MS
                );
                if (hasConflict) continue;

                let totalPlatformScore = 0;
                for (const plat of targetPlatforms) {
                    const base = resolveBasePlatform(plat);
                    const windows = platformWindows[base] || platformWindows.twitter;
                    const exact = windows.find((w) => w.hour === hour && w.minute === minute);
                    let pScore = exact ? exact.baseScore : 78;
                    if (base === "linkedin") {
                        if (isMidWeek) pScore += 4;
                        else if (isWeekend) pScore -= 12;
                    } else if (base === "twitter") {
                        if (dow === 3 || dow === 4) pScore += 3;
                        else if (dow === 0) pScore -= 6;
                    } else if (base === "instagram") {
                        if (dow === 3 || dow === 5 || dow === 6) pScore += 3;
                    } else if (base === "facebook") {
                        if (dow >= 3 && dow <= 5) pScore += 3;
                    }
                    totalPlatformScore += pScore;
                }

                const avgScore = totalPlatformScore / targetPlatforms.length;
                const dayKey = slotDate.toDateString();
                const dayLoadPenalty = (postsPerDayCount.get(dayKey) || 0) * 4;
                const finalScore = clampScore(avgScore - dayLoadPenalty, 75);

                const dayLabel =
                    dayOffset === 0
                        ? "Today"
                        : dayOffset === 1
                        ? "Tomorrow"
                        : slotDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
                const timeLabel = slotDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
                const platformNames = targetPlatforms
                    .map((p) => resolveBasePlatform(p))
                    .filter((v, idx, arr) => arr.indexOf(v) === idx)
                    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
                    .join(" & ");

                candidates.push({
                    timestamp: ts,
                    scheduledFor: slotDate.toISOString(),
                    label: `${dayLabel} · ${timeLabel}`,
                    reason: `${notes[0]} for ${platformNames} (conflict-free)`,
                    score: finalScore,
                    dayKey,
                });
            }
        }

        candidates.sort((a, b) => b.score - a.score || a.timestamp - b.timestamp);

        const selected: CandidateSlot[] = [];
        const selectedPerDay = new Map<string, number>();

        for (const candidate of candidates) {
            if (selected.length >= count) break;
            const conflictWithSelected = selected.some(
                (s) => Math.abs(s.timestamp - candidate.timestamp) < BEST_SLOT_MIN_GAP_MS
            );
            if (conflictWithSelected) continue;
            // Prefer spreading across different days before doubling up on a single day
            if ((selectedPerDay.get(candidate.dayKey) || 0) >= 2) continue;

            selected.push(candidate);
            selectedPerDay.set(candidate.dayKey, (selectedPerDay.get(candidate.dayKey) || 0) + 1);
        }

        // Fallback pass without per-day cap if user requested high count or has tight schedule
        if (selected.length < count) {
            for (const candidate of candidates) {
                if (selected.length >= count) break;
                if (selected.some((s) => Math.abs(s.timestamp - candidate.timestamp) < BEST_SLOT_MIN_GAP_MS)) {
                    continue;
                }
                selected.push(candidate);
            }
        }

        const slots = selected.map(({ scheduledFor, label, reason, score }) => ({
            scheduledFor,
            label,
            reason,
            score,
        }));

        res.json({ slots });
    } catch (error: unknown) {
        console.error("Error computing best slots:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to find optimal slots") });
    }
};

// POST /api/posts/coach
export const coachPost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { content, platforms } = req.body;

        if (!content || typeof content !== "string" || !content.trim()) {
            res.status(400).json({ message: "Post content is required for coaching" });
            return;
        }

        let targetPlatforms: Platform[] = ["linkedin", "twitter"];
        if (platforms !== undefined && !(Array.isArray(platforms) && platforms.length === 0)) {
            const { platforms: validated, error: platformError } = parseAndValidatePlatforms(platforms);
            if (platformError) {
                res.status(400).json({ message: platformError });
                return;
            }
            targetPlatforms = validated;
        }

        const ai = getGeminiClient();
        if (!ai) {
            res.status(500).json({ message: "Gemini API key is missing. Please add GEMINI_API_KEY to .env file" });
            return;
        }

        const twitterOnly = targetPlatforms.length === 1 && targetPlatforms[0] === "twitter";
        const prompt = `Evaluate this social media post draft for ${targetPlatforms.join(", ")}:

"""
${content.trim()}
"""

Score it from 0 to 100 on hook strength, clarity, call-to-action (cta), and hashtag usage, plus an overallScore.
Provide 3-4 concise, specific, actionable tips and 2-3 improved one-click rewrites ("quickFixes") with short labels (e.g., "Punchier Hook", "Stronger CTA", "Higher Clarity").
${twitterOnly ? "Keep every rewrittenContent strictly <= 280 characters." : ""}

Return ONLY valid JSON with no extra text in this exact structure:
{
  "overallScore": 78,
  "breakdown": {
    "hook": 80,
    "clarity": 82,
    "cta": 65,
    "hashtags": 75
  },
  "tips": [
    "Specific tip 1",
    "Specific tip 2"
  ],
  "quickFixes": [
    {
      "label": "Punchier Hook",
      "rewrittenContent": "Rewritten post text..."
    }
  ]
}`;

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: prompt,
        });

        const parsed = parseGeminiJson<Record<string, any>>(response.text || "");
        const rawBreakdown = (parsed.breakdown && typeof parsed.breakdown === "object" ? parsed.breakdown : {}) as Record<
            string,
            unknown
        >;

        const breakdown = {
            hook: clampScore(rawBreakdown.hook, 70),
            clarity: clampScore(rawBreakdown.clarity, 75),
            cta: clampScore(rawBreakdown.cta, 65),
            hashtags: clampScore(rawBreakdown.hashtags, 70),
        };

        const computedAverage = Math.round(
            (breakdown.hook + breakdown.clarity + breakdown.cta + breakdown.hashtags) / 4
        );
        const overallScore = clampScore(parsed.overallScore, computedAverage);

        const tips: string[] = Array.isArray(parsed.tips)
            ? parsed.tips.filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0).map((t) => t.trim())
            : [];

        const quickFixes: Array<{ label: string; rewrittenContent: string }> = Array.isArray(parsed.quickFixes)
            ? parsed.quickFixes
                  .filter(
                      (q: unknown): q is { label?: unknown; rewrittenContent?: unknown } =>
                          Boolean(q && typeof q === "object")
                  )
                  .map((q) => {
                      const label =
                          typeof q.label === "string" && q.label.trim() ? q.label.trim() : "Suggested Rewrite";
                      let rewritten =
                          typeof q.rewrittenContent === "string" && q.rewrittenContent.trim()
                              ? q.rewrittenContent.trim()
                              : content.trim();
                      if (twitterOnly) {
                          rewritten = truncateTweet(rewritten, 280);
                      }
                      return { label, rewrittenContent: rewritten };
                  })
            : [];

        res.json({
            overallScore,
            breakdown,
            tips,
            quickFixes,
        });
    } catch (error: unknown) {
        console.error("Error coaching post:", error);
        res.status(500).json({ message: extractErrorMessage(error, "Failed to analyze post") });
    }
};
