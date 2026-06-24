const API_BASE_URL = "http://localhost:3000/api";

export async function apiRequest(
    endpoint: string,
    options: RequestInit = {}
): Promise<any> {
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
        // Token might be expired or invalid
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        if (window.location.pathname !== "/login" && window.location.pathname !== "/") {
            window.location.href = "/login";
        }
        throw new Error("Unauthorized");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
    }

    return data;
}

export const api = {
    get: (endpoint: string, options?: RequestInit) =>
        apiRequest(endpoint, { ...options, method: "GET" }),
    post: (endpoint: string, body?: any, options?: RequestInit) => {
        const isFormData = body instanceof FormData;
        return apiRequest(endpoint, {
            ...options,
            method: "POST",
            body: isFormData ? body : JSON.stringify(body),
        });
    },
    delete: (endpoint: string, options?: RequestInit) =>
        apiRequest(endpoint, { ...options, method: "DELETE" }),
};
