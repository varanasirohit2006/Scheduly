import { useState } from "react";
import {
    HeartIcon,
    MessageCircleIcon,
    Repeat2Icon,
    Share2Icon,
    BookmarkIcon,
    ThumbsUpIcon,
    SendIcon,
    BarChart2Icon,
    SparklesIcon,
    ImageIcon,
    GlobeIcon,
    MoreHorizontalIcon,
} from "lucide-react";
import { LinkedInIcon, InstagramIcon, FacebookIcon, TwitterIcon } from "../BrandIcons";

export interface PlatformPreviewProps {
    content: string;
    platformContents?: Record<string, string>;
    selectedPlatforms: string[];
    mediaPreview?: string;
    mediaType?: "image" | "video" | "";
}

type PlatformId = "twitter" | "linkedin" | "instagram" | "facebook";

interface PlatformMeta {
    id: PlatformId;
    label: string;
    limit: number;
    handle: string;
    displayName: string;
    accentClass: string;
    icon: typeof TwitterIcon;
}

const PLATFORMS: PlatformMeta[] = [
    {
        id: "twitter",
        label: "Twitter / X",
        limit: 280,
        handle: "@scheduly_hq",
        displayName: "Scheduly",
        accentClass: "text-sky-600 bg-sky-50 border-sky-200",
        icon: TwitterIcon,
    },
    {
        id: "linkedin",
        label: "LinkedIn",
        limit: 3000,
        handle: "Social Growth & Automation",
        displayName: "Scheduly",
        accentClass: "text-blue-700 bg-blue-50 border-blue-200",
        icon: LinkedInIcon,
    },
    {
        id: "instagram",
        label: "Instagram",
        limit: 2200,
        handle: "scheduly.app",
        displayName: "scheduly.app",
        accentClass: "text-pink-600 bg-pink-50 border-pink-200",
        icon: InstagramIcon,
    },
    {
        id: "facebook",
        label: "Facebook",
        limit: 63206,
        handle: "Sponsored · Public",
        displayName: "Scheduly",
        accentClass: "text-blue-600 bg-blue-50 border-blue-200",
        icon: FacebookIcon,
    },
];

