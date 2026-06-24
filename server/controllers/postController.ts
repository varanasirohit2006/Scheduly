
import { GoogleGenAI } from "@google/genai";
import { AuthRequest } from "../middleware/authmiddleware.js";
import { Response } from 'express';
import { Generation } from "../models/Generation.js";
import { Post } from "../models/Post.js";
import { Account } from "../models/Account.js";
import zernio from "../config/zernio.js";
import cloudinary from "../config/cloudinary.js";

// Helper: Generate image URL via Pollinations.ai (free, no API key needed)
const generateImageUrl = (prompt: string): string => {
    const encoded = encodeURIComponent(prompt);
    return `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&nologo=true`;
};

// POST /api/posts/generate
// Generate AI social media content + image from a prompt
export const generatePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { prompt, tone, generateImage } = req.body;

        if (!prompt) {
            res.status(400).json({ message: "Prompt is required" });
            return;
        }

        // --- Generate text content via Gemini ---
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

        // --- Generate image via Pollinations.ai (free) ---
        let mediaUrl: string | undefined;
        let mediaType: "image" | "video" | undefined;

        if (generateImage !== false) {
            const imagePrompt = `Social media post image: ${prompt}, professional, high quality, vibrant`;
            mediaUrl = generateImageUrl(imagePrompt);
            mediaType = "image";
        }

        // --- Save to Generation collection ---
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
// Get all AI generations for the authenticated user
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
// Get all posts for the authenticated user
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
// Schedule a post — supports file upload via multer + Cloudinary
export const schedulePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { content, platforms, scheduledFor, status } = req.body;

        // Parse platforms if it comes as a stringified array from FormData
        let parsedPlatforms = platforms;
        if (typeof platforms === "string") {
            try {
                parsedPlatforms = JSON.parse(platforms);
            } catch (e) {
                parsedPlatforms = platforms.split(",");
            }
        }

        let mediaUrl: string | undefined = req.body.mediaUrl;
        let mediaType: "image" | "video" | undefined = req.body.mediaType;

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

        // Query the user's connected accounts for the selected platforms
        const platformQueries = parsedPlatforms.map((p: string) => {
            const lower = p.toLowerCase();
            if (lower === "facebook") return "Facebook";
            return lower;
        });

        const connectedAccounts = await Account.find({
            user: req.user._id,
            platform: { $in: platformQueries },
            status: "connected",
        });

        const zernioPlatforms = connectedAccounts.map((acc) => ({
            platform: acc.platform.toLowerCase(),
            accountId: acc.zernioAccountId,
        }));

        if (zernioPlatforms.length === 0) {
            res.status(400).json({ message: "No connected accounts found for the selected platforms. Please connect your accounts first." });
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
            content,
            platforms: zernioPlatforms,
        };

        if (mediaItems.length > 0) {
            zernioPayload.mediaItems = mediaItems;
        }

        const now = new Date();
        const scheduleDate = new Date(scheduledFor);

        // If scheduled time is in the past or within 1 minute, publish immediately
        const publishNow = scheduleDate.getTime() <= now.getTime() + 60000;
        
        let zernioPostId: string | undefined;

        if (publishNow) {
            zernioPayload.publishNow = true;
            console.log("[Zernio] Publishing post immediately with payload:", JSON.stringify(zernioPayload, null, 2));
            const zernioResult = await zernio.posts.createPost({
                body: zernioPayload,
            });

            const zernioPostData = zernioResult.data as any;
            console.log("[Zernio] Post response:", JSON.stringify(zernioPostData, null, 2));
            zernioPostId = zernioPostData?.post?._id || zernioPostData?.post?.id || zernioPostData?._id || zernioPostData?.id;
        } else {
            console.log("[Scheduler] Future post detected. Saving locally to schedule queue...");
        }

        const post = await Post.create({
            user: req.user._id,
            content,
            platforms: parsedPlatforms,
            mediaUrl,
            mediaType,
            scheduledFor,
            status: publishNow ? "published" : "scheduled",
            zernioPostId,
        });

        res.status(201).json(post);

    } catch (error: any) {
        console.error("Error scheduling post:", error);
        res.status(500).json({ message: error?.message?.data?.message || error?.message || "Server error" });
    }
};