import { useEffect, useState } from "react";
import { 
    AlertCircleIcon, 
    CheckCircle2Icon, 
    RefreshCwIcon, 
    Trash2Icon, 
    PlusIcon
} from "lucide-react";
import { api } from "../utils/api";
import { LinkedInIcon, InstagramIcon, FacebookIcon, TwitterIcon } from "../components/BrandIcons";

interface Account {
    _id: string;
    platform: "linkedin" | "instagram" | "facebook" | "twitter" | string;
    handle: string;
    avatarUrl?: string;
    status: string;
}

export default function Accounts() {
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [connectingPlatform, setConnectingPlatform] = useState<string | null>(null);
    const [showPlatformDropdown, setShowPlatformDropdown] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    const platformsList = [
        { id: "linkedin", name: "LinkedIn", icon: LinkedInIcon, color: "text-[#0a66c2]" },
        { id: "instagram", name: "Instagram", icon: InstagramIcon, color: "text-[#e1306c]" },
        { id: "facebook", name: "Facebook", icon: FacebookIcon, color: "text-[#1877f2]" },
        { id: "twitter", name: "Twitter / X", icon: TwitterIcon, color: "text-[#1da1f2]" },
    ];

    async function fetchAccounts() {
        try {
            const data = await api.get("/accounts");
            const fetched = Array.isArray(data) 
                ? data 
                : data?.Accounts || data?.accounts || [];
            setAccounts(fetched);
        } catch (err: any) {
            console.error("Error fetching accounts:", err);
            setError("Could not load connected social accounts.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const errorParam = params.get("error");
        const connectedParam = params.get("connected");
        const accountIdParam = params.get("accountId");
        const usernameParam = params.get("username");
        const pendingDataToken = params.get("pendingDataToken");

        if (errorParam) {
            setError(`Zernio connection error: ${errorParam}. ${params.get("message") || ""}`);
        } else if (connectedParam) {
            setSuccessMsg(`Successfully linked ${connectedParam} account: @${usernameParam || accountIdParam}`);
        } else if (pendingDataToken) {
            setSuccessMsg("OAuth login successful. Checking for pending account selection...");
        }

        async function syncAndFetch() {
            try {
                // Auto-sync accounts from Zernio on load
                await api.get("/oauth/sync");
            } catch (err) {
                console.error("Auto-sync on mount failed:", err);
            }
            await fetchAccounts();
        }
        syncAndFetch();
    }, []);

    const handleSync = async () => {
        setSyncing(true);
        setError(null);
        setSuccessMsg(null);
        try {
            await api.get("/oauth/sync");
            setSuccessMsg("Synced successfully! Connected accounts updated.");
            fetchAccounts();
        } catch (err: any) {
            console.error("Error syncing accounts:", err);
            setError(err?.message || "Failed to sync accounts from social provider.");
        } finally {
            setSyncing(false);
        }
    };

    const handleConnect = async (platformId: string) => {
        setConnectingPlatform(platformId);
        setError(null);
        setSuccessMsg(null);
        try {
            // Generates connection OAuth url for Zernio and redirects user
            const data = await api.get(`/oauth/${platformId}/url`);
            if (data?.url) {
                window.location.href = data.url;
            } else {
                throw new Error("No authorization URL returned from server.");
            }
        } catch (err: any) {
            console.error("Error connecting account:", err);
            setError(err?.message || `Failed to generate auth link for ${platformId}.`);
            setConnectingPlatform(null);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Are you sure you want to disconnect this account?")) return;
        setError(null);
        setSuccessMsg(null);
        try {
            await api.delete(`/accounts/${id}`);
            setSuccessMsg("Account disconnected successfully.");
            setAccounts(prev => prev.filter(acc => acc._id !== id));
        } catch (err: any) {
            console.error("Error deleting account:", err);
            setError(err?.message || "Failed to disconnect account.");
        }
    };

    const getPlatformIcon = (platformName: string) => {
        const p = platformsList.find(x => x.id === platformName.toLowerCase());
        if (p) {
            const IconComp = p.icon;
            return <IconComp className={`size-5 ${p.color}`} />;
        }
        return <AlertCircleIcon className="size-5 text-slate-400" />;
    };

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                    <div className="size-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-slate-500 text-sm">Loading connected accounts...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* Action Bar Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-xs">
                <div>
                    <h3 className="text-lg font-semibold text-slate-800">Connected Accounts</h3>
                    <p className="text-slate-400 text-xs mt-1">
                        {accounts.length} of 4 platforms connected
                    </p>
                </div>
                
                <div className="flex items-center gap-2.5 relative">
                    <button
                        onClick={handleSync}
                        disabled={syncing}
                        className="flex items-center gap-2 px-4 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200/60 disabled:opacity-60 transition-all cursor-pointer"
                    >
                        <RefreshCwIcon className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
                        <span>{syncing ? "Syncing..." : "Sync Accounts"}</span>
                    </button>

                    <div className="relative">
                        <button
                            onClick={() => setShowPlatformDropdown(!showPlatformDropdown)}
                            disabled={connectingPlatform !== null}
                            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-indigo-100 transition-all cursor-pointer"
                        >
                            <PlusIcon className="size-3.5" />
                            <span>{connectingPlatform ? "Connecting..." : "Connect Account"}</span>
                        </button>

                        {/* Dropdown Menu */}
                        {showPlatformDropdown && (
                            <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-100 rounded-2xl shadow-xl z-20 p-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 py-1.5 border-b border-slate-50">Select Platform</p>
                                {platformsList.map((p) => {
                                    const IconComponent = p.icon;
                                    return (
                                        <button
                                            key={p.id}
                                            onClick={() => {
                                                setShowPlatformDropdown(false);
                                                handleConnect(p.id);
                                            }}
                                            className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50 rounded-xl text-left text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                                        >
                                            <IconComponent className={`size-4 ${p.color}`} />
                                            <span>{p.name}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* URL Parameter Diagnostics Box */}
            {window.location.search && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-1.5 font-mono text-slate-600">
                    <p className="font-bold text-slate-800">OAuth Callback Diagnostics:</p>
                    <p>Query String: {window.location.search}</p>
                </div>
            )}

            {/* Error and Success Alerts */}
            {error && (
                <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl flex items-start gap-2.5 text-sm">
                    <AlertCircleIcon className="size-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                </div>
            )}

            {successMsg && (
                <div className="p-4 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl flex items-start gap-2.5 text-sm">
                    <CheckCircle2Icon className="size-4 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                </div>
            )}

            {/* Accounts Grid */}
            {accounts.length === 0 ? (
                <div className="text-center py-16 bg-white border border-dashed border-slate-200 rounded-2xl p-6 shadow-xs">
                    <PlusIcon className="size-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-600 font-semibold text-sm">No accounts connected yet</p>
                    <p className="text-slate-400 text-xs mt-1 mb-6 max-w-sm mx-auto">
                        Link your social platforms to begin creating and scheduling auto-posts with our AI composer.
                    </p>
                    <button
                        onClick={() => setShowPlatformDropdown(true)}
                        className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full text-xs font-semibold shadow-md shadow-indigo-100 transition-all cursor-pointer"
                    >
                        Connect Your First Account
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {accounts.map((acc) => (
                        <div 
                            key={acc._id}
                            className="bg-white rounded-2xl border border-slate-100 p-5 flex items-center justify-between shadow-xs hover:shadow-md hover:border-slate-200/60 transition-all duration-200"
                        >
                            <div className="flex items-center gap-4 min-w-0">
                                <div className="size-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                                    {acc.avatarUrl ? (
                                        <img 
                                            src={acc.avatarUrl} 
                                            alt={acc.handle} 
                                            className="size-full rounded-xl object-cover"
                                            onError={(e) => {
                                                // Fallback to platform icon if image fails
                                                (e.target as HTMLElement).style.display = "none";
                                            }}
                                        />
                                    ) : null}
                                    {getPlatformIcon(acc.platform)}
                                </div>
                                <div className="min-w-0">
                                    <h4 className="text-sm font-semibold text-slate-800 truncate">
                                        @{acc.handle}
                                    </h4>
                                    <p className="text-xs text-slate-400 capitalize mt-0.5">
                                        {acc.platform}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-600 px-2.5 py-1 rounded-full text-[10px] font-semibold border border-emerald-100/50">
                                    <CheckCircle2Icon className="size-3" />
                                    <span>Connected</span>
                                </div>
                                
                                <button
                                    onClick={() => handleDelete(acc._id)}
                                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer border border-transparent hover:border-rose-100"
                                    title="Disconnect Account"
                                >
                                    <Trash2Icon className="size-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
