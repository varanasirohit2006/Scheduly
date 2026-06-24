import "dotenv/config";
import express, { Request, Response } from 'express';
import cors from "cors";
import connectDB from "./config/connectdb.js";
import router from "./routes/authroute.js"
import socialauthrouter from "./routes/socialauthroute.js";
import AccountRouter from "./routes/Accountroutes.js";
import postRouter from "./routes/postroutes.js";
import { startScheduler } from "./config/scheduler.js";

const app = express();

// Middleware
app.use(cors())
app.use(express.json());

await connectDB();
startScheduler();

app.use('/api/auth',router)

app.use('/api/oauth',socialauthrouter);

app.use('/api/accounts',AccountRouter);

app.use('/api/posts', postRouter);

const port = process.env.PORT || 3000;

app.get('/', (_req: Request, res: Response) => {
    res.send('Server is Live!');
});

app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
});