import { useMemo, useState } from "react";
import {
    ChevronLeftIcon,
    ChevronRightIcon,
    CalendarIcon,
    ClockIcon,
    Edit3Icon,
    Trash2Icon,
    RotateCwIcon,
    ImageIcon,
    FilmIcon,
    XIcon,
    GripVerticalIcon,
    AlertCircleIcon,
} from "lucide-react";
import { LinkedInIcon, InstagramIcon, FacebookIcon, TwitterIcon } from "../BrandIcons";

export interface CalendarPost {
    _id: string;
    content: string;
    platformContents?: Record<string, string>;
    platforms: string[];
    scheduledFor: string;
    mediaUrl?: string;
    mediaType?: "image" | "video";
    status: "draft" | "scheduled" | "publishing" | "published" | "failed";
    createdAt: string;
}

export interface ContentCalendarProps {
    posts: CalendarPost[];
    onEditPost: (post: CalendarPost) => void;
    onDeletePost: (id: string) => void;
    onRetryPost: (id: string) => void;
    onReschedulePost: (id: string, newDateIso: string) => void;
    retryingId?: string | null;
    deletingId?: string | null;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS_STYLES: Record<
    CalendarPost["status"],
    { pill: string; badge: string; dot: string; label: string }
> = {
    scheduled: {
        pill: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100/80",
        badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
        dot: "bg-indigo-500",
        label: "Scheduled",
    },
    publishing: {
        pill: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100/80",
        badge: "bg-amber-50 text-amber-700 border-amber-200",
        dot: "bg-amber-500",
        label: "Publishing",
    },
    published: {
        pill: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/80",
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dot: "bg-emerald-500",
        label: "Published",
    },
    failed: {
        pill: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/80",
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        dot: "bg-rose-500",
        label: "Failed",
    },
    draft: {
        pill: "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70",
        badge: "bg-slate-100 text-slate-600 border-slate-200",
        dot: "bg-slate-400",
        label: "Draft",
    },
};

function toLocalDayKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function renderPlatformIcon(platform: string, className = "size-3.5") {
    switch (platform.toLowerCase()) {
        case "twitter":
            return <TwitterIcon className={className} />;
        case "linkedin":
            return <LinkedInIcon className={className} />;
        case "instagram":
            return <InstagramIcon className={className} />;
        case "facebook":
            return <FacebookIcon className={className} />;
        default:
            return <AlertCircleIcon className={className} />;
    }
}

export function ContentCalendar({
    posts,
    onEditPost,
    onDeletePost,
    onRetryPost,
    onReschedulePost,
    retryingId = null,
    deletingId = null,
}: ContentCalendarProps) {
    const now = new Date();
    const [currentMonth, setCurrentMonth] = useState<Date>(
        () => new Date(now.getFullYear(), now.getMonth(), 1)
    );
    const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
    const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
    const [draggedPostId, setDraggedPostId] = useState<string | null>(null);
    const [dragOverDayKey, setDragOverDayKey] = useState<string | null>(null);

    const todayKey = toLocalDayKey(new Date());

    const postsByDay = useMemo(() => {
        const grouped = new Map<string, CalendarPost[]>();
        for (const post of posts) {
            const d = new Date(post.scheduledFor);
            if (Number.isNaN(d.getTime())) continue;
            const key = toLocalDayKey(d);
            const list = grouped.get(key) ?? [];
            list.push(post);
            grouped.set(key, list);
        }
        for (const [, list] of grouped) {
            list.sort(
                (a, b) =>
                    new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime()
            );
        }
        return grouped;
    }, [posts]);

    const calendarDays = useMemo(() => {
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        const firstDayOfMonth = new Date(year, month, 1);
        const startOffset = firstDayOfMonth.getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

        const cells: Array<{ date: Date; key: string; isCurrentMonth: boolean }> = [];
        for (let i = 0; i < totalCells; i++) {
            const cellDate = new Date(year, month, 1 - startOffset + i);
            cells.push({
                date: cellDate,
                key: toLocalDayKey(cellDate),
                isCurrentMonth: cellDate.getMonth() === month,
            });
        }
        return cells;
    }, [currentMonth]);

    const selectedDayPosts = useMemo(() => {
        if (!selectedDayKey) return [];
        return postsByDay.get(selectedDayKey) ?? [];
    }, [postsByDay, selectedDayKey]);

    const monthLabel = currentMonth.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
    });

    const handlePrevMonth = () => {
        setCurrentMonth(
            (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
        );
    };

    const handleNextMonth = () => {
        setCurrentMonth(
            (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
        );
    };

    const handleToday = () => {
        const today = new Date();
        setCurrentMonth(new Date(today.getFullYear(), today.getMonth(), 1));
        setSelectedDayKey(toLocalDayKey(today));
        setSelectedPostId(null);
    };

    const canDragPost = (post: CalendarPost) =>
        post.status === "scheduled" || post.status === "failed";

    const handleDragStart = (
        e: React.DragEvent<HTMLButtonElement>,
        post: CalendarPost
    ) => {
        if (!canDragPost(post)) {
            e.preventDefault();
            return;
        }
        e.dataTransfer.setData("text/plain", post._id);
        e.dataTransfer.effectAllowed = "move";
        setDraggedPostId(post._id);
    };

    const handleDragEnd = () => {
        setDraggedPostId(null);
        setDragOverDayKey(null);
    };

    const handleDropOnDay = (
        e: React.DragEvent<HTMLDivElement>,
        targetDate: Date,
        targetKey: string
    ) => {
        e.preventDefault();
        setDragOverDayKey(null);

        const postId = e.dataTransfer.getData("text/plain") || draggedPostId;
        setDraggedPostId(null);
        if (!postId) return;

        const post = posts.find((p) => p._id === postId);
        if (!post || !canDragPost(post)) return;

        const origDate = new Date(post.scheduledFor);
        if (Number.isNaN(origDate.getTime())) return;

        if (toLocalDayKey(origDate) === targetKey) return;

        const newDate = new Date(
            targetDate.getFullYear(),
            targetDate.getMonth(),
            targetDate.getDate(),
            origDate.getHours(),
            origDate.getMinutes(),
            origDate.getSeconds(),
            origDate.getMilliseconds()
        );

        onReschedulePost(post._id, newDate.toISOString());
        setSelectedDayKey(targetKey);
        setSelectedPostId(post._id);
    };

    const formatSelectedDayHeading = (dayKey: string) => {
        const [y, m, d] = dayKey.split("-").map(Number);
        const dt = new Date(y, m - 1, d);
        return dt.toLocaleDateString(undefined, {
            weekday: "long",
            month: "short",
            day: "numeric",
            year: "numeric",
        });
    };

    return (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
            {/* Header Bar */}
            <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                    <div className="size-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        <CalendarIcon className="size-4.5" />
                    </div>
                    <div>
                        <h3 className="text-base font-semibold text-slate-800">{monthLabel}</h3>
                        <p className="text-[11px] text-slate-400">
                            Click any day or post to manage. Drag scheduled or failed posts to reschedule.
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={handleToday}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                    >
                        Today
                    </button>
                    <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                        <button
                            type="button"
                            onClick={handlePrevMonth}
                            aria-label="Previous month"
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-white rounded-md transition-colors"
                        >
                            <ChevronLeftIcon className="size-4" />
                        </button>
                        <button
                            type="button"
                            onClick={handleNextMonth}
                            aria-label="Next month"
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-white rounded-md transition-colors"
                        >
                            <ChevronRightIcon className="size-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Status Legend */}
            <div className="px-5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                {(["scheduled", "publishing", "published", "failed", "draft"] as const).map(
                    (status) => (
                        <div key={status} className="flex items-center gap-1.5">
                            <span
                                className={`size-2 rounded-full ${STATUS_STYLES[status].dot}`}
                            />
                            <span className="font-medium">{STATUS_STYLES[status].label}</span>
                        </div>
                    )
                )}
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/40">
                {WEEKDAYS.map((day) => (
                    <div
                        key={day}
                        className="py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                    >
                        {day}
                    </div>
                ))}
            </div>

            {/* Month Grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 border-b border-slate-100">
                {calendarDays.map(({ date, key, isCurrentMonth }) => {
                    const dayPosts = postsByDay.get(key) ?? [];
                    const isToday = key === todayKey;
                    const isSelected = key === selectedDayKey;
                    const isDragTarget = key === dragOverDayKey;

                    return (
                        <div
                            key={key}
                            onClick={() => {
                                setSelectedDayKey(key);
                                setSelectedPostId(null);
                            }}
                            onDragOver={(e) => {
                                if (!draggedPostId) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "move";
                                if (dragOverDayKey !== key) setDragOverDayKey(key);
                            }}
                            onDragLeave={() => {
                                if (dragOverDayKey === key) setDragOverDayKey(null);
                            }}
                            onDrop={(e) => handleDropOnDay(e, date, key)}
                            className={`min-h-[104px] p-1.5 transition-colors cursor-pointer flex flex-col gap-1 ${
                                isCurrentMonth ? "bg-white" : "bg-slate-50/60"
                            } ${
                                isDragTarget
                                    ? "bg-indigo-50/70 ring-2 ring-inset ring-indigo-400"
                                    : isSelected
                                      ? "bg-indigo-50/30 ring-1 ring-inset ring-indigo-200"
                                      : "hover:bg-slate-50/70"
                            }`}
                        >
                            <div className="flex items-center justify-between px-1">
                                <span
                                    className={`text-[11px] font-semibold tabular-nums size-6 rounded-full flex items-center justify-center ${
                                        isToday
                                            ? "bg-indigo-600 text-white"
                                            : isCurrentMonth
                                              ? "text-slate-700"
                                              : "text-slate-400"
                                    }`}
                                >
                                    {date.getDate()}
                                </span>
                                {dayPosts.length > 0 && (
                                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                                        {dayPosts.length}
                                    </span>
                                )}
                            </div>

                            <div className="flex flex-col gap-1 overflow-hidden">
                                {dayPosts.slice(0, 3).map((post) => {
                                    const style = STATUS_STYLES[post.status] ?? STATUS_STYLES.draft;
                                    const timeStr = new Date(post.scheduledFor).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                    });
                                    const draggable = canDragPost(post);

                                    return (
                                        <button
                                            key={post._id}
                                            type="button"
                                            draggable={draggable}
                                            onDragStart={(e) => handleDragStart(e, post)}
                                            onDragEnd={handleDragEnd}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedDayKey(key);
                                                setSelectedPostId(post._id);
                                            }}
                                            title={`${timeStr} — ${post.content}`}
                                            className={`w-full text-left px-1.5 py-1 rounded-md border text-[10px] font-medium flex items-center gap-1 transition-all truncate ${
                                                style.pill
                                            } ${
                                                selectedPostId === post._id
                                                    ? "ring-2 ring-indigo-500 ring-offset-1"
                                                    : ""
                                            } ${draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
                                        >
                                            {draggable && (
                                                <GripVerticalIcon className="size-2.5 shrink-0 opacity-50" />
                                            )}
                                            <span className="shrink-0 font-semibold tabular-nums">
                                                {timeStr}
                                            </span>
                                            <span className="truncate">{post.content}</span>
                                        </button>
                                    );
                                })}
                                {dayPosts.length > 3 && (
                                    <span className="text-[10px] font-semibold text-indigo-600 px-1.5">
                                        +{dayPosts.length - 3} more
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Inline Day / Post Detail Drawer */}
            {selectedDayKey && (
                <div className="p-5 bg-slate-50/70 space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h4 className="text-sm font-semibold text-slate-800">
                                {formatSelectedDayHeading(selectedDayKey)}
                            </h4>
                            <p className="text-xs text-slate-400">
                                {selectedDayPosts.length}{" "}
                                {selectedDayPosts.length === 1 ? "post" : "posts"} on this date
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedDayKey(null);
                                setSelectedPostId(null);
                            }}
                            aria-label="Close day details"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white border border-transparent hover:border-slate-200 transition-colors"
                        >
                            <XIcon className="size-4" />
                        </button>
                    </div>

                    {selectedDayPosts.length === 0 ? (
                        <div className="py-8 text-center bg-white border border-dashed border-slate-200 rounded-xl">
                            <p className="text-xs text-slate-400">
                                No posts scheduled for this date. Drag a post here to reschedule it.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {selectedDayPosts.map((post) => {
                                const style = STATUS_STYLES[post.status] ?? STATUS_STYLES.draft;
                                const isFocused = selectedPostId === post._id;
                                const isEditable =
                                    post.status !== "published" && post.status !== "publishing";
                                const isRetrying = retryingId === post._id;
                                const isDeleting = deletingId === post._id;
                                const tailoredCount = post.platformContents
                                    ? Object.keys(post.platformContents).length
                                    : 0;

                                return (
                                    <div
                                        key={post._id}
                                        className={`p-4 bg-white rounded-xl border transition-all space-y-3 ${
                                            isFocused
                                                ? "border-indigo-300 shadow-xs ring-1 ring-indigo-100"
                                                : "border-slate-200"
                                        }`}
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <div className="flex items-center gap-1">
                                                    {post.platforms.map((plat) => (
                                                        <span
                                                            key={plat}
                                                            title={plat}
                                                            className="p-1.5 bg-slate-50 border border-slate-100 rounded-md text-slate-600"
                                                        >
                                                            {renderPlatformIcon(plat)}
                                                        </span>
                                                    ))}
                                                </div>
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${style.badge}`}
                                                >
                                                    {style.label}
                                                </span>
                                                {tailoredCount > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-600 border border-indigo-100">
                                                        {tailoredCount} tailored
                                                    </span>
                                                )}
                                                {post.mediaUrl && (
                                                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-50 border border-slate-200 text-slate-500">
                                                        {post.mediaType === "video" ? (
                                                            <FilmIcon className="size-3" />
                                                        ) : (
                                                            <ImageIcon className="size-3" />
                                                        )}
                                                        {post.mediaType === "video" ? "Video" : "Image"}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                                                <ClockIcon className="size-3.5" />
                                                <span>
                                                    {new Date(post.scheduledFor).toLocaleTimeString([], {
                                                        hour: "2-digit",
                                                        minute: "2-digit",
                                                    })}
                                                </span>
                                            </div>
                                        </div>

                                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                                            {post.content}
                                        </p>

                                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                                            {post.status === "failed" && (
                                                <button
                                                    type="button"
                                                    disabled={isRetrying}
                                                    onClick={() => onRetryPost(post._id)}
                                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                                >
                                                    <RotateCwIcon
                                                        className={`size-3.5 ${
                                                            isRetrying ? "animate-spin" : ""
                                                        }`}
                                                    />
                                                    <span>{isRetrying ? "Retrying..." : "Retry"}</span>
                                                </button>
                                            )}

                                            {isEditable && (
                                                <button
                                                    type="button"
                                                    onClick={() => onEditPost(post)}
                                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center gap-1.5 transition-colors"
                                                >
                                                    <Edit3Icon className="size-3.5" />
                                                    <span>Edit</span>
                                                </button>
                                            )}

                                            <button
                                                type="button"
                                                disabled={
                                                    post.status === "publishing" || isDeleting
                                                }
                                                onClick={() => onDeletePost(post._id)}
                                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                            >
                                                <Trash2Icon className="size-3.5" />
                                                <span>{isDeleting ? "Deleting..." : "Delete"}</span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default ContentCalendar;
