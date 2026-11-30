import { Post } from "../models/Post.js";
import { Account } from "../models/Account.js";
import zernio from "./zernio.js";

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
                { returnDocument: 'after' }
            );
            if (!post) break;
            duePosts.push(post);
        }

        if (duePosts.length === 0) return;

        console.log(`[Scheduler] Found ${duePosts.length} post(s) due for publishing.`);

        for (const post of duePosts) {
            try {
                const platforms = post.platforms;

                const connectedAccounts = await Account.find({
                    user: post.user,
                    platform: { $in: platforms },
                    status: "connected",
                });

                const zernioPlatforms = connectedAccounts
                    .filter((acc) => Boolean(acc.zernioAccountId))
                    .map((acc) => ({
                        platform: acc.platform.toLowerCase(),
                        accountId: acc.zernioAccountId,
                    }));

                if (zernioPlatforms.length === 0) {
                    console.error(`[Scheduler] No connected accounts for post ${post._id}`);
                    post.status = "failed";
                    await post.save();
                    continue;
                }

                const mediaItems: any[] = [];
                if (post.mediaUrl && post.mediaType) {
                    mediaItems.push({
                        type: post.mediaType,
                        url: post.mediaUrl,
                    });
                }

                const zernioPayload: any = {
                    content: post.content,
                    platforms: zernioPlatforms,
                    publishNow: true,
                };

                if (mediaItems.length > 0) {
                    zernioPayload.mediaItems = mediaItems;
                }

                const zernioResult = await zernio.posts.createPost({
                    body: zernioPayload,
                });

                const zernioPostData = zernioResult.data as any;
                const zernioPostId = zernioPostData?.post?._id || zernioPostData?.post?.id || zernioPostData?._id || zernioPostData?.id;

                post.status = "published";
                post.zernioPostId = zernioPostId;
                await post.save();
                console.log(`[Scheduler] Post ${post._id} published successfully!`);
            } catch (postError: any) {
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
