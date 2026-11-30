import mongoose from "mongoose";
import zernio from "../config/zernio.js";
import { Account } from "../models/Account.js";
import { isValidPlatform, Platform } from "./platforms.js";

export type PlatformContentsMap = Record<string, string>;

/**
 * Normalizes a platforms input (JSON string, comma-separated string, or array)
 * into a deduplicated list of validated lowercase Platform strings.
 */
export function parseAndValidatePlatforms(rawPlatformsInput: unknown): {
    platforms: Platform[];
    error?: string;
} {
    let parsed: unknown = rawPlatformsInput;
    if (typeof rawPlatformsInput === "string") {
        try {
            parsed = JSON.parse(rawPlatformsInput);
        } catch {
            parsed = rawPlatformsInput
                .split(",")
                .map((p) => p.trim())
                .filter(Boolean);
        }
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
        return { platforms: [], error: "At least one platform is required" };
    }

    const rawPlatforms: string[] = Array.from(
        new Set(parsed.map((p) => String(p).toLowerCase().trim()).filter(Boolean))
    );

    if (rawPlatforms.length === 0) {
        return { platforms: [], error: "At least one platform is required" };
    }

    const invalidPlatforms = rawPlatforms.filter((p) => !isValidPlatform(p));
    if (invalidPlatforms.length > 0) {
        return {
            platforms: [],
            error: `Unsupported platform(s): ${invalidPlatforms.join(", ")}`,
        };
    }

    return { platforms: rawPlatforms.filter(isValidPlatform) };
}

/**
 * Parses optional platformContents (JSON string from FormData or plain object/Map)
 * into a sanitized lowercase platform -> caption dictionary.
 */
export function parsePlatformContents(rawInput: unknown): {
    platformContents?: PlatformContentsMap;
    error?: string;
} {
    if (rawInput === undefined || rawInput === null || rawInput === "") {
        return { platformContents: undefined };
    }

    let obj: unknown = rawInput;
    if (typeof rawInput === "string") {
        const trimmed = rawInput.trim();
        if (!trimmed) return { platformContents: undefined };
        try {
            obj = JSON.parse(trimmed);
        } catch {
            return { error: "Invalid platformContents JSON format" };
        }
    }

    if (obj instanceof Map) {
        obj = Object.fromEntries(obj.entries());
    }

    if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
        return { error: "platformContents must be an object mapping platforms to captions" };
    }

    const cleaned: PlatformContentsMap = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
        const normalizedKey = key.toLowerCase().trim();
        if (!isValidPlatform(normalizedKey)) continue;
        if (typeof value === "string" && value.trim()) {
            cleaned[normalizedKey] = value.trim();
        }
    }

    return {
        platformContents: Object.keys(cleaned).length > 0 ? cleaned : undefined,
    };
}

/**
 * Looks up a tailored caption from a Map or plain object for a given platform,
 * falling back to the base platform name (e.g. linkedin_page -> linkedin).
 */
export function getCustomContentForPlatform(
    platformContents: unknown,
    platform: string
): string | undefined {
    if (!platformContents) return undefined;

    const lower = platform.toLowerCase();
    const base = lower.replace(/_(page|business)$/, "");

    const lookup = (key: string): string | undefined => {
        if (platformContents instanceof Map) {
            const val = platformContents.get(key);
            return typeof val === "string" && val.trim() ? val.trim() : undefined;
        }
        if (typeof platformContents === "object" && platformContents !== null) {
            const val = (platformContents as Record<string, unknown>)[key];
            return typeof val === "string" && val.trim() ? val.trim() : undefined;
        }
        return undefined;
    };

    return lookup(lower) ?? (base !== lower ? lookup(base) : undefined);
}

/**
 * Verifies that the user has connected accounts with valid Zernio credentials
 * for every requested platform, returning the Zernio platform descriptors.
 */
