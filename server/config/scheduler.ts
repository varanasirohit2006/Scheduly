import { Post } from "../models/Post.js";
import { publishToZernio, resolveConnectedZernioPlatforms } from "../utils/postHelpers.js";

let isProcessing = false;

async function processDuePosts() {
    if (isProcessing) return;
    isProcessing = true;

    try {
        const now = new Date();

        // Atomically find and mark due posts as "publishing" to prevent double-processing
        const duePosts = [];
        while (true) {
            const post = await Post.findOneAndUpdate(
                { status: "scheduled", scheduledFor: { $lte: now } },
                { $set: { status: "publishing" } },
                { returnDocument: "after" }
            );
            if (!post) break;
            duePosts.push(post);
        }

        if (duePosts.length === 0) return;

        console.log(`[Scheduler] Found ${duePosts.length} post(s) due for publishing.`);

        for (const post of duePosts) {
            try {
                const { zernioPlatforms } = await resolveConnectedZernioPlatforms(
                    post.user,
                    post.platforms
                );

                if (zernioPlatforms.length === 0) {
                    console.error(`[Scheduler] No connected accounts for post ${post._id}`);
                    post.status = "failed";
                    await post.save();
                    continue;
                }

                const zernioPostId = await publishToZernio({
                    content: post.content,
                    zernioPlatforms,
                    platformContents: post.platformContents,
                    mediaUrl: post.mediaUrl ?? undefined,
                    mediaType: post.mediaType ?? undefined,
                });

                post.status = "published";
                post.zernioPostId = zernioPostId;
                await post.save();
                console.log(`[Scheduler] Post ${post._id} published successfully!`);
            } catch (postError: unknown) {
                console.error(`[Scheduler] Failed to publish post ${post._id}:`, postError);
                post.status = "failed";
                await post.save();
            }
        }
    } catch (error) {
        console.error("[Scheduler] Error in background scheduler loop:", error);
    } finally {
        isProcessing = false;
    }
}

export const startScheduler = () => {
    console.log("[Scheduler] Background scheduler initialized. Checking queue every 60 seconds...");

    // Run immediately on startup to catch any posts that were due while server was down
    processDuePosts();

    setInterval(processDuePosts, 60000);
};
