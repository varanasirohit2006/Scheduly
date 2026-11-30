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
    XCircleIcon,
    SparklesIcon,
    ListIcon,
    Edit3Icon,
    Trash2Icon,
    RotateCwIcon,
    Loader2Icon,
} from "lucide-react";
import { api } from "../utils/api";
import { LinkedInIcon, InstagramIcon, FacebookIcon, TwitterIcon } from "../components/BrandIcons";
import { SmartSlotPicker } from "../components/Scheduler/SmartSlotPicker";
import { PostCoachPanel } from "../components/Scheduler/PostCoachPanel";
import { PlatformPreview } from "../components/Scheduler/PlatformPreview";
import { ContentCalendar, type CalendarPost } from "../components/Scheduler/ContentCalendar";

interface Post extends CalendarPost {
    platformContents?: Record<string, string>;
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

function toLocalInputParts(isoDate: string): { date: string; time: string } {
    const dt = new Date(isoDate);
    if (Number.isNaN(dt.getTime())) {
        return { date: "", time: "" };
    }
    const year = dt.getFullYear();
    const month = String(dt.getMonth() + 1).padStart(2, "0");
    const day = String(dt.getDate()).padStart(2, "0");
    const hours = String(dt.getHours()).padStart(2, "0");
    const minutes = String(dt.getMinutes()).padStart(2, "0");
    return {
        date: `${year}-${month}-${day}`,
        time: `${hours}:${minutes}`,
    };
}

export default function Scheduler() {
    const location = useLocation();
    const prefill = (location.state as LocationPrefill | null) || null;
    const fileInputRef = useRef<HTMLInputElement>(null);
    const composeCardRef = useRef<HTMLDivElement>(null);

    // Form States (lazily initialized from AI Composer navigation state if present)
    const [content, setContent] = useState(() => prefill?.content || "");
    const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
    const [platformContents, setPlatformContents] = useState<Record<string, string>>({});
    const [activeCaptionTab, setActiveCaptionTab] = useState<string>("default");
    const [date, setDate] = useState("");
    const [time, setTime] = useState("");
    const [slotReason, setSlotReason] = useState<string | null>(null);

    // Edit Mode State
    const [editingPostId, setEditingPostId] = useState<string | null>(null);

    // Media States (supports either uploaded file OR prefilled AI URL)
    const [mediaFile, setMediaFile] = useState<File | null>(null);
    const [mediaUrl, setMediaUrl] = useState(() => prefill?.mediaUrl || "");
    const [mediaType, setMediaType] = useState<"image" | "video" | "">(() => prefill?.mediaType || "");
    const [mediaPreview, setMediaPreview] = useState(() => prefill?.mediaUrl || "");

    // App Data States
    const [posts, setPosts] = useState<Post[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [adapting, setAdapting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    // Right Column View & Action States
    const [viewMode, setViewMode] = useState<"queue" | "calendar">("queue");
    const [retryingId, setRetryingId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [queueFeedback, setQueueFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);

    const platformsList = [
        { id: "twitter", name: "Twitter / X", icon: TwitterIcon, color: "hover:text-[#1da1f2]" },
        { id: "linkedin", name: "LinkedIn", icon: LinkedInIcon, color: "hover:text-[#0a66c2]" },
        { id: "facebook", name: "Facebook", icon: FacebookIcon, color: "hover:text-[#1877f2]" },
        { id: "instagram", name: "Instagram", icon: InstagramIcon, color: "hover:text-[#e1306c]" },
    ];

    // Effective caption per platform and character limits
    const getEffectiveCaption = (platform: string) => {
        const tailored = platformContents[platform];
        return tailored !== undefined && tailored.trim().length > 0 ? tailored : content;
    };

    const activeCaption =
        activeCaptionTab === "default"
            ? content
            : platformContents[activeCaptionTab] ?? content;

    const overLimitPlatforms = selectedPlatforms.filter((p) => {
        const limit = PLATFORM_CHAR_LIMITS[p] ?? 3000;
        return getEffectiveCaption(p).length > limit;
    });
    const isOverLimit = overLimitPlatforms.length > 0;

    const activeTabCharLimit =
        activeCaptionTab !== "default"
            ? (PLATFORM_CHAR_LIMITS[activeCaptionTab] ?? 3000)
            : selectedPlatforms.length > 0
            ? Math.min(
                  ...selectedPlatforms
                      .filter((p) => !(platformContents[p]?.trim()))
                      .map((p) => PLATFORM_CHAR_LIMITS[p] ?? 3000),
                  3000
              )
            : 3000;

    const isActiveTabOverLimit = activeCaption.length > activeTabCharLimit;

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
        setSelectedPlatforms((prev) => {
            const next = prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id];
            if (!next.includes(activeCaptionTab)) {
                setActiveCaptionTab("default");
            }
            return next;
        });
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

    const resetComposer = () => {
        setEditingPostId(null);
        setContent("");
        setSelectedPlatforms([]);
        setPlatformContents({});
        setActiveCaptionTab("default");
        setDate("");
        setTime("");
        setSlotReason(null);
        clearMedia();
    };

    const handleCancelEdit = () => {
        resetComposer();
        setError(null);
        setSuccessMsg(null);
    };

    // Feature 1: Tailor per Platform (AI)
    const handleAdaptPlatforms = async () => {
        setError(null);
        setSuccessMsg(null);

        if (selectedPlatforms.length === 0) {
            setError("Please select at least one platform before tailoring captions.");
            return;
        }
        if (!content.trim()) {
            setError("Please write base post content before tailoring per platform.");
            return;
        }

        setAdapting(true);
        try {
            const res = await api.post<{ adapted?: Record<string, string> }>("/posts/adapt", {
                content: content.trim(),
                platforms: selectedPlatforms,
            });
            const adapted = res?.adapted || {};
            setPlatformContents((prev) => ({
                ...prev,
                ...adapted,
            }));
            setActiveCaptionTab(selectedPlatforms[0] || "default");
            setSuccessMsg("Tailored captions generated! Review or edit each platform tab below.");
        } catch (err: unknown) {
            console.error("Error adapting post:", err);
            const message = err instanceof Error ? err.message : "Failed to tailor captions per platform.";
            setError(message);
        } finally {
            setAdapting(false);
        }
    };

    const handleActiveCaptionChange = (value: string) => {
        if (activeCaptionTab === "default") {
            setContent(value);
        } else {
            setPlatformContents((prev) => ({
                ...prev,
                [activeCaptionTab]: value,
            }));
        }
    };

    const handleApplyCoachRewrite = (newContent: string) => {
        handleActiveCaptionChange(newContent);
    };

    // Feature 4: Smart Slot selection
    const handleSelectSmartSlot = (dateStr: string, timeStr: string, reason: string) => {
        setDate(dateStr);
        setTime(timeStr);
        setSlotReason(reason);
    };

    // Submit form to create or update scheduled post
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
            setError(
                `Post exceeds the character limit for: ${overLimitPlatforms.join(", ")}. Tailor or shorten those captions.`
            );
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

        const filteredPlatformContents: Record<string, string> = {};
        for (const plat of selectedPlatforms) {
            const tailored = platformContents[plat]?.trim();
            if (tailored) {
                filteredPlatformContents[plat] = tailored;
            }
        }

        setSubmitting(true);

        try {
            const scheduledDateTime = parsedDate.toISOString();

            if (editingPostId) {
                const updated = await api.patch<Post>(`/posts/${editingPostId}`, {
                    content: content.trim(),
                    platforms: selectedPlatforms,
                    scheduledFor: scheduledDateTime,
                    platformContents:
                        Object.keys(filteredPlatformContents).length > 0
                            ? filteredPlatformContents
                            : null,
                });

                if (updated?.status === "published") {
                    setSuccessMsg("Post updated and published!");
                } else {
                    setSuccessMsg("Post updated successfully!");
                }

                resetComposer();
                await fetchPosts();
                return;
            }

            const formData = new FormData();
            formData.append("content", content.trim());
            formData.append("platforms", JSON.stringify(selectedPlatforms));
            formData.append("scheduledFor", scheduledDateTime);

            if (Object.keys(filteredPlatformContents).length > 0) {
                formData.append("platformContents", JSON.stringify(filteredPlatformContents));
            }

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

            resetComposer();
            await fetchPosts();
        } catch (err: unknown) {
            console.error("Error scheduling/updating post:", err);
            const message = err instanceof Error ? err.message : "Failed to save the post.";
            setError(message);
        } finally {
            setSubmitting(false);
        }
    };

    // Feature 2: Load post into composer for editing
    const handleEditPost = (post: CalendarPost) => {
        if (post.status === "published" || post.status === "publishing") {
            setQueueFeedback({
                type: "error",
                text: `Cannot edit a post that is ${post.status}.`,
            });
            return;
        }

        setEditingPostId(post._id);
        setContent(post.content);
        setSelectedPlatforms(post.platforms || []);
        setPlatformContents(post.platformContents ? { ...post.platformContents } : {});
        setActiveCaptionTab("default");

        const { date: localDate, time: localTime } = toLocalInputParts(post.scheduledFor);
        setDate(localDate);
        setTime(localTime);
        setSlotReason(null);

        if (post.mediaUrl) {
            setMediaFile(null);
            setMediaUrl(post.mediaUrl);
            setMediaType(post.mediaType || "image");
            setMediaPreview(post.mediaUrl);
        } else {
            clearMedia();
        }

        setError(null);
        setSuccessMsg(null);
        setQueueFeedback(null);
        composeCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    // Feature 2: Delete post
    const handleDeletePost = async (id: string) => {
        setDeletingId(id);
        setQueueFeedback(null);
        try {
            await api.delete(`/posts/${id}`);
            setPosts((prev) => prev.filter((p) => p._id !== id));
            if (editingPostId === id) {
                resetComposer();
            }
            setQueueFeedback({ type: "success", text: "Post deleted successfully." });
            await fetchPosts();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Failed to delete post.";
            setQueueFeedback({ type: "error", text: message });
        } finally {
            setDeletingId(null);
        }
    };

    // Feature 2: Retry failed post
    const handleRetryPost = async (id: string) => {
        setRetryingId(id);
        setQueueFeedback(null);
        try {
            await api.post<Post>(`/posts/${id}/retry`, {});
            setQueueFeedback({ type: "success", text: "Post retried and published!" });
            await fetchPosts();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Failed to retry post.";
            setQueueFeedback({ type: "error", text: message });
            await fetchPosts();
        } finally {
            setRetryingId(null);
        }
    };

    // Feature 2: Drag-and-Drop reschedule from Calendar
    const handleReschedulePost = async (id: string, newDateIso: string) => {
        setQueueFeedback(null);
        try {
            await api.patch<Post>(`/posts/${id}`, { scheduledFor: newDateIso });
            setQueueFeedback({ type: "success", text: "Post rescheduled!" });
            await fetchPosts();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Failed to reschedule post.";
            setQueueFeedback({ type: "error", text: message });
            await fetchPosts();
        }
    };

    const getPlatformIcon = (platform: string) => {
        const p = platformsList.find((x) => x.id === platform.toLowerCase());
        if (p) {
            const Icon = p.icon;
            return <Icon className="size-4 text-slate-500" />;
        }
        return <AlertCircleIcon className="size-4" />;
    };

    const upcomingPosts = posts.filter((p) => p.status === "scheduled" || p.status === "publishing");
    const publishedPosts = posts.filter((p) => p.status === "published");
    const failedPosts = posts.filter((p) => p.status === "failed");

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

            {/* Left Column: Compose / Edit + Live Preview + AI Coach */}
            <div className="xl:col-span-6 space-y-6">
                <div
                    ref={composeCardRef}
                    className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs"
                >
                    <div className="flex items-center justify-between gap-3 mb-5">
                        <div className="flex items-center gap-2.5">
                            <h3 className="text-lg font-semibold text-slate-800">
                                {editingPostId ? "Edit Scheduled Post" : "Compose Post"}
                            </h3>
                            {editingPostId && (
                                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-600 border border-indigo-200 rounded-full">
                                    Editing
                                </span>
                            )}
                        </div>
                        {editingPostId && (
                            <button
                                type="button"
                                onClick={handleCancelEdit}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            >
                                <XIcon className="size-3.5" />
                                <span>Cancel Edit</span>
                            </button>
                        )}
                    </div>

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
                                            className={`size-10 border rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                                                isSelected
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

                        {/* Content + Per-Platform AI Adaptation */}
                        <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="font-medium text-slate-700 uppercase tracking-wider text-[10px]">
                                    Content
                                </label>
                                <button
                                    type="button"
                                    disabled={adapting || selectedPlatforms.length === 0 || !content.trim()}
                                    onClick={handleAdaptPlatforms}
                                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                                    title="Generate tailored captions for each selected platform"
                                >
                                    {adapting ? (
                                        <>
                                            <Loader2Icon className="size-3.5 animate-spin" />
                                            <span>Tailoring...</span>
                                        </>
                                    ) : (
                                        <>
                                            <SparklesIcon className="size-3.5" />
                                            <span>Tailor per Platform (AI)</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {selectedPlatforms.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setActiveCaptionTab("default")}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                                            activeCaptionTab === "default"
                                                ? "bg-indigo-600 text-white border-indigo-600"
                                                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                                        }`}
                                    >
                                        Default
                                    </button>
                                    {selectedPlatforms.map((platId) => {
                                        const meta = platformsList.find((x) => x.id === platId);
                                        const hasTailored = Boolean(platformContents[platId]?.trim());
                                        const isActive = activeCaptionTab === platId;
                                        return (
                                            <button
                                                type="button"
                                                key={platId}
                                                onClick={() => setActiveCaptionTab(platId)}
                                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                                                    isActive
                                                        ? "bg-indigo-600 text-white border-indigo-600"
                                                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                                                }`}
                                            >
                                                <span>{meta?.name ?? platId}</span>
                                                {hasTailored && (
                                                    <span
                                                        className={`size-1.5 rounded-full ${
                                                            isActive ? "bg-white" : "bg-indigo-500"
                                                        }`}
                                                        title="Custom platform caption active"
                                                    />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="relative">
                                <textarea
                                    value={activeCaption}
                                    onChange={(e) => handleActiveCaptionChange(e.target.value)}
                                    placeholder={
                                        activeCaptionTab === "default"
                                            ? "What do you want to share today?"
                                            : `Custom caption for ${
                                                  platformsList.find((x) => x.id === activeCaptionTab)?.name ??
                                                  activeCaptionTab
                                              }...`
                                    }
                                    className={`w-full h-36 p-4 pb-8 bg-slate-50 border rounded-xl outline-indigo-500 resize-none placeholder-slate-400 leading-relaxed ${
                                        isActiveTabOverLimit
                                            ? "border-rose-300 focus:outline-rose-500"
                                            : "border-slate-200"
                                    }`}
                                />
                                <div
                                    className={`absolute bottom-3 right-3 text-xs tabular-nums ${
                                        isActiveTabOverLimit ? "text-rose-600 font-semibold" : "text-slate-400"
                                    }`}
                                >
                                    {activeCaption.length}/{activeTabCharLimit}
                                </div>
                            </div>

                            {activeCaptionTab !== "default" && platformContents[activeCaptionTab]?.trim() && (
                                <div className="flex items-center justify-between text-[11px] text-slate-400">
                                    <span>
                                        Editing custom caption for{" "}
                                        <strong className="text-slate-600">
                                            {platformsList.find((x) => x.id === activeCaptionTab)?.name ??
                                                activeCaptionTab}
                                        </strong>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setPlatformContents((prev) => {
                                                const copy = { ...prev };
                                                delete copy[activeCaptionTab];
                                                return copy;
                                            })
                                        }
                                        className="text-slate-500 hover:text-rose-600 font-medium cursor-pointer"
                                    >
                                        Reset to Default
                                    </button>
                                </div>
                            )}

                            {isOverLimit && (
                                <p className="text-[11px] text-rose-500 mt-1">
                                    Exceeds character limit for: {overLimitPlatforms.join(", ")}. Please shorten or tailor those captions.
                                </p>
                            )}
                        </div>

                        {/* Media Upload */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label className="font-medium text-slate-700 uppercase tracking-wider text-[10px]">
                                    Media (Optional)
                                </label>
                                {editingPostId && (
                                    <span className="text-[10px] text-slate-400">
                                        Media attachments are locked while editing
                                    </span>
                                )}
                            </div>

                            {mediaPreview ? (
                                <div className="relative border border-slate-200 rounded-xl overflow-hidden bg-slate-50 max-h-56 flex items-center justify-center group">
                                    {mediaType === "video" ? (
                                        <video src={mediaPreview} controls className="max-h-56 w-auto" />
                                    ) : (
                                        <img src={mediaPreview} alt="Preview" className="max-h-56 w-auto object-contain" />
                                    )}
                                    {!editingPostId && (
                                        <button
                                            type="button"
                                            onClick={clearMedia}
                                            className="absolute top-2 right-2 p-1.5 bg-slate-900/60 hover:bg-slate-900/80 text-white rounded-lg transition-colors cursor-pointer"
                                        >
                                            <XIcon className="size-3.5" />
                                        </button>
                                    )}
                                </div>
                            ) : editingPostId ? (
                                <div className="border border-slate-200 rounded-xl p-4 text-center bg-slate-50/50 text-xs text-slate-400">
                                    No media attached to this post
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

                        {/* Feature 4: Smart Best Slots */}
                        <div className="space-y-2.5">
                            <SmartSlotPicker
                                selectedPlatforms={selectedPlatforms}
                                onSelectSlot={handleSelectSmartSlot}
                            />
                            {slotReason && (
                                <div className="px-3 py-2 bg-indigo-50/70 border border-indigo-100 rounded-lg text-[11px] text-indigo-700 flex items-center justify-between gap-2">
                                    <span>
                                        <strong>Selected slot:</strong> {slotReason}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setSlotReason(null)}
                                        className="text-indigo-400 hover:text-indigo-700 cursor-pointer"
                                        aria-label="Dismiss slot reason"
                                    >
                                        <XIcon className="size-3.5" />
                                    </button>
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
                                        onChange={(e) => {
                                            setDate(e.target.value);
                                            setSlotReason(null);
                                        }}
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
                                        onChange={(e) => {
                                            setTime(e.target.value);
                                            setSlotReason(null);
                                        }}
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
                                editingPostId ? "Saving Changes..." : "Scheduling..."
                            ) : (
                                <>
                                    <span>{editingPostId ? "Save Changes" : "Schedule Post"}</span>
                                    <SendIcon className="size-3.5" />
                                </>
                            )}
                        </button>

                    </form>
                </div>

                {/* Feature 5: Live Platform Card Preview */}
                <PlatformPreview
                    content={content}
                    platformContents={platformContents}
                    selectedPlatforms={selectedPlatforms}
                    mediaPreview={mediaPreview}
                    mediaType={mediaType}
                />

                {/* Feature 5: AI Engagement Coach */}
                <PostCoachPanel
                    content={activeCaption}
                    selectedPlatforms={
                        activeCaptionTab !== "default" ? [activeCaptionTab] : selectedPlatforms
                    }
                    onApplyRewrite={handleApplyCoachRewrite}
                />
            </div>

            {/* Right Column: Queue View / Calendar View */}
            <div className="xl:col-span-6 space-y-6">

                {/* View Mode Toggle Header */}
                <div className="bg-white rounded-2xl border border-slate-100 px-5 py-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl">
                        <button
                            type="button"
                            onClick={() => setViewMode("queue")}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                                viewMode === "queue"
                                    ? "bg-white text-indigo-600 shadow-2xs"
                                    : "text-slate-500 hover:text-slate-700"
                            }`}
                        >
                            <ListIcon className="size-3.5" />
                            <span>Queue View</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode("calendar")}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                                viewMode === "calendar"
                                    ? "bg-white text-indigo-600 shadow-2xs"
                                    : "text-slate-500 hover:text-slate-700"
                            }`}
                        >
                            <CalendarIcon className="size-3.5" />
                            <span>Calendar View</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                        <span>{upcomingPosts.length} upcoming</span>
                        <span>·</span>
                        <span>{publishedPosts.length} published</span>
                        {failedPosts.length > 0 && (
                            <>
                                <span>·</span>
                                <span className="text-rose-600 font-semibold">{failedPosts.length} failed</span>
                            </>
                        )}
                    </div>
                </div>

                {queueFeedback && (
                    <div
                        className={`p-3.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                            queueFeedback.type === "error"
                                ? "bg-rose-50 border-rose-100 text-rose-600"
                                : "bg-emerald-50 border-emerald-100 text-emerald-700"
                        }`}
                    >
                        <div className="flex items-center gap-2">
                            {queueFeedback.type === "error" ? (
                                <AlertCircleIcon className="size-4 shrink-0" />
                            ) : (
                                <CheckCircle2Icon className="size-4 shrink-0" />
                            )}
                            <span>{queueFeedback.text}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setQueueFeedback(null)}
                            className="opacity-60 hover:opacity-100 cursor-pointer"
                            aria-label="Dismiss notification"
                        >
                            <XIcon className="size-3.5" />
                        </button>
                    </div>
                )}

                {viewMode === "calendar" ? (
                    <ContentCalendar
                        posts={posts}
                        onEditPost={handleEditPost}
                        onDeletePost={handleDeletePost}
                        onRetryPost={handleRetryPost}
                        onReschedulePost={handleReschedulePost}
                        retryingId={retryingId}
                        deletingId={deletingId}
                    />
                ) : (
                    <>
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
                                    upcomingPosts.map((post) => {
                                        const isPublishing = post.status === "publishing";
                                        const isDeleting = deletingId === post._id;
                                        return (
                                            <div key={post._id} className="p-4 bg-slate-50/50 border border-slate-100 rounded-xl space-y-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1.5">
                                                        {post.platforms.map((plat) => (
                                                            <div key={plat} className="p-1 bg-white border border-slate-100 rounded-md shadow-2xs">
                                                                {getPlatformIcon(plat)}
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <div className="flex items-center gap-2 flex-wrap justify-end">
                                                        {isPublishing && (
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
                                                <div className="flex items-center justify-end gap-2 pt-1">
                                                    <button
                                                        type="button"
                                                        disabled={isPublishing || isDeleting}
                                                        onClick={() => handleEditPost(post)}
                                                        className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                                                    >
                                                        <Edit3Icon className="size-3" />
                                                        <span>Edit</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isPublishing || isDeleting}
                                                        onClick={() => handleDeletePost(post._id)}
                                                        className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                                                    >
                                                        {isDeleting ? (
                                                            <Loader2Icon className="size-3 animate-spin" />
                                                        ) : (
                                                            <Trash2Icon className="size-3" />
                                                        )}
                                                        <span>{isDeleting ? "Deleting..." : "Delete"}</span>
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })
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
                                    {failedPosts.map((post) => {
                                        const isRetrying = retryingId === post._id;
                                        const isDeleting = deletingId === post._id;
                                        return (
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
                                                <div className="flex items-center justify-end gap-2 pt-1">
                                                    <button
                                                        type="button"
                                                        disabled={isRetrying || isDeleting}
                                                        onClick={() => handleRetryPost(post._id)}
                                                        className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                                                    >
                                                        {isRetrying ? (
                                                            <Loader2Icon className="size-3 animate-spin" />
                                                        ) : (
                                                            <RotateCwIcon className="size-3" />
                                                        )}
                                                        <span>{isRetrying ? "Retrying..." : "Retry"}</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isRetrying || isDeleting}
                                                        onClick={() => handleDeletePost(post._id)}
                                                        className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                                                    >
                                                        {isDeleting ? (
                                                            <Loader2Icon className="size-3 animate-spin" />
                                                        ) : (
                                                            <Trash2Icon className="size-3" />
                                                        )}
                                                        <span>{isDeleting ? "Deleting..." : "Delete"}</span>
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </>
                )}

            </div>
        </div>
    );
}
