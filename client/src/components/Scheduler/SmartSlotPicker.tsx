import { useState } from "react";
import {
    SparklesIcon,
    ClockIcon,
    AlertCircleIcon,
    Loader2Icon,
    CheckIcon,
} from "lucide-react";
import { api } from "../../utils/api";

export interface SmartSlotPickerProps {
    selectedPlatforms: string[];
    onSelectSlot: (dateStr: string, timeStr: string, reason: string) => void;
}

interface SmartSlot {
    scheduledFor: string;
    label: string;
    reason: string;
    score: number;
}

interface BestSlotsResponse {
    slots?: SmartSlot[];
}

export function SmartSlotPicker({
    selectedPlatforms,
    onSelectSlot,
}: SmartSlotPickerProps) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [slots, setSlots] = useState<SmartSlot[] | null>(null);
    const [activeSlotIso, setActiveSlotIso] = useState<string | null>(null);

    const handleFetchSlots = async () => {
        setLoading(true);
        setError(null);

        try {
            const query =
                selectedPlatforms.length > 0
                    ? `?platforms=${encodeURIComponent(selectedPlatforms.join(","))}`
                    : "";
            const data = await api.get<BestSlotsResponse>(`/posts/best-slots${query}`);
            setSlots(Array.isArray(data?.slots) ? data.slots : []);
        } catch (err: unknown) {
            const message =
                err instanceof Error ? err.message : "Could not load smart slot suggestions.";
            setError(message);
        } finally {
            setLoading(false);
        }
    };

    const handlePickSlot = (slot: SmartSlot) => {
        const dt = new Date(slot.scheduledFor);
        if (Number.isNaN(dt.getTime())) return;

        const year = dt.getFullYear();
        const month = String(dt.getMonth() + 1).padStart(2, "0");
        const day = String(dt.getDate()).padStart(2, "0");
        const hours = String(dt.getHours()).padStart(2, "0");
        const minutes = String(dt.getMinutes()).padStart(2, "0");

        const dateStr = `${year}-${month}-${day}`;
        const timeStr = `${hours}:${minutes}`;

        setActiveSlotIso(slot.scheduledFor);
        onSelectSlot(dateStr, timeStr, slot.reason);
    };

    return (
        <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <ClockIcon className="size-4 text-indigo-600" />
                    <div>
                        <p className="text-xs font-semibold text-slate-800">
                            Smart Best Slots
                        </p>
                        <p className="text-[10px] text-slate-400">
                            Conflict-free optimal windows for your selected platforms
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    disabled={loading}
                    onClick={handleFetchSlots}
                    className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-600 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                    {loading ? (
                        <>
                            <Loader2Icon className="size-3.5 animate-spin" />
                            <span>Finding...</span>
                        </>
                    ) : (
                        <>
                            <SparklesIcon className="size-3.5" />
                            <span>Find Best Slots</span>
                        </>
                    )}
                </button>
            </div>

            {error && (
                <div className="p-2.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-lg flex items-start gap-2 text-xs">
                    <AlertCircleIcon className="size-3.5 shrink-0 mt-0.5" />
                    <span>{error}</span>
                </div>
            )}

            {slots !== null && slots.length === 0 && (
                <p className="text-xs text-slate-400 py-1">
                    No open slots found in the next 7 days. Pick a custom date and time below.
                </p>
            )}

            {slots !== null && slots.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {slots.map((slot) => {
                        const isSelected = activeSlotIso === slot.scheduledFor;
                        return (
                            <button
                                key={slot.scheduledFor}
                                type="button"
                                onClick={() => handlePickSlot(slot)}
                                className={`text-left p-2.5 rounded-xl border transition-all space-y-1 ${
                                    isSelected
                                        ? "bg-indigo-50 border-indigo-300 ring-1 ring-indigo-200"
                                        : "bg-white border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30"
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                                        {isSelected && (
                                            <CheckIcon className="size-3 text-indigo-600 shrink-0" />
                                        )}
                                        {slot.label}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums shrink-0">
                                        {Math.round(slot.score)}%
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-500 leading-snug">
                                    {slot.reason}
                                </p>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default SmartSlotPicker;
