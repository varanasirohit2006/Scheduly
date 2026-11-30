import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertCircleIcon,
    ArrowRightIcon,
    CalendarIcon,
    CheckCircle2Icon,
    ClockIcon,
    LayersIcon,
    RocketIcon,
    SparklesIcon,
    Trash2Icon,
    XIcon,
} from "lucide-react";
import { api } from "../utils/api";
import {
    FacebookIcon,
    InstagramIcon,
    LinkedInIcon,
    TwitterIcon,
} from "../components/BrandIcons";

interface GeneratedCampaignDay {
    day: number;
    title: string;
    angle: string;
    content: string;
    scheduledFor: string;
    mediaUrl?: string;
    mediaType?: "image" | "video";
}

interface EditableCampaignDay {
    id: string;
    day: number;
    title: string;
    angle: string;
    content: string;
    date: string;
    time: string;
    mediaUrl?: string;
    mediaType?: "image" | "video";
}

interface BulkPostPayload {
    content: string;
    platforms: string[];
    scheduledFor: string;
    mediaUrl?: string;
    mediaType?: "image" | "video";
}

const TONES_LIST = [
    { id: "professional", name: "Professional" },
    { id: "creative", name: "Creative" },
    { id: "funny", name: "Funny" },
    { id: "minimalist", name: "Minimalist" },
    { id: "excited", name: "Excited" },
];

const PLATFORMS_LIST = [
    { id: "twitter", name: "Twitter / X", icon: TwitterIcon, hoverColor: "hover:text-[#1da1f2]" },
    { id: "linkedin", name: "LinkedIn", icon: LinkedInIcon, hoverColor: "hover:text-[#0a66c2]" },
    { id: "facebook", name: "Facebook", icon: FacebookIcon, hoverColor: "hover:text-[#1877f2]" },
    { id: "instagram", name: "Instagram", icon: InstagramIcon, hoverColor: "hover:text-[#e1306c]" },
];

const PLATFORM_CHAR_LIMITS: Record<string, number> = {
    twitter: 280,
    instagram: 2200,
    linkedin: 3000,
    facebook: 63206,
};

const DAY_OPTIONS = [3, 4, 5, 6, 7];

function isoToLocalDateAndTime(isoString: string): { date: string; time: string } {
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) {
        const fallback = new Date();
        return {
            date: fallback.toLocaleDateString("en-CA"),
            time: "09:00",
        };
    }

    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    const hours = String(parsed.getHours()).padStart(2, "0");
    const minutes = String(parsed.getMinutes()).padStart(2, "0");

    return {
        date: `${year}-${month}-${day}`,
        time: `${hours}:${minutes}`,
    };
}