export function PlatformPreview({
    content,
    platformContents,
    selectedPlatforms,
    mediaPreview,
    mediaType,
}: PlatformPreviewProps) {
    const [chosenTab, setChosenTab] = useState<PlatformId>("twitter");

    const normalizedSelected = selectedPlatforms.map((p) => p.toLowerCase());
    const activePlatform: PlatformId =
        normalizedSelected.length > 0 && !normalizedSelected.includes(chosenTab)
            ? ((PLATFORMS.find((p) => normalizedSelected.includes(p.id))?.id) ?? "twitter")
            : chosenTab;

    const meta = PLATFORMS.find((p) => p.id === activePlatform) ?? PLATFORMS[0];
    const tailoredText = platformContents?.[activePlatform];
    const isTailored =
        typeof tailoredText === "string" &&
        tailoredText.trim().length > 0 &&
        tailoredText !== content;
    const displayCaption = tailoredText ?? content;
    const charCount = displayCaption.length;
    const isOverLimit = charCount > meta.limit;

    const renderMedia = (aspectClass = "max-h-60") => {
        if (!mediaPreview) {
            if (activePlatform === "instagram") {
                return (
                    <div className="w-full aspect-square max-h-56 bg-slate-50 border border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center text-slate-400 gap-2">
                        <ImageIcon className="size-7 text-slate-300" />
                        <span className="text-[11px] font-medium">
                            Attach an image or video for Instagram
                        </span>
                    </div>
                );
            }
            return null;
        }

        return (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950/5 flex items-center justify-center">
                {mediaType === "video" ? (
                    <video
                        src={mediaPreview}
                        controls
                        className={`w-full ${aspectClass} object-contain`}
                    />
                ) : (
                    <img
                        src={mediaPreview}
                        alt="Post media preview"
                        className={`w-full ${aspectClass} object-cover`}
                    />
                )}
            </div>
        );
    };

    const renderEngagementBar = () => {
        switch (activePlatform) {
            case "twitter":
                return (
                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 text-slate-400 text-xs">
                        <span className="flex items-center gap-1.5">
                            <MessageCircleIcon className="size-3.5" /> 14
                        </span>
                        <span className="flex items-center gap-1.5">
                            <Repeat2Icon className="size-3.5" /> 28
                        </span>
                        <span className="flex items-center gap-1.5">
                            <HeartIcon className="size-3.5" /> 142
                        </span>
                        <span className="flex items-center gap-1.5">
                            <BarChart2Icon className="size-3.5" /> 2.4K
                        </span>
                        <span className="flex items-center gap-1.5">
                            <BookmarkIcon className="size-3.5" />
                        </span>
                    </div>
                );
            case "linkedin":
                return (
                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 text-slate-500 text-[11px] font-medium">
                        <span className="flex items-center gap-1.5">
                            <ThumbsUpIcon className="size-3.5" /> Like
                        </span>
                        <span className="flex items-center gap-1.5">
                            <MessageCircleIcon className="size-3.5" /> Comment
                        </span>
                        <span className="flex items-center gap-1.5">
                            <Repeat2Icon className="size-3.5" /> Repost
                        </span>
                        <span className="flex items-center gap-1.5">
                            <SendIcon className="size-3.5" /> Send
                        </span>
                    </div>
                );
            case "instagram":
                return (
                    <div className="flex items-center justify-between pt-1 text-slate-700">
                        <div className="flex items-center gap-3.5">
                            <HeartIcon className="size-4.5" />
                            <MessageCircleIcon className="size-4.5" />
                            <SendIcon className="size-4.5" />
                        </div>
                        <BookmarkIcon className="size-4.5" />
                    </div>
                );
            case "facebook":
                return (
                    <div className="flex items-center justify-around pt-2.5 border-t border-slate-100 text-slate-500 text-xs font-medium">
                        <span className="flex items-center gap-1.5">
                            <ThumbsUpIcon className="size-3.5" /> Like
                        </span>
                        <span className="flex items-center gap-1.5">
                            <MessageCircleIcon className="size-3.5" /> Comment
                        </span>
                        <span className="flex items-center gap-1.5">
                            <Share2Icon className="size-3.5" /> Share
                        </span>
                    </div>
                );
        }
    };

    return (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-800">Live Preview</h4>
                    {isTailored && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-600 border border-indigo-100">
                            <SparklesIcon className="size-2.5" />
                            AI Tailored
                        </span>
                    )}
                </div>
                <span
                    className={`text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full border ${
                        isOverLimit
                            ? "bg-rose-50 text-rose-600 border-rose-200"
                            : "bg-slate-50 text-slate-500 border-slate-200"
                    }`}
                >
                    {charCount} / {meta.limit} chars
                </span>
            </div>

            {/* Platform Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-50 rounded-xl border border-slate-100">
                {PLATFORMS.map((platform) => {
                    const Icon = platform.icon;
                    const isActive = platform.id === activePlatform;
                    const isSelected = normalizedSelected.includes(platform.id);

                    return (
                        <button
                            key={platform.id}
                            type="button"
                            onClick={() => setChosenTab(platform.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                                isActive
                                    ? "bg-white text-slate-800 shadow-2xs border border-slate-200"
                                    : "text-slate-500 hover:text-slate-700"
                            }`}
                        >
                            <Icon className="size-3.5 shrink-0" />
                            <span className="truncate">{platform.label.split(" ")[0]}</span>
                            {isSelected && (
                                <span
                                    className="size-1.5 rounded-full bg-indigo-500 shrink-0"
                                    title="Selected for publishing"
                                />
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Simulated Social Post Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
                {/* Card Header */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div
                            className={`size-9 rounded-full border flex items-center justify-center font-bold text-xs ${meta.accentClass}`}
                        >
                            S
                        </div>
                        <div className="leading-tight">
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-800">
                                    {meta.displayName}
                                </span>
                                {activePlatform === "twitter" && (
                                    <span className="text-[11px] text-slate-400">
                                        {meta.handle} · Now
                                    </span>
                                )}
                            </div>
                            {activePlatform !== "twitter" && (
                                <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                    <span>{meta.handle}</span>
                                    {activePlatform !== "instagram" && (
                                        <>
                                            <span>·</span>
                                            <GlobeIcon className="size-2.5" />
                                        </>
                                    )}
                                </p>
                            )}
                        </div>
                    </div>
                    <MoreHorizontalIcon className="size-4 text-slate-400" />
                </div>

                {/* Instagram puts media above caption; others put caption first */}
                {activePlatform === "instagram" ? (
                    <>
                        {renderMedia("max-h-64")}
                        {renderEngagementBar()}
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                            <span className="font-semibold text-slate-900 mr-1.5">
                                {meta.displayName}
                            </span>
                            {displayCaption.trim() ? (
                                displayCaption
                            ) : (
                                <span className="text-slate-400 italic">
                                    Your post caption preview will appear here...
                                </span>
                            )}
                        </p>
                    </>
                ) : (
                    <>
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                            {displayCaption.trim() ? (
                                displayCaption
                            ) : (
                                <span className="text-slate-400 italic">
                                    Your post caption preview will appear here...
                                </span>
                            )}
                        </p>
                        {renderMedia("max-h-60")}
                        {renderEngagementBar()}
                    </>
                )}
            </div>
        </div>
    );
}

export default PlatformPreview;
