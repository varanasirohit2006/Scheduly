import { useState } from "react";
import {
    SparklesIcon,
    AlertCircleIcon,
    CheckCircle2Icon,
    Wand2Icon,
    LightbulbIcon,
    Loader2Icon,
} from "lucide-react";
import { api } from "../../utils/api";

export interface PostCoachPanelProps {
    content: string;
    selectedPlatforms: string[];
    onApplyRewrite: (newContent: string) => void;
}

interface CoachBreakdown {
    hook: number;
    clarity: number;
    cta: number;
    hashtags: number;
}

interface CoachQuickFix {
    label: string;
    rewrittenContent: string;
}

interface CoachResponse {
    overallScore: number;
    breakdown: CoachBreakdown;
    tips: string[];
    quickFixes: CoachQuickFix[];
}

const METRIC_LABELS: Array<{ key: keyof CoachBreakdown; label: string }> = [
    { key: "hook", label: "Hook" },
    { key: "clarity", label: "Clarity" },
    { key: "cta", label: "Call to Action" },
    { key: "hashtags", label: "Hashtags" },
];

function clampScore(value: number | undefined): number {
    if (typeof value !== "number" || Number.isNaN(value)) return 0;
    return Math.max(0, Math.min(100, Math.round(value)));
}

function getScorePalette(score: number) {
    if (score >= 75) {
        return {
            stroke: "stroke-emerald-500",
            bar: "bg-emerald-500",
            text: "text-emerald-600",
            badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
            label: "Strong",
        };
    }
    if (score >= 50) {
        return {
            stroke: "stroke-indigo-500",
            bar: "bg-indigo-500",
            text: "text-indigo-600",
            badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
            label: "Good",
        };
    }
    return {
        stroke: "stroke-rose-500",
        bar: "bg-rose-500",
        text: "text-rose-600",
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        label: "Needs Polish",
    };
}

export function PostCoachPanel({
    content,
    selectedPlatforms,
    onApplyRewrite,
}: PostCoachPanelProps) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [analysis, setAnalysis] = useState<CoachResponse | null>(null);
    const [appliedFixIdx, setAppliedFixIdx] = useState<number | null>(null);

    const handleAnalyze = async () => {
        if (!content.trim()) {
            setError("Write some draft content before analyzing.");
            return;
        }

        setLoading(true);
        setError(null);
        setAppliedFixIdx(null);

        try {
            const data = await api.post<CoachResponse>("/posts/coach", {
                content,
                platforms: selectedPlatforms,
            });
            setAnalysis(data);
        } catch (err: unknown) {
            const message =
                err instanceof Error ? err.message : "Failed to analyze draft.";
            setError(message);
        } finally {
            setLoading(false);
        }
    };

    const overall = clampScore(analysis?.overallScore);
    const palette = getScorePalette(overall);
    const radius = 30;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (overall / 100) * circumference;

    return (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <div className="size-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        <SparklesIcon className="size-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-slate-800">
                            AI Engagement Coach
                        </h4>
                        <p className="text-[11px] text-slate-400">
                            Score your hook, clarity, CTA, and hashtags
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    disabled={loading || !content.trim()}
                    onClick={handleAnalyze}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50 shadow-xs"
                >
                    {loading ? (
                        <>
                            <Loader2Icon className="size-3.5 animate-spin" />
                            <span>Analyzing...</span>
                        </>
                    ) : (
                        <>
                            <Wand2Icon className="size-3.5" />
                            <span>Analyze Draft</span>
                        </>
                    )}
                </button>
            </div>

            {error && (
                <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl flex items-start gap-2 text-xs">
                    <AlertCircleIcon className="size-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                </div>
            )}

            {analysis && (
                <div className="space-y-4 pt-1">
                    {/* Score Ring + Breakdown Bars */}
                    <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-100 flex flex-col sm:flex-row items-center gap-5">
                        <div className="flex flex-col items-center gap-1.5 shrink-0">
                            <div className="relative size-20 flex items-center justify-center">
                                <svg
                                    className="size-20 -rotate-90"
                                    viewBox="0 0 76 76"
                                >
                                    <circle
                                        cx="38"
                                        cy="38"
                                        r={radius}
                                        fill="none"
                                        strokeWidth="6"
                                        className="stroke-slate-200"
                                    />
                                    <circle
                                        cx="38"
                                        cy="38"
                                        r={radius}
                                        fill="none"
                                        strokeWidth="6"
                                        strokeLinecap="round"
                                        strokeDasharray={circumference}
                                        strokeDashoffset={dashOffset}
                                        className={`${palette.stroke} transition-all duration-500`}
                                    />
                                </svg>
                                <span
                                    className={`absolute text-lg font-bold tabular-nums ${palette.text}`}
                                >
                                    {overall}
                                </span>
                            </div>
                            <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${palette.badge}`}
                            >
                                {palette.label}
                            </span>
                        </div>

                        <div className="flex-1 w-full space-y-2.5">
                            {METRIC_LABELS.map(({ key, label }) => {
                                const val = clampScore(analysis.breakdown?.[key]);
                                const barPalette = getScorePalette(val);
                                return (
                                    <div key={key} className="space-y-1">
                                        <div className="flex items-center justify-between text-[11px]">
                                            <span className="font-medium text-slate-600">
                                                {label}
                                            </span>
                                            <span className="font-semibold text-slate-700 tabular-nums">
                                                {val}/100
                                            </span>
                                        </div>
                                        <div className="h-1.5 w-full bg-slate-200/80 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all duration-500 ${barPalette.bar}`}
                                                style={{ width: `${val}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Actionable Tips */}
                    {Array.isArray(analysis.tips) && analysis.tips.length > 0 && (
                        <div className="space-y-2">
                            <h5 className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                Actionable Tips
                            </h5>
                            <ul className="space-y-1.5">
                                {analysis.tips.map((tip, idx) => (
                                    <li
                                        key={idx}
                                        className="flex items-start gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-2.5"
                                    >
                                        <LightbulbIcon className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                                        <span className="leading-relaxed">{tip}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* 1-Click Quick Fixes */}
                    {Array.isArray(analysis.quickFixes) && analysis.quickFixes.length > 0 && (
                        <div className="space-y-2">
                            <h5 className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                1-Click Quick Fixes
                            </h5>
                            <div className="flex flex-wrap gap-2">
                                {analysis.quickFixes.map((fix, idx) => {
                                    const isApplied = appliedFixIdx === idx;
                                    return (
                                        <button
                                            key={idx}
                                            type="button"
                                            title={fix.rewrittenContent}
                                            onClick={() => {
                                                onApplyRewrite(fix.rewrittenContent);
                                                setAppliedFixIdx(idx);
                                            }}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all ${
                                                isApplied
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                    : "bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 border-indigo-200"
                                            }`}
                                        >
                                            {isApplied ? (
                                                <CheckCircle2Icon className="size-3.5" />
                                            ) : (
                                                <Wand2Icon className="size-3.5" />
                                            )}
                                            <span>{fix.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default PostCoachPanel;
