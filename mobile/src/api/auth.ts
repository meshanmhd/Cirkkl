import { apiFetch, clearTokens, saveTokens } from "./client";
import {
  GetProfileOutput,
  LoginInput,
  LoginOutput,
  LogoutOutput,
  MeOutput,
  RefreshOutput,
  SignupInput,
  SignupOutput,
  UpdateProfileInput,
  UpdateProfileOutput,
} from "@/src/types";

export async function login(input: LoginInput): Promise<LoginOutput> {
  const res = await apiFetch<LoginOutput>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  await saveTokens(res.accessToken, res.refreshToken);
  return res;
}

export async function signup(input: SignupInput): Promise<SignupOutput> {
  const res = await apiFetch<SignupOutput>("/auth/signup", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      role: input.role ?? "member",
    }),
  });
  if (res.accessToken && res.refreshToken) {
    await saveTokens(res.accessToken, res.refreshToken);
  }
  return res;
}

export async function refresh(refreshToken: string): Promise<RefreshOutput> {
  const res = await apiFetch<RefreshOutput>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
  });
  await saveTokens(res.accessToken, res.refreshToken);
  return res;
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<LogoutOutput>("/auth/logout", { method: "POST" });
  } catch {
    // Always clear local tokens even if server logout fails
  } finally {
    await clearTokens();
  }
}

export async function getMe(): Promise<MeOutput> {
  return apiFetch<MeOutput>("/auth/me", { method: "GET" });
}

export async function getProfile(): Promise<GetProfileOutput> {
  return apiFetch<GetProfileOutput>("/profile", { method: "GET" });
}

export async function updateProfile(input: UpdateProfileInput): Promise<UpdateProfileOutput> {
  return apiFetch<UpdateProfileOutput>("/profile", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}
