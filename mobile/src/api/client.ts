import * as SecureStore from "expo-secure-store";
import { ApiErrorPayload, RefreshOutput } from "@/src/types";

const ACCESS_TOKEN_KEY = "cirkkl_access_token";
const REFRESH_TOKEN_KEY = "cirkkl_refresh_token";

const RAW_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3001";
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken),
  ]);
}

export async function clearTokens(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  ]);
}

type AuthFailureListener = () => void;
let onAuthFailure: AuthFailureListener | null = null;

export function setAuthFailureListener(listener: AuthFailureListener | null) {
  onAuthFailure = listener;
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) {
        await clearTokens();
        onAuthFailure?.();
        return null;
      }

      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        await clearTokens();
        onAuthFailure?.();
        return null;
      }

      const data = (await res.json()) as RefreshOutput;
      await saveTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      await clearTokens();
      onAuthFailure?.();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function buildUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}/api/v1${normalized}`;
}

async function parseError(res: Response): Promise<ApiError> {
  let payload: ApiErrorPayload | null = null;
  try {
    payload = (await res.json()) as ApiErrorPayload;
  } catch {
    // Non-JSON response
  }
  const code = payload?.error?.code || `HTTP_${res.status}`;
  const message =
    payload?.error?.message || payload?.message || `Request failed with status ${res.status}`;
  return new ApiError(code, message, res.status, payload?.error?.details);
}

const SKIP_REFRESH_PATHS = ["/auth/login", "/auth/signup", "/auth/refresh"];

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  isRetry = false
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body && typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  if (!headers.has("Authorization")) {
    const token = await getAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path), {
      ...options,
      headers,
    });
  } catch (err) {
    throw new ApiError(
      "NETWORK_ERROR",
      "Unable to reach the server. Check your Wi-Fi and EXPO_PUBLIC_API_URL.",
      0,
      err
    );
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const shouldAttemptRefresh =
    res.status === 401 &&
    !isRetry &&
    !SKIP_REFRESH_PATHS.some((p) => normalizedPath.startsWith(p));

  if (shouldAttemptRefresh) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      const retryHeaders = new Headers(options.headers);
      retryHeaders.set("Authorization", `Bearer ${newToken}`);
      return apiFetch<T>(path, { ...options, headers: retryHeaders }, true);
    }
  }

  if (!res.ok) {
    throw await parseError(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}
