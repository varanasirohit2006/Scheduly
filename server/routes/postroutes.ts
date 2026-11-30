import express from "express";
import {
    adaptPost,
    bulkSchedulePosts,
    coachPost,
    deletePost,
    generateCampaign,
    generatePost,
    getBestSlots,
    getGenerations,
    getPosts,
    retryPost,
    schedulePost,
    updatePost,
} from "../controllers/postController.js";
import { autmiddleware as protect } from "../middleware/authmiddleware.js";
import { upload } from "../config/multer.js";

const postRouter = express.Router();

// Literal routes MUST be registered before /:id parameterized routes
postRouter.get("/", protect, getPosts);
postRouter.get("/generations", protect, getGenerations);
postRouter.get("/best-slots", protect, getBestSlots);

postRouter.post("/", protect, upload.single("media"), schedulePost);
postRouter.post("/generate", protect, generatePost);
postRouter.post("/adapt", protect, adaptPost);
postRouter.post("/campaign", protect, generateCampaign);
postRouter.post("/bulk", protect, bulkSchedulePosts);
postRouter.post("/coach", protect, coachPost);

postRouter.patch("/:id", protect, updatePost);
postRouter.delete("/:id", protect, deletePost);
postRouter.post("/:id/retry", protect, retryPost);

export default postRouter;
