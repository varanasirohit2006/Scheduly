import { AuthRequest } from "../middleware/authmiddleware.js";
import { Account } from "../models/Account.js";
import { Response } from 'express';
import zernio from "../config/zernio.js";
import { isValidPlatform } from "../utils/platforms.js";

function extractErrorMessage(error: any): string {
    if (typeof error === 'string') return error;
    return error?.response?.data?.message || error?.message || "An unexpected error occurred";
}

export const getAccounts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userid = req.user._id;
        const Accounts = await Account.find({ user: userid });
        res.status(200).json({ Accounts });
    } catch (error) {
        console.error("Error getting accounts:", error);
        res.status(500).json({ message: extractErrorMessage(error) });
    }
};

export const addAccount = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { platform, handle, avatarUrl, zernioAccountId } = req.body;
        if (!platform || !handle) {
            res.status(400).json({ message: "Platform and handle are required" });
            return;
        }
        const normalizedPlatform = String(platform).toLowerCase().trim();
        if (!isValidPlatform(normalizedPlatform)) {
            res.status(400).json({ message: `Unsupported platform: ${platform}` });
            return;
        }
        const account = await Account.create({
            user: req.user._id,
            platform: normalizedPlatform,
            handle: String(handle).trim(),
            avatarUrl,
            zernioAccountId,
            status: zernioAccountId ? "connected" : "disconnected",
        });
        res.status(201).json(account);
    } catch (error) {
        console.error("Error adding account:", error);
        res.status(400).json({ message: extractErrorMessage(error) });
    }
};

export const deleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const account = await Account.findOne({ _id: req.params.id, user: req.user._id });
        if (!account) {
            res.status(404).json({ message: "Account not found" });
            return;
        }
        // Try to delete from Zernio, but don't block local deletion if it fails
        if (account.zernioAccountId) {
            try {
                await zernio.accounts.deleteAccount({
                    path: { accountId: account.zernioAccountId }
                });
            } catch (zernioError: any) {
                console.warn("[Zernio] Failed to delete remote account, proceeding with local deletion:", extractErrorMessage(zernioError));
            }
        }
        await account.deleteOne();
        res.json({ message: "Account deleted successfully" });
    } catch (error: any) {
        res.status(500).json({ message: extractErrorMessage(error) });
    }
};
