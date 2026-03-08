// lib/api.ts

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? (typeof window !== "undefined" ? `http://${window.location.hostname}:8000` : "http://127.0.0.1:8000");

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

interface ApiOptions {
  method?: HttpMethod;
  body?: unknown;
  auth?: boolean;
  cache?: RequestCache;
  _retry?: boolean;
}

// Backward-compatibility helpers. JWT is now stored in HttpOnly cookies,
// so these functions are intentionally no-ops.
export function getToken(): string | null {
  return null;
}

export function setToken(): void {
  // no-op: tokens are handled via secure HttpOnly cookies
}

export function clearToken(): void {
  // no-op: logout is handled by /auth/logout endpoint
}

export async function apiFetch<T>(
  path: string,
  options: ApiOptions = {}
): Promise<T> {
  const url = `${API_URL}${path}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  const res = await fetch(url, {
    method: options.method ?? "GET",
    headers,
    credentials: "include",
    cache: options.cache,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  // Access token might be expired. Try refresh flow once, then retry original request.
  if (
    options.auth &&
    res.status === 401 &&
    !options._retry &&
    path !== "/auth/refresh" &&
    path !== "/auth/login"
  ) {
    const refreshResponse = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });

    if (refreshResponse.ok) {
      return apiFetch<T>(path, { ...options, _retry: true });
    }
  }

  if (!res.ok) {
    let errorMessage = `API error: ${res.status}`;
    try {
      const maybeJson = await res.json();
      if (typeof maybeJson?.detail === "string") {
        errorMessage = maybeJson.detail;
      } else if (Array.isArray(maybeJson?.detail)) {
        errorMessage = maybeJson.detail
          .map((item: { msg?: string }) => item.msg)
          .filter(Boolean)
          .join(", ");
      }
    } catch {
      const rawText = await res.text();
      if (rawText.trim()) errorMessage = rawText;
    }

    throw new Error(errorMessage);
  }

  if (res.status === 204 || res.status === 205) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}
