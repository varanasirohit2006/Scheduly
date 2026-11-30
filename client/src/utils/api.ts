const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export async function apiRequest<T = Record<string, unknown>>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    const token = localStorage.getItem("token");
    const headers = new Headers(options.headers || {});

    // Only set Content-Type if it is not FormData (which sets its own boundary)
    if (!(options.body instanceof FormData)) {
        if (!headers.has("Content-Type")) {
            headers.set("Content-Type", "application/json");
        }
    }

    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    const config: RequestInit = {
        ...options,
        headers,
    };

    const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

    if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.dispatchEvent(new Event("auth:unauthorized"));
        if (window.location.pathname !== "/login" && window.location.pathname !== "/") {
            window.location.assign("/login");
        }
        throw new Error("Unauthorized");
    }

    const contentType = response.headers.get("content-type") || "";
    const text = await response.text();
    let data: Record<string, unknown> | null = null;

    if (text && contentType.includes("application/json")) {
        try {
            data = JSON.parse(text) as Record<string, unknown>;
        } catch {
            data = null;
        }
    }

    if (!response.ok) {
        const message = typeof data?.message === "string"
            ? data.message
            : text || response.statusText || "Something went wrong";
        throw new Error(message);
    }

    return (data ?? (text ? { message: text } : {})) as T;
}

export const api = {
    get: <T = Record<string, unknown>>(endpoint: string, options?: RequestInit) =>
        apiRequest<T>(endpoint, { ...options, method: "GET" }),
    post: <T = Record<string, unknown>>(endpoint: string, body?: unknown, options?: RequestInit) => {
        const isFormData = body instanceof FormData;
        return apiRequest<T>(endpoint, {
            ...options,
            method: "POST",
            body: isFormData ? (body as FormData) : JSON.stringify(body),
        });
    },
    patch: <T = Record<string, unknown>>(endpoint: string, body?: unknown, options?: RequestInit) => {
        const isFormData = body instanceof FormData;
        return apiRequest<T>(endpoint, {
            ...options,
            method: "PATCH",
            body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
        });
    },
    delete: <T = Record<string, unknown>>(endpoint: string, options?: RequestInit) =>
        apiRequest<T>(endpoint, { ...options, method: "DELETE" }),
};
