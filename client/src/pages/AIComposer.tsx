import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
    AlertCircleIcon, 
    SparklesIcon, 
    ImageIcon, 
    SendIcon, 
    HistoryIcon,
    ArrowRightIcon
} from "lucide-react";
import { api } from "../utils/api";

interface Generation {
    _id: string;
    prompt: string;
    content: string;
    mediaUrl?: string;
    mediaType?: string;
    tone: string;
    createdAt: string;
}

export default function AIComposer() {
    const navigate = useNavigate();

    // Form States
    const [prompt, setPrompt] = useState("");
    const [tone, setTone] = useState("professional");
    const [generateImage, setGenerateImage] = useState(true);
    
    // Generation Results
    const [result, setResult] = useState<Generation | null>(null);

    // List of past generations
    const [generations, setGenerations] = useState<Generation[]>([]);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const tonesList = [
        { id: "professional", name: "Professional" },
        { id: "creative", name: "Creative" },
        { id: "funny", name: "Funny" },
        { id: "minimalist", name: "Minimalist" },
        { id: "excited", name: "Excited" },
    ];

    async function fetchGenerations() {
        try {
            const data = await api.get<{ generations?: Generation[] } | Generation[]>("/posts/generations");
            const fetched = Array.isArray(data)
                ? data
                : data?.generations || [];
            setGenerations(fetched);
        } catch (err: unknown) {
            console.error("Error fetching generations:", err);
            const message = err instanceof Error ? err.message : "Failed to load generation history.";
            setError(message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        let active = true;
        api.get<{ generations?: Generation[] } | Generation[]>("/posts/generations")
            .then((data) => {
                if (!active) return;
                const fetched = Array.isArray(data) ? data : data?.generations || [];
                setGenerations(fetched);
            })
            .catch((err: unknown) => {
                if (!active) return;
                console.error("Error fetching generations:", err);
                const message = err instanceof Error ? err.message : "Failed to load generation history.";
                setError(message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, []);

    const handleGenerate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!prompt.trim()) return;

        setGenerating(true);
        setError(null);
        setResult(null);

        try {
            const response = await api.post<{ generation: Generation }>("/posts/generate", {
                prompt,
                tone,
                generateImage,
            });
            const gen = response.generation;
            setResult(gen);
            setPrompt(""); // Clear input on success
            
            // Reload history
            fetchGenerations();
        } catch (err: unknown) {
            console.error("Error generating post:", err);
            const message = err instanceof Error ? err.message : "Failed to generate AI content. Make sure Gemini API key is configured.";
            setError(message);
        } finally {
            setGenerating(false);
        }
    };

    // Prefill scheduler with generated text and media
    const handleSchedule = (gen: Generation) => {
        navigate("/schedule", {
            state: {
                content: gen.content,
                mediaUrl: gen.mediaUrl,
                mediaType: gen.mediaType,
            }
        });
    };

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                    <div className="size-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-slate-500 text-sm">Loading composer history...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto space-y-12 pb-20 animate-in fade-in duration-500">
            
            {/* Center Composer Input Block */}
            <div className="text-center space-y-6">
                <h2 className="text-2xl lg:text-3xl font-serif text-slate-800 font-semibold">
                    What should we create today?
                </h2>

                <form onSubmit={handleGenerate} className="max-w-2xl mx-auto space-y-5">
                    {/* Prompt input container */}
                    <div className="bg-white border border-slate-100 rounded-2xl shadow-xs p-4 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-50/50 transition-all duration-200 text-left">
                        <textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder="Share your idea... (e.g. A post about the launch of our new eco-friendly coffee beans)"
                            className="w-full h-24 bg-transparent resize-none border-none outline-none text-slate-700 placeholder-slate-400 text-sm leading-relaxed"
                            required
                        />
                        
                        <div className="flex items-center justify-between pt-3 border-t border-slate-50">
                            {/* Toggle Switch */}
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-500 font-medium">AI Image</span>
                                <button
                                    type="button"
                                    onClick={() => setGenerateImage(!generateImage)}
                                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                                        generateImage ? "bg-indigo-600" : "bg-slate-200"
                                    }`}
                                >
                                    <span
                                        className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                            generateImage ? "translate-x-4" : "translate-x-0"
                                        }`}
                                    />
                                </button>
                            </div>

                            {/* Submit */}
                            <button
                                type="submit"
                                disabled={generating || !prompt.trim()}
                                className="flex items-center gap-2 px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-50"
                            >
                                <SparklesIcon className="size-3.5" />
                                <span>{generating ? "Generating..." : "Generate"}</span>
                            </button>
                        </div>
                    </div>

                    {/* Tones selector list */}
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                        {tonesList.map((t) => {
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
                </form>
            </div>

            {/* Error Message */}
            {error && (
                <div className="p-4 bg-amber-50 border border-amber-100 text-amber-700 rounded-2xl flex items-start gap-2.5 text-sm max-w-2xl mx-auto">
                    <AlertCircleIcon className="size-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                </div>
            )}

            {/* AI Generated Result Preview */}
            {result && (
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-5 animate-in slide-in-from-bottom-4 duration-300 max-w-2xl mx-auto">
                    <div className="flex items-center justify-between border-b border-slate-50 pb-3">
                        <span className="text-xs font-bold text-indigo-600 uppercase tracking-widest flex items-center gap-1.5">
                            <SparklesIcon className="size-3.5" />
                            Generated Result ({result.tone})
                        </span>
                        
                        <button
                            onClick={() => handleSchedule(result)}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                        >
                            <span>Schedule Post</span>
                            <ArrowRightIcon className="size-3" />
                        </button>
                    </div>

                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line font-serif">
                        {result.content}
                    </p>

                    {result.mediaUrl && (
                        <div className="border border-slate-100 rounded-xl overflow-hidden bg-slate-50 flex justify-center max-h-72">
                            <img
                                src={result.mediaUrl}
                                alt="AI Generated"
                                className="object-contain max-h-72"
                                onError={(e) => {
                                    (e.target as HTMLImageElement).style.display = "none";
                                }}
                            />
                        </div>
                    )}
                </div>
            )}

            {/* Recent Generations section */}
            <div className="space-y-6 pt-12 border-t border-slate-100">
                <div className="flex items-center gap-2">
                    <HistoryIcon className="size-4.5 text-slate-400" />
                    <h3 className="text-base font-semibold text-slate-800">Recent Generations</h3>
                    <span className="bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full text-[10px] font-bold">
                        {generations.length} total
                    </span>
                </div>

                {generations.length === 0 ? (
                    <div className="text-center py-10 bg-white border border-dashed border-slate-200 rounded-2xl">
                        <p className="text-sm text-slate-500">No content generated yet</p>
                        <p className="text-xs text-slate-400 mt-1">Try generating some content using the prompt input above.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                        {generations.map((gen) => (
                            <div 
                                key={gen._id} 
                                className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs hover:shadow-md hover:border-slate-200/60 transition-all duration-200 flex flex-col justify-between space-y-4"
                            >
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[9px] text-slate-400 font-medium">
                                            {new Date(gen.createdAt).toLocaleDateString()}
                                        </span>
                                        <span className="bg-indigo-50 text-indigo-600 px-2.5 py-0.5 rounded-full text-[9px] font-semibold capitalize">
                                            {gen.tone}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-600 leading-relaxed font-serif line-clamp-4 whitespace-pre-line">
                                        {gen.content}
                                    </p>
                                </div>

                                <div className="flex items-center justify-between pt-3.5 border-t border-slate-50 shrink-0">
                                    <div className="flex items-center gap-1.5">
                                        {gen.mediaUrl && (
                                            <span className="p-1 bg-slate-50 rounded-lg text-slate-400" title="Has AI Image">
                                                <ImageIcon className="size-3.5" />
                                            </span>
                                        )}
                                    </div>
                                    
                                    <button
                                        onClick={() => handleSchedule(gen)}
                                        className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                        <span>Use Post</span>
                                        <SendIcon className="size-2.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

        </div>
    );
}
