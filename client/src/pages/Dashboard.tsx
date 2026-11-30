import { useEffect, useState } from "react";
import { SendIcon, CalendarIcon, AlertCircleIcon, XCircleIcon } from "lucide-react";
import { api } from "../utils/api";

interface Post {
    _id: string;
    content: string;
    platforms: string[];
    scheduledFor: string;
    status: "draft" | "scheduled" | "publishing" | "published" | "failed";
    createdAt: string;
}

export default function Dashboard() {
    const [posts, setPosts] = useState<Post[]>([]);
    const [accountsCount, setAccountsCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        async function fetchDashboardData() {
            try {
                const postsData = await api.get<{ posts?: Post[] } | Post[]>("/posts");
                const fetchedPosts = Array.isArray(postsData)
                    ? postsData
                    : postsData?.posts || [];
                setPosts(fetchedPosts);

                const accountsData = await api.get<{ Accounts?: { status?: string }[]; accounts?: { status?: string }[] } | { status?: string }[]>("/accounts");
                const fetchedAccounts = Array.isArray(accountsData)
                    ? accountsData
                    : accountsData?.Accounts || accountsData?.accounts || [];
                const connectedOnly = fetchedAccounts.filter(
                    (acc) => acc.status?.toLowerCase() === "connected"
                );
                setAccountsCount(connectedOnly.length);
            } catch (err: unknown) {
                console.error("Error fetching dashboard data:", err);
                setError("Failed to load dashboard metrics.");
            } finally {
                setLoading(false);
            }
        }

        fetchDashboardData();
    }, []);

    // Calculate dynamic stats
    const scheduledPosts = posts.filter(p => p.status === "scheduled" || p.status === "publishing");
    const publishedPosts = posts.filter(p => p.status === "published");
    const failedPosts = posts.filter(p => p.status === "failed");

    // Dynamic greeting based on time of day
    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return "Good morning";
        if (hour < 18) return "Good afternoon";
        return "Good evening";
    };

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                    <div className="size-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-slate-500 text-sm">Loading metrics...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-300">
            {/* Header section */}
            <div>
                <h2 className="text-2xl lg:text-3xl font-semibold text-slate-900">
                    {getGreeting()}! 👋
                </h2>
                <p className="text-slate-500 text-sm mt-1">
                    Here's what's happening with your social accounts today.
                </p>
            </div>

            {error && (
                <div className="p-4 bg-amber-50 border border-amber-100 text-amber-700 rounded-2xl flex items-center gap-2.5 text-sm">
                    <AlertCircleIcon className="size-4 shrink-0" />
                    <span>{error} Feel free to add some accounts and posts to see your stats refresh.</span>
                </div>
            )}

            {/* Stats Grid */}
            <div className={`grid grid-cols-1 gap-6 ${failedPosts.length > 0 ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
                {/* Stats Card 1 */}
                <div className="bg-white rounded-2xl border border-slate-100 p-6 flex flex-col justify-between shadow-xs hover:shadow-md hover:border-slate-200/60 transition-all duration-200">
                    <div className="flex justify-between items-start">
                        <span className="text-4xl font-bold text-slate-800 tabular-nums">
                            {scheduledPosts.length}
                        </span>
                        <span className="bg-indigo-50 text-indigo-600 text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-md">
                            Active Queue
                        </span>
                    </div>
                    <div className="mt-4">
                        <p className="text-sm font-medium text-slate-600">Scheduled Posts</p>
                        <p className="text-xs text-slate-400 mt-0.5">Awaiting publication</p>
                    </div>
                </div>

                {/* Stats Card 2 */}
                <div className="bg-white rounded-2xl border border-slate-100 p-6 flex flex-col justify-between shadow-xs hover:shadow-md hover:border-slate-200/60 transition-all duration-200">
                    <div className="flex justify-between items-start">
                        <span className="text-4xl font-bold text-slate-800 tabular-nums">
                            {publishedPosts.length}
                        </span>
                        <span className="bg-emerald-50 text-emerald-600 text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-md">
                            All time
                        </span>
                    </div>
                    <div className="mt-4">
                        <p className="text-sm font-medium text-slate-600">Published Posts</p>
                        <p className="text-xs text-slate-400 mt-0.5">Successfully sent to platforms</p>
                    </div>
                </div>

                {/* Stats Card 3 */}
                <div className="bg-white rounded-2xl border border-slate-100 p-6 flex flex-col justify-between shadow-xs hover:shadow-md hover:border-slate-200/60 transition-all duration-200">
                    <div className="flex justify-between items-start">
                        <span className="text-4xl font-bold text-slate-800 tabular-nums">
                            {accountsCount}
                        </span>
                        <span className="bg-violet-50 text-violet-600 text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-md">
                            Connected
                        </span>
                    </div>
                    <div className="mt-4">
                        <p className="text-sm font-medium text-slate-600">Connected Accounts</p>
                        <p className="text-xs text-slate-400 mt-0.5">Social platforms synced</p>
                    </div>
                </div>

                {/* Stats Card 4 (Failed, shown when > 0) */}
                {failedPosts.length > 0 && (
                    <div className="bg-white rounded-2xl border border-rose-100 p-6 flex flex-col justify-between shadow-xs hover:shadow-md hover:border-rose-200/60 transition-all duration-200">
                        <div className="flex justify-between items-start">
                            <span className="text-4xl font-bold text-rose-600 tabular-nums">
                                {failedPosts.length}
                            </span>
                            <span className="bg-rose-50 text-rose-600 text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-md">
                                Attention
                            </span>
                        </div>
                        <div className="mt-4">
                            <p className="text-sm font-medium text-slate-600">Failed Posts</p>
                            <p className="text-xs text-slate-400 mt-0.5">Could not be published</p>
                        </div>
                    </div>
                )}
            </div>

            {/* Recent Activity Section */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs">
                <h3 className="text-lg font-semibold text-slate-800 mb-6">Recent Activity</h3>

                {posts.length === 0 ? (
                    <div className="text-center py-10 border border-dashed border-slate-100 rounded-xl">
                        <CalendarIcon className="size-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-sm text-slate-500 font-medium">No recent activity found</p>
                        <p className="text-xs text-slate-400 mt-0.5">Posts you schedule or publish will appear here.</p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {posts.slice(0, 5).map((post) => {
                            const isPublished = post.status === "published";
                            const isFailed = post.status === "failed";

                            return (
                                <div key={post._id} className="flex items-start gap-4">
                                    <div className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${
                                        isFailed
                                            ? "bg-rose-50 border border-rose-100 text-rose-500"
                                            : isPublished
                                                ? "bg-emerald-50 border border-emerald-100 text-emerald-600"
                                                : "bg-indigo-50 border border-indigo-100/50 text-indigo-500"
                                    }`}>
                                        {isFailed ? (
                                            <XCircleIcon className="size-4.5" />
                                        ) : isPublished ? (
                                            <SendIcon className="size-4.5" />
                                        ) : (
                                            <CalendarIcon className="size-4.5" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0 pt-0.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                                                isFailed
                                                    ? "bg-rose-50 text-rose-600"
                                                    : isPublished
                                                        ? "bg-emerald-50 text-emerald-600"
                                                        : "bg-indigo-50 text-indigo-600"
                                            }`}>
                                                {post.status}
                                            </span>
                                            <span className="text-slate-300 text-[10px]">•</span>
                                            <span className="text-xs text-slate-400">
                                                {new Date(post.createdAt).toLocaleString()}
                                            </span>
                                        </div>
                                        <p className="text-sm text-slate-600 font-medium mt-1.5 truncate">
                                            {isFailed
                                                ? `Failed to publish to ${post.platforms.join(", ")}`
                                                : isPublished
                                                    ? `Published post to ${post.platforms.join(", ")}`
                                                    : `Scheduled post for ${post.platforms.join(", ")}`
                                            }
                                        </p>
                                        <p className="text-xs text-slate-400 mt-1 line-clamp-1 italic">
                                            "{post.content}"
                                        </p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
