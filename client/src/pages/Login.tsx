import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { MailIcon, LockIcon, ArrowRightIcon, User2Icon, AlertCircleIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
    const [loginState, setLoginState] = useState(true);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const navigate = useNavigate();
    const { user, loading: authLoading, login, register } = useAuth();

    if (!authLoading && user) {
        return <Navigate to="/dashboard" replace />;
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            if (loginState) {
                await login(email, password);
            } else {
                if (!name.trim()) {
                    throw new Error("Name is required for registration");
                }
                if (password.length < 6) {
                    throw new Error("Password must be at least 6 characters");
                }
                await register(name, email, password);
            }
            navigate("/dashboard");
        } catch (err: unknown) {
            console.error("Auth error:", err);
            const message = err instanceof Error ? err.message : "Authentication failed. Please check your credentials.";
            setError(message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
            <div className="relative w-full max-w-md">
                <div className="bg-white rounded-2xl shadow-sm p-8">
                    <div className="flex flex-col items-center mb-8">
                        <Link to="/" className="flex items-center gap-2">
                            <img src="/logo.svg" alt="Logo" className="size-6.5" />
                            <h1 className="text-2xl font-serif text-slate-800">Scheduly</h1>
                        </Link>
                        <p className="text-slate-500 text-sm mt-1">
                            {loginState ? "Sign in to your Dashboard" : "Create your free account"}
                        </p>
                    </div>

                    {error && (
                        <div className="mb-5 p-3.5 bg-red-50 border border-red-100 text-red-600 rounded-xl flex items-start gap-2 text-sm animate-in fade-in duration-200">
                            <AlertCircleIcon className="size-4 shrink-0 mt-0.5" />
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5 text-sm">
                        {!loginState && (
                            <div>
                                <label className="block mb-1.5 font-medium text-slate-700">Name</label>
                                <div className="relative">
                                    <User2Icon className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        required
                                        placeholder="Enter your name"
                                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 outline-indigo-500 border border-slate-200 rounded-full"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                    />
                                </div>
                            </div>
                        )}
                        <div>
                            <label className="block mb-1.5 font-medium text-slate-700">Email</label>
                            <div className="relative">
                                <MailIcon className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="email"
                                    required
                                    placeholder="you@company.com"
                                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 outline-indigo-500 border border-slate-200 rounded-full"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block mb-1.5 font-medium text-slate-700">Password</label>
                            <div className="relative">
                                <LockIcon className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="password"
                                    required
                                    minLength={6}
                                    placeholder="********"
                                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 outline-indigo-500 border border-slate-200 rounded-full"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-2.5 px-4 bg-linear-to-r from-indigo-600 to-indigo-500 hover:from-indigo-700 hover:to-indigo-600 text-white rounded-full text-sm font-semibold transition-all disabled:opacity-60 flex items-center justify-center gap-2 shadow-md hover:shadow-lg shadow-indigo-100 hover:shadow-indigo-200 cursor-pointer"
                        >
                            {loading ? (
                                "Processing..."
                            ) : (
                                <>
                                    {loginState ? "Sign In" : "Sign Up"} <ArrowRightIcon className="size-4" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="mt-6 text-center text-sm text-slate-500">
                        {loginState ? (
                            <>
                                Don't have an account?{" "}
                                <button
                                    onClick={() => {
                                        setLoginState(false);
                                        setError(null);
                                    }}
                                    className="text-indigo-600 hover:text-indigo-700 font-medium bg-transparent border-none p-0 cursor-pointer"
                                >
                                    Create one free
                                </button>
                            </>
                        ) : (
                            <>
                                Already have an account?{" "}
                                <button
                                    onClick={() => {
                                        setLoginState(true);
                                        setError(null);
                                    }}
                                    className="text-indigo-600 hover:text-indigo-700 font-medium bg-transparent border-none p-0 cursor-pointer"
                                >
                                    Sign In
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
