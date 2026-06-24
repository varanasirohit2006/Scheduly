import { Post } from "../models/Post.js";
import { Account } from "../models/Account.js";
import zernio from "./zernio.js";

export const startScheduler = () => {
    console.log("[Scheduler] Background scheduler initialized. Checking queue every 60 seconds...");
    
    setInterval(async () => {
        try {
            const now = new Date();
            console.log(`[Scheduler] Checking for scheduled posts due on or before: ${now.toISOString()}`);
            
            // Find posts that are scheduled and whose schedule time is in the past or present
            const duePosts = await Post.find({
                status: "scheduled",
                scheduledFor: { $lte: now }
            });

            if (duePosts.length === 0) {
                return;
            }

            console.log(`[Scheduler] Found ${duePosts.length} post(s) due for publishing.`);

            for (const post of duePosts) {
                try {
                    console.log(`[Scheduler] Publishing post ID: ${post._id}`);
                    
                    // 1. Get platforms
                    const platforms = post.platforms;
                    
                    // 2. Query user's connected accounts
                    const platformQueries = platforms.map((p: string) => {
                        const lower = p.toLowerCase();
                        if (lower === "facebook") return "Facebook";
                        return lower;
                    });

                    const connectedAccounts = await Account.find({
                        user: post.user,
                        platform: { $in: platformQueries },
                        status: "connected",
                    } as any);

                    const zernioPlatforms = connectedAccounts.map((acc) => ({
                        platform: acc.platform.toLowerCase(),
                        accountId: acc.zernioAccountId,
                    }));

                    if (zernioPlatforms.length === 0) {
                        console.error(`[Scheduler] Error for post ${post._id}: No connected accounts found for selected platforms.`);
                        post.status = "failed";
                        await post.save();
                        continue;
                    }

                    // 3. Build mediaItems
                    const mediaItems: any[] = [];
                    if (post.mediaUrl && post.mediaType) {
                        mediaItems.push({
                            type: post.mediaType,
                            url: post.mediaUrl,
                        });
                    }

                    // 4. Build Zernio payload
                    const zernioPayload: any = {
                        content: post.content,
                        platforms: zernioPlatforms,
                        publishNow: true, // Publish immediately
                    };

                    if (mediaItems.length > 0) {
                        zernioPayload.mediaItems = mediaItems;
                    }

                    console.log(`[Scheduler] Dispatching post ${post._id} to Zernio...`);
                    const zernioResult = await zernio.posts.createPost({
                        body: zernioPayload,
                    });

                    const zernioPostData = zernioResult.data as any;
                    const zernioPostId = zernioPostData?.post?._id || zernioPostData?.post?.id || zernioPostData?._id || zernioPostData?.id;

                    // 5. Update local post status to published
                    post.status = "published";
                    (post as any).zernioPostId = zernioPostId;
                    await post.save();
                    console.log(`[Scheduler] Post ${post._id} successfully published to platforms!`);

                } catch (postError: any) {
                    console.error(`[Scheduler] Failed to publish post ${post._id}:`, postError);
                    post.status = "failed";
                    await post.save();
                }
            }
        } catch (error) {
            console.error("[Scheduler] Error in background scheduler loop:", error);
        }
    }, 60000); // 1 minute
};
