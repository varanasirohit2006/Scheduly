import React, { createContext, useState, useEffect, useContext } from "react";
import { api } from "../utils/api";

interface User {
    _id: string;
    username: string;
    email: string;
}

interface AuthResponse {
    _id: string;
    username?: string;
    name?: string;
    email: string;
    token: string;
}

interface AuthContextType {
    user: User | null;
    token: string | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    register: (username: string, email: string, password: string) => Promise<void>;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isJwtExpired(token: string): boolean {
    try {
        const parts = token.split(".");
        if (parts.length !== 3) return true;
        const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
        if (!payload.exp) return false;
        return Date.now() >= payload.exp * 1000;
    } catch {
        return true;
    }
}

function loadStoredAuth(): { token: string | null; user: User | null } {
    const storedToken = localStorage.getItem("token");
    const storedUser = localStorage.getItem("user");

    if (storedToken && storedUser && !isJwtExpired(storedToken)) {
        try {
            const parsed = JSON.parse(storedUser) as User;
            if (parsed && parsed._id) {
                return { token: storedToken, user: parsed };
            }
        } catch (e) {
            console.error("Error parsing stored user", e);
        }
    }

    localStorage.removeItem("token");
    localStorage.removeItem("user");
    return { token: null, user: null };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [initialAuth] = useState(loadStoredAuth);
    const [user, setUser] = useState<User | null>(initialAuth.user);
    const [token, setToken] = useState<string | null>(initialAuth.token);

    const logout = () => {
        setToken(null);
        setUser(null);
        localStorage.removeItem("token");
        localStorage.removeItem("user");
    };

    useEffect(() => {
        const handleUnauthorized = () => {
            setToken(null);
            setUser(null);
        };
        window.addEventListener("auth:unauthorized", handleUnauthorized);
        return () => window.removeEventListener("auth:unauthorized", handleUnauthorized);
    }, []);

    const login = async (email: string, password: string) => {
        const data = await api.post<AuthResponse>("/auth/login", { email, password });
        const loggedUser: User = {
            _id: data._id,
            username: data.username || "",
            email: data.email,
        };
        setToken(data.token);
        setUser(loggedUser);
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(loggedUser));
    };

    const register = async (username: string, email: string, password: string) => {
        const data = await api.post<AuthResponse>("/auth/register", { username, email, password });
        const loggedUser: User = {
            _id: data._id || "",
            username: data.username || data.name || username,
            email: data.email,
        };
        setToken(data.token);
        setUser(loggedUser);
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(loggedUser));
    };

    return (
        <AuthContext.Provider value={{ user, token, loading: false, login, register, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
};
