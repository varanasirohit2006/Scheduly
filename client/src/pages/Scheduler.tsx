import { useEffect, useState, useRef, useCallback } from "react";
import { useLocation } from "react-router-dom";
import {
    AlertCircleIcon,
    CheckCircle2Icon,
    CalendarIcon,
    ClockIcon,
    UploadIcon,
    SendIcon,
    ImageIcon,
    FilmIcon,
    XIcon,
    XCircleIcon
} from "lucide-react";
import { api } from "../utils/api";
import { LinkedInIcon, InstagramIcon, FacebookIcon, TwitterIcon } from "../components/BrandIcons";

interface Post {
    _id: string;
    content: string;
    platforms: string[];
    scheduledFor: string;
    mediaUrl?: string;
    mediaType?: "image" | "video";
    status: "draft" | "scheduled" | "publishing" | "published" | "failed";
    createdAt: string;
}

const PLATFORM_CHAR_LIMITS: Record<string, number> = {
    twitter: 280,
    instagram: 2200,
    linkedin: 3000,
    facebook: 63206,
};

interface LocationPrefill {
    content?: string;
    mediaUrl?: string;
    mediaType?: "image" | "video" | "";
}

export default function Scheduler() {
    const location = useLocation();
    const prefill = (location.state as LocationPrefill | null) || null;
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Form States (lazily initialized from AI Composer navigation state if present)
    const [content, setContent] = useState(() => prefill?.content || "");
    const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
    const [date, setDate] = useState("");
    const [time, setTime] = useState("");

    // Media States (supports either uploaded file OR prefilled AI URL)
    const [mediaFile, setMediaFile] = useState<File | null>(null);
    const [mediaUrl, setMediaUrl] = useState(() => prefill?.mediaUrl || "");
    const [mediaType, setMediaType] = useState<"image" | "video" | "">(() => prefill?.mediaType || "");
    const [mediaPreview, setMediaPreview] = useState(() => prefill?.mediaUrl || "");

    // App Data States
    const [posts, setPosts] = useState<Post[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    const platformsList = [
        { id: "twitter", name: "Twitter / X", icon: TwitterIcon, color: "hover:text-[#1da1f2]" },
        { id: "linkedin", name: "LinkedIn", icon: LinkedInIcon, color: "hover:text-[#0a66c2]" },
        { id: "facebook", name: "Facebook", icon: FacebookIcon, color: "hover:text-[#1877f2]" },
        { id: "instagram", name: "Instagram", icon: InstagramIcon, color: "hover:text-[#e1306c]" },
    ];

    // Dynamic character limit based on selected platforms
    const activeCharLimit = selectedPlatforms.length > 0
        ? Math.min(...selectedPlatforms.map(p => PLATFORM_CHAR_LIMITS[p] ?? 3000))
        : 3000;
    const isOverLimit = content.length > activeCharLimit;

    // Today's local date in YYYY-MM-DD for min attribute on date picker
    const todayLocal = new Date().toLocaleDateString("en-CA");

    const fetchPosts = useCallback(async (signal?: AbortSignal) => {
        try {
            const data = await api.get<{ posts?: Post[] } | Post[]>("/posts", signal ? { signal } : undefined);
            const fetched = Array.isArray(data) ? data : data?.posts || [];
            setPosts(fetched);
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") return;
            console.error("Error fetching posts:", err);
            setError("Could not load scheduled posts.");
        } finally {
            setLoading(false);
        }
    }, []);

    // Fetch posts on mount + poll every 10 seconds with cleanup
    useEffect(() => {
        const controller = new AbortController();
        void (async () => {
            await fetchPosts(controller.signal);
        })();

        const interval = setInterval(() => {
            void fetchPosts(controller.signal);
        }, 10000);

        return () => {
            controller.abort();
            clearInterval(interval);
        };
    }, [fetchPosts]);

    // Handle platform toggle selection
    const togglePlatform = (id: string) => {
        setSelectedPlatforms(prev =>
            prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
        );
    };

    // Handle local file selection
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setMediaFile(file);
            setMediaUrl("");

            const isVideo = file.type.startsWith("video/");
            setMediaType(isVideo ? "video" : "image");

            const reader = new FileReader();
            reader.onloadend = () => {
                setMediaPreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    // Remove selected media
    const clearMedia = () => {
        setMediaFile(null);
        setMediaUrl("");
        setMediaType("");
        setMediaPreview("");
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    // Submit form to schedule post
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSuccessMsg(null);

        if (selectedPlatforms.length === 0) {
            setError("Please select at least one social platform.");
            return;
        }

        if (!content.trim()) {
            setError("Post content cannot be empty.");
            return;
        }

        if (isOverLimit) {
            setError(`Post exceeds the ${activeCharLimit}-character limit for the selected platform(s).`);
            return;
        }

        if (!date || !time) {
            setError("Please select both a date and time for scheduling.");
            return;
        }

        const parsedDate = new Date(`${date}T${time}`);
        if (Number.isNaN(parsedDate.getTime())) {
            setError("The selected date or time is invalid.");
            return;
        }

        setSubmitting(true);

        try {
            const scheduledDateTime = parsedDate.toISOString();

            const formData = new FormData();
            formData.append("content", content);
            formData.append("platforms", JSON.stringify(selectedPlatforms));
            formData.append("scheduledFor", scheduledDateTime);

            if (mediaFile) {
                formData.append("media", mediaFile);
            } else if (mediaUrl) {
                formData.append("mediaUrl", mediaUrl);
                if (mediaType) {
                    formData.append("mediaType", mediaType);
                }
            }

            const result = await api.post<{ status?: string }>("/posts", formData);

            if (result?.status === "published") {
                setSuccessMsg("Post published immediately!");
            } else {
                setSuccessMsg("Post scheduled successfully!");
            }

            // Reset form
            setContent("");
            setSelectedPlatforms([]);
            setDate("");
            setTime("");
            clearMedia();

            fetchPosts();
        } catch (err: unknown) {
            console.error("Error scheduling post:", err);
            const message = err instanceof Error ? err.message : "Failed to schedule the post.";
            setError(message);
        } finally {
            setSubmitting(false);
        }
    };

    const getPlatformIcon = (platform: string) => {
        const p = platformsList.find(x => x.id === platform.toLowerCase());
        if (p) {
            const Icon = p.icon;
            return <Icon className="size-4 text-slate-500" />;
        }
        return <AlertCircleIcon className="size-4" />;
    };

    const upcomingPosts = posts.filter(p => p.status === "scheduled" || p.status === "publishing");
    const publishedPosts = posts.filter(p => p.status === "published");
    const failedPosts = posts.filter(p => p.status === "failed");

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                    <div className="size-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-slate-500 text-sm">Loading scheduler queue...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 animate-in fade-in duration-300">

            {/* Left Column: Compose Post */}
            <div className="xl:col-span-6 space-y-6">
                <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs">
                    <h3 className="text-lg font-semibold text-slate-800 mb-5">Compose Post</h3>

                    {error && (
                        <div className="mb-5 p-3.5 bg-red-50 border border-red-100 text-red-600 rounded-xl flex items-start gap-2 text-xs">
                            <AlertCircleIcon className="size-4 shrink-0 mt-0.5" />
                            <span>{error}</span>
                        </div>
                    )}

                    {successMsg && (
                        <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-xl flex items-start gap-2 text-xs">
                            <CheckCircle2Icon className="size-4 shrink-0 mt-0.5" />
                            <span>{successMsg}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-6 text-sm">

                        {/* Target Platforms */}
                        <div>
                            <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">Platforms</label>
                            <div className="flex items-center gap-2">
                                {platformsList.map((p) => {
                                    const IconComponent = p.icon;
                                    const isSelected = selectedPlatforms.includes(p.id);
                                    return (
                                        <button
                                            type="button"
                                            key={p.id}
                                            onClick={() => togglePlatform(p.id)}
                                            className={`size-10 border rounded-xl flex items-center justify-center transition-all cursor-pointer ${isSelected
                                                    ? "bg-indigo-50 border-indigo-200 text-indigo-600"
                                                    : "bg-white border-slate-200 text-slate-400 " + p.color
                                                }`}
                                            title={p.name}
                                        >
                                            <IconComponent className="size-4.5" />
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Content */}
                        <div>
                            <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">Content</label>
                            <div className="relative">
                                <textarea
                                    value={content}
                                    onChange={(e) => setContent(e.target.value)}
                                    placeholder="What do you want to share today?"
                                    className={`w-full h-36 p-4 pb-8 bg-slate-50 border rounded-xl outline-indigo-500 resize-none placeholder-slate-400 leading-relaxed ${
                                        isOverLimit ? "border-rose-300 focus:outline-rose-500" : "border-slate-200"
                                    }`}
                                />
                                <div className={`absolute bottom-3 right-3 text-xs tabular-nums ${
                                    isOverLimit ? "text-rose-600 font-semibold" : "text-slate-400"
                                }`}>
                                    {content.length}/{activeCharLimit}
                                </div>
                            </div>
                            {isOverLimit && (
                                <p className="text-[11px] text-rose-500 mt-1">
                                    Exceeds limit for {selectedPlatforms.includes("twitter") ? "Twitter/X (280 chars)" : "selected platform"}. Please shorten your post.
                                </p>
                            )}
                        </div>

                        {/* Media Upload */}
                        <div>
                            <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">Media (Optional)</label>

                            {mediaPreview ? (
                                <div className="relative border border-slate-200 rounded-xl overflow-hidden bg-slate-50 max-h-56 flex items-center justify-center group">
                                    {mediaType === "video" ? (
                                        <video src={mediaPreview} controls className="max-h-56 w-auto" />
                                    ) : (
                                        <img src={mediaPreview} alt="Preview" className="max-h-56 w-auto object-contain" />
                                    )}
                                    <button
                                        type="button"
                                        onClick={clearMedia}
                                        className="absolute top-2 right-2 p-1.5 bg-slate-900/60 hover:bg-slate-900/80 text-white rounded-lg transition-colors cursor-pointer"
                                    >
                                        <XIcon className="size-3.5" />
                                    </button>
                                </div>
                            ) : (
                                <div
                                    onClick={() => fileInputRef.current?.click()}
                                    className="border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-xl p-6 text-center bg-slate-50/50 hover:bg-slate-50 transition-all cursor-pointer flex flex-col items-center justify-center group"
                                >
                                    <UploadIcon className="size-6 text-slate-300 group-hover:text-indigo-500 mb-2 transition-colors" />
                                    <p className="text-slate-500 text-xs font-semibold">Click to upload image or video</p>
                                    <p className="text-[10px] text-slate-400 mt-1">Supports PNG, JPG, MP4</p>
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        accept="image/*,video/*"
                                        className="hidden"
                                    />
                                </div>
                            )}
                        </div>

                        {/* Date and Time Inputs */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">Date</label>
                                <div className="relative">
                                    <CalendarIcon className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                    <input
                                        type="date"
                                        min={todayLocal}
                                        value={date}
                                        onChange={(e) => setDate(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-indigo-500 text-slate-600 cursor-pointer"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">Time</label>
                                <div className="relative">
                                    <ClockIcon className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                    <input
                                        type="time"
                                        value={time}
                                        onChange={(e) => setTime(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-indigo-500 text-slate-600 cursor-pointer"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition-all disabled:opacity-60 flex items-center justify-center gap-2 shadow-md shadow-indigo-100 hover:shadow-lg hover:shadow-indigo-200 cursor-pointer"
                        >
                            {submitting ? (
                                "Scheduling..."
                            ) : (
                                <>
                                    <span>Schedule Post</span>
                                    <SendIcon className="size-3.5" />
                                </>
                            )}
                        </button>

                    </form>
                </div>
            </div>

            {/* Right Column: Upcoming, Published & Failed Lists */}
            <div className="xl:col-span-6 space-y-6">

                {/* Upcoming List */}
                <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs max-h-[460px] flex flex-col">
                    <div className="flex items-center justify-between mb-5 shrink-0">
                        <div className="flex items-center gap-2">
                            <ClockIcon className="size-4 text-indigo-500" />
                            <h3 className="text-sm font-semibold text-slate-800">Upcoming</h3>
                        </div>
                        <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-[10px] font-bold">
                            {upcomingPosts.length}
                        </span>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                        {upcomingPosts.length === 0 ? (
                            <div className="text-center py-12 border border-dashed border-slate-100 rounded-xl">
                                <p className="text-slate-400 text-xs">No upcoming scheduled posts.</p>
                            </div>
                        ) : (
                            upcomingPosts.map((post) => (
                                <div key={post._id} className="p-4 bg-slate-50/50 border border-slate-100 rounded-xl space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                            {post.platforms.map((plat) => (
                                                <div key={plat} className="p-1 bg-white border border-slate-100 rounded-md shadow-2xs">
                                                    {getPlatformIcon(plat)}
                                                </div>
                                            ))}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {post.status === "publishing" && (
                                                <span className="bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full text-[9px] font-bold">
                                                    Publishing...
                                                </span>
                                            )}
                                            {post.mediaUrl && (
                                                <span className="flex items-center gap-1 bg-white border border-slate-100 px-1.5 py-0.5 rounded-md text-[9px] text-slate-400 font-bold">
                                                    {post.mediaType === "video" ? (
                                                        <FilmIcon className="size-2.5" />
                                                    ) : (
                                                        <ImageIcon className="size-2.5" />
                                                    )}
                                                    <span>{post.mediaType === "video" ? "Video" : "Image"}</span>
                                                </span>
                                            )}
                                            <span className="text-[10px] text-slate-400 font-medium">
                                                {new Date(post.scheduledFor).toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-600 leading-relaxed font-serif line-clamp-2">
                                        {post.content}
                                    </p>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* Published List */}
                <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs max-h-[460px] flex flex-col">
                    <div className="flex items-center justify-between mb-5 shrink-0">
                        <div className="flex items-center gap-2">
                            <SendIcon className="size-4 text-emerald-500" />
                            <h3 className="text-sm font-semibold text-slate-800">Published</h3>
                        </div>
                        <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-[10px] font-bold">
                            {publishedPosts.length}
                        </span>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                        {publishedPosts.length === 0 ? (
                            <div className="text-center py-12 border border-dashed border-slate-100 rounded-xl">
                                <p className="text-slate-400 text-xs">No posts published yet.</p>
                            </div>
                        ) : (
                            publishedPosts.map((post) => (
                                <div key={post._id} className="p-4 bg-slate-50/50 border border-slate-100 rounded-xl space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                            {post.platforms.map((plat) => (
                                                <div key={plat} className="p-1 bg-white border border-slate-100 rounded-md shadow-2xs">
                                                    {getPlatformIcon(plat)}
                                                </div>
                                            ))}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full text-[9px] font-bold border border-emerald-100/50">
                                                Published
                                            </span>
                                            <span className="text-[10px] text-slate-400 font-medium">
                                                {new Date(post.scheduledFor).toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-600 leading-relaxed font-serif line-clamp-2">
                                        {post.content}
                                    </p>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* Failed List (shown if any posts failed) */}
                {failedPosts.length > 0 && (
                    <div className="bg-white rounded-2xl border border-rose-100 p-6 shadow-xs max-h-[460px] flex flex-col">
                        <div className="flex items-center justify-between mb-5 shrink-0">
                            <div className="flex items-center gap-2">
                                <XCircleIcon className="size-4 text-rose-500" />
                                <h3 className="text-sm font-semibold text-slate-800">Failed</h3>
                            </div>
                            <span className="bg-rose-50 text-rose-600 px-2 py-0.5 rounded-full text-[10px] font-bold">
                                {failedPosts.length}
                            </span>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                            {failedPosts.map((post) => (
                                <div key={post._id} className="p-4 bg-rose-50/30 border border-rose-100 rounded-xl space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                            {post.platforms.map((plat) => (
                                                <div key={plat} className="p-1 bg-white border border-slate-100 rounded-md shadow-2xs">
                                                    {getPlatformIcon(plat)}
                                                </div>
                                            ))}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="bg-rose-50 text-rose-600 px-2 py-0.5 rounded-full text-[9px] font-bold border border-rose-100">
                                                Failed
                                            </span>
                                            <span className="text-[10px] text-slate-400 font-medium">
                                                {new Date(post.scheduledFor).toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-600 leading-relaxed font-serif line-clamp-2">
                                        {post.content}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
