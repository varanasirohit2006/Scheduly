import React, { createContext, useState, useEffect, useContext } from "react";
import { api } from "../utils/api";

interface User {
    _id: string;
    username: string;
    email: string;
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

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const storedToken = localStorage.getItem("token");
        const storedUser = localStorage.getItem("user");

        if (storedToken && storedUser) {
            setToken(storedToken);
            try {
                setUser(JSON.parse(storedUser));
            } catch (e) {
                console.error("Error parsing stored user", e);
            }
        }
        setLoading(false);
    }, []);

    const login = async (email: string, password: string) => {
        try {
            const data = await api.post("/auth/login", { email, password });
            const loggedUser = {
                _id: data._id,
                username: data.username,
                email: data.email,
            };
            setToken(data.token);
            setUser(loggedUser);
            localStorage.setItem("token", data.token);
            localStorage.setItem("user", JSON.stringify(loggedUser));
        } catch (error) {
            throw error;
        }
    };

    const register = async (username: string, email: string, password: string) => {
        try {
            const data = await api.post("/auth/register", { username, email, password });
            const loggedUser = {
                _id: data._id || "", // Fallback if _id isn't returned
                username: data.name || username,
                email: data.email,
            };
            setToken(data.token);
            setUser(loggedUser);
            localStorage.setItem("token", data.token);
            localStorage.setItem("user", JSON.stringify(loggedUser));
        } catch (error) {
            throw error;
        }
    };

    const logout = () => {
        setToken(null);
        setUser(null);
        localStorage.removeItem("token");
        localStorage.removeItem("user");
    };

    return (
        <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
};