export async function resolveConnectedZernioPlatforms(
    userId: mongoose.Types.ObjectId | string,
    platforms: string[]
): Promise<{
    zernioPlatforms: Array<{ platform: string; accountId: string }>;
    missingPlatforms: string[];
}> {
    const validPlatforms: Platform[] = platforms.filter(isValidPlatform);
    const connectedAccounts = await Account.find({
        user: userId,
        platform: { $in: validPlatforms },
        status: "connected",
    });

    const connectedPlatformSet = new Set(
        connectedAccounts.map((acc) => acc.platform.toLowerCase())
    );
    const missingPlatforms = validPlatforms.filter((p) => !connectedPlatformSet.has(p));

    const zernioPlatforms = connectedAccounts
        .filter((acc) => Boolean(acc.zernioAccountId))
        .map((acc) => ({
            platform: acc.platform.toLowerCase(),
            accountId: acc.zernioAccountId as string,
        }));

    return { zernioPlatforms, missingPlatforms };
}

/**
 * Publishes a post immediately via Zernio, attaching per-platform `customContent`
 * whenever `platformContents` provides a tailored caption for a platform.
 */
export async function publishToZernio(params: {
    content: string;
    zernioPlatforms: Array<{ platform: string; accountId: string }>;
    platformContents?: unknown;
    mediaUrl?: string;
    mediaType?: "image" | "video";
}): Promise<string | undefined> {
    const { content, zernioPlatforms, platformContents, mediaUrl, mediaType } = params;

    const platformsPayload = zernioPlatforms.map((item) => {
        const customContent = getCustomContentForPlatform(platformContents, item.platform);
        return {
            platform: item.platform,
            accountId: item.accountId,
            ...(customContent ? { customContent } : {}),
        };
    });

    const mediaItems: Array<{ type: "image" | "video"; url: string }> = [];
    if (mediaUrl && mediaType) {
        mediaItems.push({ type: mediaType, url: mediaUrl });
    }

    const zernioPayload: Record<string, unknown> = {
        content: content.trim(),
        platforms: platformsPayload,
        publishNow: true,
    };

    if (mediaItems.length > 0) {
        zernioPayload.mediaItems = mediaItems;
    }

    const zernioResult = await zernio.posts.createPost({
        body: zernioPayload as Parameters<typeof zernio.posts.createPost>[0]["body"],
    });

    const zernioPostData = zernioResult.data as Record<string, any> | undefined;
    return (
        zernioPostData?.post?._id ||
        zernioPostData?.post?.id ||
        zernioPostData?._id ||
        zernioPostData?.id
    );
}

/**
 * Safely extracts and parses JSON from Gemini/Gemma text responses,
 * stripping markdown code fences or surrounding prose when present.
 */
export function parseGeminiJson<T = Record<string, unknown>>(rawText: string): T {
    let cleaned = rawText.trim();

    // Strip ```json ... ``` or ``` ... ``` fences
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
        cleaned = fenceMatch[1].trim();
    }

    try {
        return JSON.parse(cleaned) as T;
    } catch {
        // Fallback: extract outermost JSON object or array
        const firstBrace = cleaned.indexOf("{");
        const lastBrace = cleaned.lastIndexOf("}");
        const firstBracket = cleaned.indexOf("[");
        const lastBracket = cleaned.lastIndexOf("]");

        let candidate = "";
        if (firstBrace !== -1 && lastBrace > firstBrace && (firstBracket === -1 || firstBrace < firstBracket)) {
            candidate = cleaned.slice(firstBrace, lastBrace + 1);
        } else if (firstBracket !== -1 && lastBracket > firstBracket) {
            candidate = cleaned.slice(firstBracket, lastBracket + 1);
        }

        if (candidate) {
            return JSON.parse(candidate) as T;
        }
        throw new Error("Failed to parse AI JSON response");
    }
}

/**
 * Extracts a readable error message from Zernio / Express / generic errors.
 */
export function extractErrorMessage(error: unknown, fallback = "Server error"): string {
    const err = error as Record<string, any> | undefined;
    return (
        err?.response?.data?.message ||
        err?.data?.message ||
        err?.error ||
        err?.message ||
        fallback
    );
}
