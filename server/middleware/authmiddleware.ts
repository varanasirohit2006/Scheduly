import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export interface AuthRequest extends Request {
    user?: any;
}

export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
        try {
            token = req.headers.authorization.split(" ")[1];
            const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);
            req.user = await User.findById(decoded.id).select("-password");
            if (!req.user) {
                res.status(401).json({ message: "User not found" });
                return;
            }
            next();
        } catch (error) {
            res.status(401).json({ message: "Not authorized, token invalid" });
        }
    } else {
        res.status(401).json({ message: "Not authorized, no token" });
    }
};

// Backward-compatible alias so existing route imports don't break
export const autmiddleware = authMiddleware;
