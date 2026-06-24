
import { Request, Response } from "express"
import zernio from "../config/zernio.js"
import User from "../models/User.js";
import { Account } from "../models/Account.js";
//generate oAuth autherization url
//GET /api/oAuth/:platform

import {AuthRequest} from "../middleware/authmiddleware.js";

const getorcreatezernioprofile = async (user: any): Promise<string> => {
    try {
        console.log("[Zernio] getorcreatezernioprofile user:", { id: user._id, username: user.username, zernioProfileId: user.zernioProfileId });
        if (user.zernioProfileId) {
            console.log("[Zernio] Using existing profile ID from user document:", user.zernioProfileId);
            return user.zernioProfileId;
        }

        console.log("[Zernio] Calling listProfiles...");
        const listprofiles = await zernio.profiles.listProfiles();
        const data = listprofiles.data as any;
        console.log("[Zernio] listProfiles response data:", JSON.stringify(data, null, 2));
        
        const profile: any[] = Array.isArray(data) ? data : data?.profiles || data?.data || [];

        if (profile.length > 0) {
            const profileid = profile[0]?._id || profile[0]?.id;
            if (profileid) {
                console.log("[Zernio] Profile found in list, updating user:", profileid);
                await User.findByIdAndUpdate(user._id, { zernioProfileId: profileid });
                return profileid;
            }
        }

        console.log("[Zernio] No existing profiles, creating new profile...");
        const createResult = await zernio.profiles.createProfile({
            body: { name: `${user.username || user.email}'s workspace` } as any,
        })

        const created = createResult.data?.profile || createResult.data;
        const cid = created?._id || created?.id;
        console.log("[Zernio] createProfile response:", JSON.stringify(created, null, 2));

        if (!cid) {
            throw new Error('failed to create profile');
        }
        await User.findByIdAndUpdate(user._id, { zernioProfileId: cid });
        return cid;

    } catch (error) {
        console.error("[Zernio] Error in getorcreatezernioprofile:", error);
        throw error;
    }
}


export const generateAuthUrl = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { platform } = req.params;
        console.log("[OAuth] Generating auth URL for platform:", platform);
        
        const pid = await getorcreatezernioprofile(req.user);
        console.log("[OAuth] Resolved profile ID (pid):", pid);
        
        const origin = req.headers.origin;
        const redirectUrl = `${origin}/accounts`;
        console.log("[OAuth] Calling getConnectUrl with platform:", platform, "pid:", pid, "redirect:", redirectUrl);
        
        const result = await zernio.connect.getConnectUrl({
            path: { platform },
            query: {
                profileId: pid,
                redirectUrl,
            }
        })

        const data = result.data;
        console.log("[OAuth] getConnectUrl response data:", JSON.stringify(data, null, 2));
        const authurl = data.authUrl;

        if (!authurl) {
            throw new Error('Zernio did not return an authUrl');
        }
        res.json({ url: authurl });

    } catch (error: any) {
        console.log(error);
        res.status(500).json({ message: error?.message || String(error) || "server error" });
    }
}



export const syncAccounts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const pid = await getorcreatezernioprofile(req.user);

        const accounts = await zernio.accounts.listAccounts({
            query: { profileId: pid },
        })

        const data = accounts.data as any;

        const zernioAccounts: any[] = data?.accounts || (Array.isArray(data) ? data : []);

        const validplatform = ["linkedin", "twitter", "facebook", "instagram"];
        const syncedAccounts = []
        for (const zaccount of zernioAccounts) {
            const zid = zaccount._id || zaccount.id;
            if (!zid) {
                console.log("this is not the platform connecting with this cause error");
                continue;
            }
            const rawplatform = (zaccount.platform || zaccount.type || "").toLowerCase();

            let normalizedplatform = validplatform.find((p) => rawplatform.includes(p));

            if (!normalizedplatform) {
                console.log("skipping some account of platform:", rawplatform);
                continue; // Skip unsupported platforms
            }

            // Capitalize Facebook to match Mongoose enum ["Facebook"]
            if (normalizedplatform === "facebook") {
                normalizedplatform = "Facebook";
            }

            const account1 = await Account.findOneAndUpdate({ zernioAccountId: zid },
                {
                    user: req.user._id,
                    platform: normalizedplatform,
                    handle: zaccount.username || zaccount.displayName || "unknown",
                    zernioAccountId: zid,
                    status: "connected",
                    avatarUrl: zaccount.profilePicture || undefined,
                },
                { upsert: true, returnDocument: 'after' }
            )
            syncedAccounts.push(account1);
        }

        res.json(syncedAccounts);

    } catch (error) {
        res.status(500).json({ message: error || "server error" });
    }
}