export default function CampaignPlanner() {
    const navigate = useNavigate();
    const redirectTimerRef = useRef<number | null>(null);
    const todayLocal = new Date().toLocaleDateString("en-CA");

    // Campaign generator form state
    const [topic, setTopic] = useState("");
    const [tone, setTone] = useState("professional");
    const [days, setDays] = useState<number>(5);
    const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
    const [startDate, setStartDate] = useState(todayLocal);
    const [generateImages, setGenerateImages] = useState(true);

    // Generated & editable campaign state
    const [campaignDays, setCampaignDays] = useState<EditableCampaignDay[]>([]);
    const [generating, setGenerating] = useState(false);
    const [scheduling, setScheduling] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    useEffect(() => {
        return () => {
            if (redirectTimerRef.current !== null) {
                window.clearTimeout(redirectTimerRef.current);
            }
        };
    }, []);

    const activeCharLimit =
        selectedPlatforms.length > 0
            ? Math.min(...selectedPlatforms.map((p) => PLATFORM_CHAR_LIMITS[p] ?? 3000))
            : 3000;

    const togglePlatform = (id: string) => {
        setSelectedPlatforms((prev) =>
            prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
        );
    };

    const handleGenerateCampaign = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSuccessMsg(null);

        if (!topic.trim()) {
            setError("Please enter a campaign topic or product launch prompt.");
            return;
        }

        if (selectedPlatforms.length === 0) {
            setError("Please select at least one target platform.");
            return;
        }

        if (!startDate) {
            setError("Please choose a start date for the campaign.");
            return;
        }

        setGenerating(true);

        try {
            const response = await api.post<{ campaign?: GeneratedCampaignDay[] }>(
                "/posts/campaign",
                {
                    topic: topic.trim(),
                    tone,
                    days,
                    platforms: selectedPlatforms,
                    startDate,
                    generateImages,
                }
            );

            const generated = Array.isArray(response?.campaign) ? response.campaign : [];
            if (generated.length === 0) {
                setError("No campaign posts were returned. Please try refining your prompt.");
                setCampaignDays([]);
                return;
            }

            const editable: EditableCampaignDay[] = generated.map((item, idx) => {
                const { date, time } = isoToLocalDateAndTime(item.scheduledFor);
                return {
                    id: `day-${item.day ?? idx + 1}-${Date.now()}-${idx}`,
                    day: item.day ?? idx + 1,
                    title: item.title || `Day ${item.day ?? idx + 1}`,
                    angle: item.angle || "Campaign Post",
                    content: item.content || "",
                    date,
                    time,
                    mediaUrl: item.mediaUrl,
                    mediaType: item.mediaType ?? (item.mediaUrl ? "image" : undefined),
                };
            });

            setCampaignDays(editable);
        } catch (err: unknown) {
            console.error("Error generating campaign:", err);
            const message =
                err instanceof Error
                    ? err.message
                    : "Failed to generate campaign series. Please try again.";
            setError(message);
        } finally {
            setGenerating(false);
        }
    };

    const updateDayField = (
        id: string,
        field: "content" | "date" | "time",
        value: string
    ) => {
        setCampaignDays((prev) =>
            prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
        );
    };

    const removeDayImage = (id: string) => {
        setCampaignDays((prev) =>
            prev.map((item) =>
                item.id === id
                    ? { ...item, mediaUrl: undefined, mediaType: undefined }
                    : item
            )
        );
    };

    const removeDay = (id: string) => {
        setCampaignDays((prev) => prev.filter((item) => item.id !== id));
    };

    const handleBulkSchedule = async () => {
        setError(null);
        setSuccessMsg(null);

        if (campaignDays.length === 0) {
            setError("There are no campaign posts to schedule.");
            return;
        }

        if (selectedPlatforms.length === 0) {
            setError("Please select at least one target platform before scheduling.");
            return;
        }

        const postsPayload: BulkPostPayload[] = [];

        for (const item of campaignDays) {
            if (!item.content.trim()) {
                setError(`Day ${item.day} caption cannot be empty.`);
                return;
            }

            if (item.content.length > activeCharLimit) {
                setError(
                    `Day ${item.day} exceeds the ${activeCharLimit}-character limit for the selected platform(s).`
                );
                return;
            }

            if (!item.date || !item.time) {
                setError(`Please select a valid date and time for Day ${item.day}.`);
                return;
            }

            const parsedDate = new Date(`${item.date}T${item.time}`);
            if (Number.isNaN(parsedDate.getTime())) {
                setError(`Invalid date or time on Day ${item.day}.`);
                return;
            }

            const entry: BulkPostPayload = {
                content: item.content.trim(),
                platforms: selectedPlatforms,
                scheduledFor: parsedDate.toISOString(),
            };

            if (item.mediaUrl) {
                entry.mediaUrl = item.mediaUrl;
                entry.mediaType = item.mediaType || "image";
            }

            postsPayload.push(entry);
        }

        setScheduling(true);

        try {
            await api.post("/posts/bulk", { posts: postsPayload });
            const count = postsPayload.length;
            setCampaignDays([]);
            setSuccessMsg(
                `Successfully scheduled ${count} campaign ${count === 1 ? "post" : "posts"}! Redirecting to Scheduler...`
            );

            redirectTimerRef.current = window.setTimeout(() => {
                navigate("/schedule");
            }, 1200);
        } catch (err: unknown) {
            console.error("Error bulk scheduling campaign:", err);
            const message =
                err instanceof Error
                    ? err.message
                    : "Failed to bulk schedule campaign posts. Ensure your target platforms are connected.";
            setError(message);
        } finally {
            setScheduling(false);
        }
    };

    const hasOverLimitDay = campaignDays.some((d) => d.content.length > activeCharLimit);

    return (
        <div className="max-w-5xl mx-auto space-y-8 pb-20 animate-in fade-in duration-300">
            {/* Hero / Form Card */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 lg:p-8 shadow-xs space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-5">
                    <div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-600 uppercase tracking-widest mb-1">
                            <RocketIcon className="size-3.5" />
                            <span>1 Topic &rarr; Multi-Day Content Plan</span>
                        </div>
                        <h2 className="text-xl lg:text-2xl font-serif font-semibold text-slate-800">
                            AI Campaign Series Generator
                        </h2>
                        <p className="text-xs text-slate-500 mt-1">
                            Describe your launch, announcement, or theme and generate a cohesive multi-day posting schedule.
                        </p>
                    </div>
                </div>

                {error && (
                    <div className="p-3.5 bg-red-50 border border-red-100 text-red-600 rounded-xl flex items-start gap-2 text-xs">
                        <AlertCircleIcon className="size-4 shrink-0 mt-0.5" />
                        <span>{error}</span>
                    </div>
                )}

                {successMsg && (
                    <div className="p-4 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2">
                            <CheckCircle2Icon className="size-4 shrink-0 mt-0.5" />
                            <span className="font-medium">{successMsg}</span>
                        </div>
                        <Link
                            to="/schedule"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold transition-colors shrink-0"
                        >
                            <span>Go to Scheduler</span>
                            <ArrowRightIcon className="size-3.5" />
                        </Link>
                    </div>
                )}

                <form onSubmit={handleGenerateCampaign} className="space-y-6">
                    {/* Topic Input */}
                    <div>
                        <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">
                            Campaign Topic / Launch Prompt
                        </label>
                        <textarea
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                            placeholder="e.g., Launching our AI-powered productivity app Scheduly 2.0 with smart scheduling, analytics, and team collaboration..."
                            className="w-full h-24 p-4 bg-slate-50 border border-slate-200 rounded-xl outline-indigo-500 resize-none text-sm text-slate-700 placeholder-slate-400 leading-relaxed"
                            required
                        />
                    </div>

                    {/* Tone Pills */}
                    <div>
                        <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">
                            Brand Tone
                        </label>
                        <div className="flex items-center gap-2 flex-wrap">
                            {TONES_LIST.map((t) => {
                                const isSelected = tone === t.id;
                                return (
                                    <button
                                        type="button"
                                        key={t.id}
                                        onClick={() => setTone(t.id)}
                                        className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                                            isSelected
                                                ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                                                : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                        }`}
                                    >
                                        {t.name}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Platforms, Days, Start Date, Image Toggle */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-end">
                        {/* Target Platforms */}
                        <div>
                            <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">
                                Target Platforms
                            </label>
                            <div className="flex items-center gap-2">
                                {PLATFORMS_LIST.map((p) => {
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
                                                    : `bg-white border-slate-200 text-slate-400 ${p.hoverColor}`
                                            }`}
                                            title={p.name}
                                        >
                                            <IconComponent className="size-4.5" />
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Number of Days */}
                        <div>
                            <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">
                                Campaign Length ({days} Days)
                            </label>
                            <div className="flex items-center gap-1.5">
                                {DAY_OPTIONS.map((d) => (
                                    <button
                                        type="button"
                                        key={d}
                                        onClick={() => setDays(d)}
                                        className={`flex-1 h-10 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                            days === d
                                                ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                                                : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                                        }`}
                                    >
                                        {d}d
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Start Date */}
                        <div>
                            <label className="block mb-2 font-medium text-slate-700 uppercase tracking-wider text-[10px]">
                                Start Date
                            </label>
                            <div className="relative">
                                <CalendarIcon className="size-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="date"
                                    value={startDate}
                                    min={todayLocal}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="w-full h-10 pl-10 pr-3 bg-slate-50 border border-slate-200 rounded-xl outline-indigo-500 text-xs text-slate-700"
                                    required
                                />
                            </div>
                        </div>

                        {/* AI Image Toggle */}
                        <div className="h-10 flex items-center justify-between px-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                            <span className="text-xs text-slate-600 font-medium">Generate AI Images</span>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={generateImages}
                                onClick={() => setGenerateImages((prev) => !prev)}
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                                    generateImages ? "bg-indigo-600" : "bg-slate-300"
                                }`}
                            >
                                <span
                                    className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                        generateImages ? "translate-x-4" : "translate-x-0"
                                    }`}
                                />
                            </button>
                        </div>
                    </div>

                    {/* Submit */}
                    <div className="flex justify-end pt-2">
                        <button
                            type="submit"
                            disabled={generating || !topic.trim()}
                            className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl font-semibold text-xs shadow-sm transition-all flex items-center gap-2 cursor-pointer"
                        >
                            {generating ? (
                                <>
                                    <div className="size-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    <span>Generating {days}-Day Plan...</span>
                                </>
                            ) : (
                                <>
                                    <SparklesIcon className="size-4" />
                                    <span>Generate {days}-Day Campaign</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>

            {/* Generated Editable Campaign Series */}
            {campaignDays.length > 0 && (
                <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-300">
                    {/* Header + Bulk Action */}
                    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <div className="flex items-center gap-2">
                                <LayersIcon className="size-4 text-indigo-600" />
                                <h3 className="text-base font-semibold text-slate-800">
                                    Campaign Draft ({campaignDays.length}{" "}
                                    {campaignDays.length === 1 ? "post" : "posts"})
                                </h3>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Review and customize each day&apos;s caption or schedule time before bulk publishing.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={handleBulkSchedule}
                            disabled={scheduling || hasOverLimitDay || selectedPlatforms.length === 0}
                            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white rounded-xl font-semibold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
                        >
                            {scheduling ? (
                                <>
                                    <div className="size-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    <span>Scheduling...</span>
                                </>
                            ) : (
                                <>
                                    <CalendarIcon className="size-3.5" />
                                    <span>
                                        Bulk Schedule All ({campaignDays.length}{" "}
                                        {campaignDays.length === 1 ? "post" : "posts"})
                                    </span>
                                </>
                            )}
                        </button>
                    </div>

                    {/* Day Cards */}
                    <div className="grid grid-cols-1 gap-5">
                        {campaignDays.map((item) => {
                            const overLimit = item.content.length > activeCharLimit;
                            return (
                                <div
                                    key={item.id}
                                    className="bg-white rounded-2xl border border-slate-100 p-6 shadow-xs hover:border-slate-200/80 transition-all space-y-4"
                                >
                                    {/* Card Header */}
                                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-50 pb-3">
                                        <div className="flex items-center gap-2.5 flex-wrap">
                                            <span className="bg-indigo-600 text-white px-2.5 py-1 rounded-lg text-[11px] font-bold">
                                                Day {item.day}
                                            </span>
                                            <h4 className="text-sm font-semibold text-slate-800">
                                                {item.title}
                                            </h4>
                                            {item.angle && (
                                                <span className="bg-indigo-50 text-indigo-600 px-2.5 py-0.5 rounded-full text-[10px] font-semibold">
                                                    {item.angle}
                                                </span>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => removeDay(item.id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                            title="Remove day from batch"
                                        >
                                            <Trash2Icon className="size-3.5" />
                                            <span>Remove</span>
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                        {/* Caption + Date/Time */}
                                        <div
                                            className={
                                                item.mediaUrl
                                                    ? "lg:col-span-8 space-y-4"
                                                    : "lg:col-span-12 space-y-4"
                                            }
                                        >
                                            <div>
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <label className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                                                        Post Caption
                                                    </label>
                                                    <span
                                                        className={`text-[11px] tabular-nums ${
                                                            overLimit
                                                                ? "text-rose-600 font-semibold"
                                                                : "text-slate-400"
                                                        }`}
                                                    >
                                                        {item.content.length}/{activeCharLimit}
                                                    </span>
                                                </div>
                                                <textarea
                                                    value={item.content}
                                                    onChange={(e) =>
                                                        updateDayField(
                                                            item.id,
                                                            "content",
                                                            e.target.value
                                                        )
                                                    }
                                                    className={`w-full h-32 p-3.5 bg-slate-50 border rounded-xl outline-indigo-500 resize-none text-sm text-slate-700 leading-relaxed ${
                                                        overLimit
                                                            ? "border-rose-300 focus:outline-rose-500"
                                                            : "border-slate-200"
                                                    }`}
                                                />
                                                {overLimit && (
                                                    <p className="text-[11px] text-rose-500 mt-1">
                                                        Exceeds {activeCharLimit}-character limit for selected platform(s).
                                                    </p>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block mb-1 text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                                                        Date
                                                    </label>
                                                    <div className="relative">
                                                        <CalendarIcon className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                        <input
                                                            type="date"
                                                            value={item.date}
                                                            min={todayLocal}
                                                            onChange={(e) =>
                                                                updateDayField(
                                                                    item.id,
                                                                    "date",
                                                                    e.target.value
                                                                )
                                                            }
                                                            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-indigo-500 text-xs text-slate-700"
                                                        />
                                                    </div>
                                                </div>
                                                <div>
                                                    <label className="block mb-1 text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                                                        Time
                                                    </label>
                                                    <div className="relative">
                                                        <ClockIcon className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                        <input
                                                            type="time"
                                                            value={item.time}
                                                            onChange={(e) =>
                                                                updateDayField(
                                                                    item.id,
                                                                    "time",
                                                                    e.target.value
                                                                )
                                                            }
                                                            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-indigo-500 text-xs text-slate-700"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Optional AI Media Preview */}
                                        {item.mediaUrl && (
                                            <div className="lg:col-span-4 flex flex-col">
                                                <label className="block mb-1.5 text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                                                    AI Media Preview
                                                </label>
                                                <div className="relative flex-1 min-h-40 border border-slate-200 rounded-xl overflow-hidden bg-slate-50 flex items-center justify-center">
                                                    <img
                                                        src={item.mediaUrl}
                                                        alt={item.title}
                                                        className="max-h-52 w-full object-cover"
                                                        onError={(e) => {
                                                            (
                                                                e.target as HTMLImageElement
                                                            ).style.display = "none";
                                                        }}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => removeDayImage(item.id)}
                                                        className="absolute top-2 right-2 p-1.5 bg-slate-900/60 hover:bg-slate-900/80 text-white rounded-lg transition-colors cursor-pointer"
                                                        title="Remove image from this day"
                                                    >
                                                        <XIcon className="size-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
