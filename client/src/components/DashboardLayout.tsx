import React from "react";
import { Link, Navigate, useLocation, Outlet, useNavigate } from "react-router-dom";
import { 
    LayoutDashboardIcon, 
    UserIcon, 
    CalendarIcon, 
    SparklesIcon, 
    LayersIcon,
    LogOutIcon, 
    MenuIcon, 
    XIcon 
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function DashboardLayout() {
    const { user, loading, logout } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [mobileOpen, setMobileOpen] = React.useState(false);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="flex flex-col items-center gap-3">
                    <div className="size-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-slate-500 font-medium text-sm animate-pulse">Loading workspace...</p>
                </div>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    const navigation = [
        { name: "Dashboard", path: "/dashboard", icon: LayoutDashboardIcon },
        { name: "Accounts", path: "/accounts", icon: UserIcon },
        { name: "Scheduler", path: "/schedule", icon: CalendarIcon },
        { name: "AI Composer", path: "/ai-composer", icon: SparklesIcon },
        { name: "Campaigns", path: "/campaigns", icon: LayersIcon },
    ];

    // Determine header title/subtitle based on path
    const getHeaderDetails = () => {
        switch (location.pathname) {
            case "/dashboard":
                return { title: "Dashboard", subtitle: "Manage and automate your social presence" };
            case "/accounts":
                return { title: "Social Accounts", subtitle: "Manage and automate your social presence" };
            case "/schedule":
                return { title: "Post Scheduler", subtitle: "Manage and automate your social presence" };
            case "/ai-composer":
                return { title: "AI Composer", subtitle: "Manage and automate your social presence" };
            case "/campaigns":
                return { title: "Campaign Planner", subtitle: "Turn one topic into a multi-day content plan" };
            default:
                return { title: "Workspace", subtitle: "Manage and automate your social presence" };
        }
    };

    const header = getHeaderDetails();

    const handleSignOut = () => {
        logout();
        navigate("/login");
    };

    const sidebarContent = (
        <div className="flex flex-col h-full bg-white border-r border-slate-100">
            {/* Logo area */}
            <div className="p-6 flex items-center gap-2.5">
                <div className="size-8 rounded-xl bg-linear-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-md shadow-indigo-100">
                    <SparklesIcon className="size-4.5 text-white" />
                </div>
                <span className="font-serif font-semibold text-xl text-slate-800 tracking-wide">Scheduler</span>
            </div>

            {/* Menu Label */}
            <div className="px-6 py-2">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Menu</p>
            </div>

            {/* Links */}
            <nav className="flex-1 px-4 py-2 space-y-1">
                {navigation.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                        <Link
                            key={item.name}
                            to={item.path}
                            onClick={() => setMobileOpen(false)}
                            className={`flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-all group ${
                                isActive
                                    ? "bg-indigo-50/70 text-indigo-600"
                                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                        >
                            <div className="flex items-center gap-3.5">
                                <item.icon className={`size-4.5 transition-colors ${
                                    isActive ? "text-indigo-600" : "text-slate-400 group-hover:text-slate-600"
                                }`} />
                                <span>{item.name}</span>
                            </div>
                            {isActive && (
                                <div className="h-4 w-1 bg-indigo-600 rounded-full" />
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* Profile & Logout Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50/50">
                <div className="flex items-center gap-3 px-2 py-2">
                    <div className="size-9 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow-inner shrink-0">
                        {user.username ? user.username.charAt(0).toUpperCase() : user.email.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800 truncate">
                            {user.username || "User Account"}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                            {user.email}
                        </p>
                    </div>
                </div>

                <button
                    onClick={handleSignOut}
                    className="mt-3 w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                >
                    <LogOutIcon className="size-4" />
                    <span>Sign Out</span>
                </button>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen flex bg-slate-50/50 font-sans">
            {/* Desktop Sidebar */}
            <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
                {sidebarContent}
            </aside>

            {/* Mobile Header Bar */}
            <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-100 px-4 flex items-center justify-between z-30">
                <div className="flex items-center gap-2">
                    <div className="size-7.5 rounded-lg bg-linear-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
                        <SparklesIcon className="size-4 text-white" />
                    </div>
                    <span className="font-serif font-semibold text-lg text-slate-800">Scheduler</span>
                </div>
                <button
                    onClick={() => setMobileOpen(!mobileOpen)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                    {mobileOpen ? <XIcon className="size-6" /> : <MenuIcon className="size-6" />}
                </button>
            </div>

            {/* Mobile Sidebar Overlay */}
            {mobileOpen && (
                <div className="lg:hidden fixed inset-0 z-40 flex">
                    <div 
                        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" 
                        onClick={() => setMobileOpen(false)}
                    />
                    <aside className="relative w-64 max-w-xs h-full flex flex-col z-50 animate-in slide-in-from-left duration-200">
                        {sidebarContent}
                    </aside>
                </div>
            )}

            {/* Content Container */}
            <main className="flex-1 flex flex-col min-w-0 pt-16 lg:pt-0">
                {/* Page Title Header */}
                <header className="bg-white border-b border-slate-100 py-6 px-6 lg:px-8">
                    <h1 className="text-xl lg:text-2xl font-semibold text-slate-800">{header.title}</h1>
                    <p className="text-slate-400 text-xs mt-1">{header.subtitle}</p>
                </header>

                {/* Sub-page Render View */}
                <div className="flex-1 p-6 lg:p-8 overflow-y-auto">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}
