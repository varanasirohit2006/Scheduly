import { Request, Response } from "express";
import zernio from "../config/zernio.js";
import User from "../models/User.js";
import { Account } from "../models/Account.js";
import { AuthRequest } from "../middleware/authmiddleware.js";

/** Normalize raw platform string to match the Account model enum */
function normalizePlatform(raw: string): string | null {
    const lower = raw.toLowerCase().trim();
    const validPlatforms = ["linkedin", "twitter", "facebook", "instagram"];
    // Handle "x" as twitter
    if (lower === "x") return "twitter";
    return validPlatforms.find((p) => lower.includes(p)) || null;
}

const getorcreatezernioprofile = async (user: any): Promise<string> => {
    try {
        if (user.zernioProfileId) {
            return user.zernioProfileId;
        }

        // Always create a new profile rather than listing (avoids cross-user collision)
        const createResult = await zernio.profiles.createProfile({
            body: { name: `${user.username || user.email}'s workspace` } as any,
        });

        const created = createResult.data?.profile || createResult.data;
        const cid = created?._id || created?.id;

        if (!cid) {
            throw new Error('Failed to create Zernio profile');
        }
        await User.findByIdAndUpdate(user._id, { zernioProfileId: cid });
        return cid;
    } catch (error) {
        console.error("[Zernio] Error in getorcreatezernioprofile:", error);
        throw error;
    }
};

const SUPPORTED_OAUTH_PLATFORMS = ["linkedin", "twitter", "facebook", "instagram"];

export const generateAuthUrl = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const rawPlatform = Array.isArray(req.params.platform) ? req.params.platform[0] : req.params.platform;
        const platform = rawPlatform?.toLowerCase().trim();
        if (!platform || !SUPPORTED_OAUTH_PLATFORMS.includes(platform)) {
            res.status(400).json({ message: `Unsupported platform: ${rawPlatform}` });
            return;
        }

        const pid = await getorcreatezernioprofile(req.user);

        const origin = req.headers.origin || process.env.CLIENT_URL || "http://localhost:5173";
        const redirectUrl = `${origin}/accounts`;

        const result = await zernio.connect.getConnectUrl({
            path: { platform },
            query: {
                profileId: pid,
                redirectUrl,
            }
        });

        const data = result.data;
        const authurl = data.authUrl;

        if (!authurl) {
            throw new Error('Zernio did not return an authUrl');
        }
        res.json({ url: authurl });
    } catch (error: any) {
        console.error("[OAuth] Error generating auth URL:", error);
        res.status(500).json({ message: error?.response?.data?.message || error?.data?.message || error?.message || "Server error" });
    }
};

export const syncAccounts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const pid = await getorcreatezernioprofile(req.user);

        const accounts = await zernio.accounts.listAccounts({
            query: { profileId: pid },
        });

        const data = accounts.data as any;
        const zernioAccounts: any[] = data?.accounts || (Array.isArray(data) ? data : []);

        const syncedAccountIds: string[] = [];
        const syncedAccounts = [];

        for (const zaccount of zernioAccounts) {
            const zid = zaccount._id || zaccount.id;
            if (!zid) continue;

            const rawPlatform = (zaccount.platform || zaccount.type || "").toLowerCase();
            const normalizedPlatform = normalizePlatform(rawPlatform);

            if (!normalizedPlatform) {
                console.log("[Sync] Skipping unsupported platform:", rawPlatform);
                continue;
            }

            const account1 = await Account.findOneAndUpdate(
                { zernioAccountId: zid, user: req.user._id },
                {
                    user: req.user._id,
                    platform: normalizedPlatform,
                    handle: zaccount.username || zaccount.displayName || "unknown",
                    zernioAccountId: zid,
                    status: "connected",
                    avatarUrl: zaccount.profilePicture || undefined,
                },
                { upsert: true, returnDocument: 'after' }
            );
            syncedAccounts.push(account1);
            if (account1) syncedAccountIds.push(zid);
        }

        // Mark stale accounts (not seen in Zernio, including when all are revoked) as disconnected
        await Account.updateMany(
            {
                user: req.user._id,
                zernioAccountId: { $nin: syncedAccountIds, $exists: true, $ne: null },
                status: "connected"
            },
            { $set: { status: "disconnected" } }
        );

        res.json(syncedAccounts);
    } catch (error: any) {
        console.error("[Sync] Error syncing accounts:", error);
        res.status(500).json({ message: error?.response?.data?.message || error?.data?.message || error?.message || "Server error" });
    }
};
