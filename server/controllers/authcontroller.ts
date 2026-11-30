import { Request, Response } from "express";
import User from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

function getJwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET environment variable is not set');
    }
    return secret;
}

export const register = async (req: Request, res: Response): Promise<void> => {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
        res.status(400).json({ message: 'All fields are required' });
        return;
    }

    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        res.status(400).json({ message: 'Please provide a valid email address' });
        return;
    }

    if (typeof password !== 'string' || password.length < 6) {
        res.status(400).json({ message: 'Password must be at least 6 characters long' });
        return;
    }

    try {
        const normalizedEmail = email.trim().toLowerCase();
        const trimmedUsername = String(username).trim();

        const userByEmail = await User.findOne({ email: normalizedEmail });
        if (userByEmail) {
            res.status(400).json({ message: 'Email is already registered' });
            return;
        }

        const userByUsername = await User.findOne({ username: trimmedUsername });
        if (userByUsername) {
            res.status(400).json({ message: 'Username is already taken' });
            return;
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        const newUser = new User({ username: trimmedUsername, email: normalizedEmail, password: hashedPassword });
        await newUser.save();

        const token = jwt.sign({ id: newUser._id }, getJwtSecret(), { expiresIn: '7d' });

        res.status(201).json({
            message: 'User registered successfully',
            email: newUser.email,
            username: newUser.username,
            token,
            _id: newUser._id
        });
    } catch (error: any) {
        console.error('Error during registration:', error);
        if (error.code === 11000) {
            const field = Object.keys(error.keyValue || {})[0];
            res.status(400).json({ message: `${field === 'email' ? 'Email' : 'Username'} already exists` });
            return;
        }
        res.status(500).json({ message: 'Server error' });
    }
};

export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            res.status(400).json({ message: 'Email and password are required' });
            return;
        }

        const user = await User.findOne({ email: String(email).trim().toLowerCase() });

        if (!user) {
            res.status(400).json({ message: 'Invalid credentials' });
            return;
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            res.status(400).json({ message: 'Invalid credentials' });
            return;
        }

        const token = jwt.sign({ id: user._id }, getJwtSecret(), { expiresIn: '7d' });
        res.json({ _id: user._id, username: user.username, email: user.email, token });
    } catch (error) {
        console.error('Error during login:', error);
        res.status(500).json({ message: 'Server error' });
    }
};
