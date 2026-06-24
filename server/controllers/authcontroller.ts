
import { Request, Response } from "express";
import User from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";


export const register = async (req: Request, res: Response): Promise<void> => {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
        res.status(400).json({ message: 'All fields are required' });
        return;
    }

    try {
        const userByEmail = await User.findOne({ email });
        if (userByEmail) {
            res.status(400).json({ message: 'Email is already registered' });
            return;
        }

        const userByUsername = await User.findOne({ username });
        if (userByUsername) {
            res.status(400).json({ message: 'Username is already taken' });
            return;
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        const newUser = new User({ username, email, password: hashedPassword });
        await newUser.save();

        const token = jwt.sign({ id: newUser._id }, process.env.JWT_SECRET || 'secretkey', { expiresIn: '1h' });

        res.status(201).json({ 
            message: 'User registered successfully', 
            email: newUser.email, 
            name: newUser.username, 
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
}


export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });

        if (!user) {
            res.status(400).json({ message: 'Invalid credentials' });
            return;
        }

        const id = await bcrypt.compare(password, user.password);
        if (!id) {
            res.status(400).json({ message: 'Invalid credentials' });
            return;
        }
        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'secretkey', { 'expiresIn': '1h' });
        res.json({ _id: user._id, username: user.username, email: user.email, token });


    } catch (error) {
        console.error('Error during login:', error);
        res.status(500).json({ message: 'Server error' });
    }
}