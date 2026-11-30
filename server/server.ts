import "dotenv/config";
import express, { Request, Response, NextFunction } from 'express';
import cors from "cors";
import connectDB from "./config/connectdb.js";
import router from "./routes/authroute.js";
import socialauthrouter from "./routes/socialauthroute.js";
import AccountRouter from "./routes/Accountroutes.js";
import postRouter from "./routes/postroutes.js";
import { startScheduler } from "./config/scheduler.js";

// Validate critical env vars on startup
if (!process.env.JWT_SECRET) {
    console.error("FATAL: JWT_SECRET environment variable is not set. Exiting.");
    process.exit(1);
}

const app = express();

// Middleware
const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
app.use(cors({ origin: clientUrl, credentials: true }));
app.use(express.json());

await connectDB();
startScheduler();

app.use('/api/auth', router);
app.use('/api/oauth', socialauthrouter);
app.use('/api/accounts', AccountRouter);
app.use('/api/posts', postRouter);

const port = process.env.PORT || 4000;

app.get('/', (_req: Request, res: Response) => {
    res.send('Server is Live!');
});

// 404 handler for unknown routes
app.use((_req: Request, res: Response) => {
    res.status(404).json({ message: "Route not found" });
});

// Global error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error("Unhandled error:", err);

    if (err?.name === "MulterError") {
        const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        res.status(status).json({ message: err.message || "File upload error" });
        return;
    }

    if (err?.message === "Only image and video files are allowed") {
        res.status(400).json({ message: err.message });
        return;
    }

    if (err instanceof SyntaxError && "body" in err) {
        res.status(400).json({ message: "Invalid JSON payload" });
        return;
    }

    res.status(err.status || 500).json({ message: err.message || "Internal server error" });
});

app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
});
