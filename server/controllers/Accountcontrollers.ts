

import { AuthRequest } from "../middleware/authmiddleware.js";
import { Account } from "../models/Account.js";
import { Response } from 'express';
// get the account add the accounts and disconnect the account to db

import zernio from "../config/zernio.js";

export const getAccounts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userid = req.user._id;

        const Accounts = await Account.find({ user: userid });

        if (!Accounts) {
            res.status(400).json({ message: " cannot get the account details of the user" });
            return;
        }

        res.status(200).json({ Accounts });

    } catch (error) {
        console.log(error);
        res.status(400).json({ message: "errro occured in getting the account details" });
    }
}


export const addAccount = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { platform, handle, avatarUrl } = req.body;

        const account = await Account.create({ user: req.user._id, platform, handle, avatarUrl });

        res.status(201).json(account);

    } catch (error) {
        console.log(error);
        res.status(400).json({ message: "errro occured in getting the account details" });
    }
}


export const deleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const account = await Account.findOne({ _id: req.params.id, user: req.user._id });
        if (!account) {
            res.status(404).json({ message: "account not found" });
            return;
        }
        if (account.zernioAccountId) {
            try {
                await zernio.accounts.deleteAccount({
                    path: { accountId: account.zernioAccountId }
                })
            } catch (error: any) {
                res.status(500).json({ message: error?.message?.data?.message || error?.message });
                return;
            }
        }
        await account.deleteOne();
        res.json({ message: "Account deleted sucessfully" });

    } catch (error: any) {
        res.status(500).json({ message: error?.message || "server error" });
    }
}