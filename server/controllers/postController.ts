import { GoogleGenAI } from "@google/genai";
import { AuthRequest } from "../middleware/authmiddleware.js";
import { Response } from 'express';
import { Generation } from "../models/Generation.js";
import { Post } from "../models/Post.js";
import { Account } from "../models/Account.js";
import zernio from "../config/zernio.js";
import cloudinary from "../config/cloudinary.js";
import { isValidPlatform, Platform } from "../utils/platforms.js";

// Helper: Generate image URL via Pollinations.ai (free, no API key needed)
const generateImageUrl = (prompt: string): string => {
    // Truncate prompt to avoid URL length issues
    const truncated = prompt.length > 500 ? prompt.substring(0, 500) : prompt;
    const encoded = encodeURIComponent(truncated);
    return `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&nologo=true`;
};

// POST /api/posts/generate
export const generatePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { prompt, tone, generateImage } = req.body;

        if (!prompt || !prompt.trim()) {
            res.status(400).json({ message: "Prompt is required" });
            return;
        }

        const apikey = process.env.GEMINI_API_KEY;
        if (!apikey) {
            res.status(500).json({ message: "Gemini API key is missing. Please add GEMINI_API_KEY to .env file" });
            return;
        }

        const ai = new GoogleGenAI({ apiKey: apikey });
        const response = await ai.models.generateContent({
            model: "gemma-4-31b-it",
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
    } catch (error: any) {
        console.error("Error generating post:", error);
        res.status(500).json({ message: error?.message || "Failed to generate post" });
    }
};

// GET /api/posts/generations
export const getGenerations = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const generations = await Generation.find({ user: req.user._id })
            .sort({ createdAt: -1 });
        res.json({ generations });
    } catch (error: any) {
        console.error("Error fetching generations:", error);
        res.status(500).json({ message: error?.message || "Failed to fetch generations" });
    }
};

// GET /api/posts/
export const getPosts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const posts = await Post.find({ user: req.user._id })
            .sort({ createdAt: -1 });
        res.json({ posts });
    } catch (error: any) {
        console.error("Error fetching posts:", error);
        res.status(500).json({ message: error?.message || "Failed to fetch posts" });
    }
};

// POST /api/posts
export const schedulePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { content, platforms, scheduledFor } = req.body;

        // Validate content
        if (!content || !content.trim()) {
            res.status(400).json({ message: "Post content is required" });
            return;
        }

        // Parse platforms
        let parsedPlatforms = platforms;
        if (typeof platforms === "string") {
            try {
                parsedPlatforms = JSON.parse(platforms);
            } catch (e) {
                parsedPlatforms = platforms.split(",").map((p: string) => p.trim()).filter(Boolean);
            }
        }

        if (!Array.isArray(parsedPlatforms) || parsedPlatforms.length === 0) {
            res.status(400).json({ message: "At least one platform is required" });
            return;
        }

        const rawPlatforms: string[] = Array.from(
            new Set(parsedPlatforms.map((p: any) => String(p).toLowerCase().trim()).filter(Boolean))
        );
        const invalidPlatforms = rawPlatforms.filter((p) => !isValidPlatform(p));
        if (invalidPlatforms.length > 0) {
            res.status(400).json({ message: `Unsupported platform(s): ${invalidPlatforms.join(", ")}` });
            return;
        }
        const normalizedPlatforms: Platform[] = rawPlatforms.filter(isValidPlatform);

        // Validate scheduledFor
        const scheduleDate = new Date(scheduledFor);
        if (!scheduledFor || isNaN(scheduleDate.getTime())) {
            res.status(400).json({ message: "Invalid schedule date" });
            return;
        }

        let mediaUrl: string | undefined = req.body.mediaUrl;
        let mediaType: "image" | "video" | undefined = req.body.mediaType;

        // Sanitize empty mediaType
        if (mediaType && !["image", "video"].includes(mediaType)) {
            mediaType = undefined;
        }

        // If a file was uploaded via multer, upload it to Cloudinary
        if (req.file) {
            const result = await new Promise<any>((resolve, reject) => {
                const stream = cloudinary.uploader.upload_stream(
                    { resource_type: "auto", folder: "social-scheduler" },
                    (error, result) => {
                        if (error) reject(error);
                        else resolve(result);
                    }
                );
                stream.end(req.file!.buffer);
            });

            mediaUrl = result.secure_url;
            mediaType = result.resource_type === "video" ? "video" : "image";
        }

        // Query user's connected accounts (all lowercase now)
        const connectedAccounts = await Account.find({
            user: req.user._id,
            platform: { $in: normalizedPlatforms },
            status: "connected",
        });

        const connectedPlatformSet = new Set(connectedAccounts.map((acc) => acc.platform.toLowerCase()));
        const missingPlatforms = normalizedPlatforms.filter((p) => !connectedPlatformSet.has(p));

        if (missingPlatforms.length > 0) {
            res.status(400).json({
                message: `No connected account found for: ${missingPlatforms.join(", ")}. Please connect these accounts first.`
            });
            return;
        }

        const zernioPlatforms = connectedAccounts
            .filter((acc) => Boolean(acc.zernioAccountId))
            .map((acc) => ({
                platform: acc.platform.toLowerCase(),
                accountId: acc.zernioAccountId,
            }));

        if (zernioPlatforms.length === 0) {
            res.status(400).json({ message: "No connected accounts with valid provider credentials found for the selected platforms." });
            return;
        }

        const mediaItems: any[] = [];
        if (mediaUrl && mediaType) {
            mediaItems.push({
                type: mediaType,
                url: mediaUrl,
            });
        }

        const zernioPayload: any = {
            content: content.trim(),
            platforms: zernioPlatforms,
        };

        if (mediaItems.length > 0) {
            zernioPayload.mediaItems = mediaItems;
        }

        const now = new Date();

        // If scheduled time is in the past or within 1 minute, publish immediately
        const publishNow = scheduleDate.getTime() <= now.getTime() + 60000;

        let zernioPostId: string | undefined;

        if (publishNow) {
            zernioPayload.publishNow = true;
            const zernioResult = await zernio.posts.createPost({
                body: zernioPayload,
            });

            const zernioPostData = zernioResult.data as any;
            zernioPostId = zernioPostData?.post?._id || zernioPostData?.post?.id || zernioPostData?._id || zernioPostData?.id;
        }

        const post = await Post.create({
            user: req.user._id,
            content: content.trim(),
            platforms: normalizedPlatforms,
            mediaUrl,
            mediaType,
            scheduledFor,
            status: publishNow ? "published" : "scheduled",
            zernioPostId,
        });

        res.status(201).json(post);
    } catch (error: any) {
        console.error("Error scheduling post:", error);
        res.status(500).json({ message: error?.response?.data?.message || error?.data?.message || error?.message || "Server error" });
    }
};
