import { apiFetch } from "./apiClient";
import type { LoginForm, UserDTO, User, UserInfo, SignCount, TokenPair, RegisterForm, ResetPasswordForm } from "@/types";

export const userService = {
  sendCode: (phone: string, scene = "login") =>
    apiFetch<void>("/user/code", {
      method: "POST",
      params: { phone, scene }
    }),

  login: (form: LoginForm) =>
    apiFetch<TokenPair>("/auth/login", {
      method: "POST",
      body: form
    }),

  register: (form: RegisterForm) =>
    apiFetch<TokenPair>("/auth/register", {
      method: "POST",
      body: form
    }),

  resetPassword: (form: ResetPasswordForm) =>
    apiFetch<void>("/auth/password/reset", {
      method: "POST",
      body: form
    }),

  logout: (refreshToken: string) =>
    apiFetch<void>("/auth/logout", {
      method: "POST",
      body: { refreshToken }
    }),

  me: (skipAuthRedirect = false) =>
    apiFetch<UserDTO>("/auth/me", { skipAuthRedirect }),

  info: (userId: number) => apiFetch<UserInfo | null>(`/user/info/${userId}`),

  byId: (userId: number) => apiFetch<User>(`/user/info/${userId}`),

  sign: () =>
    apiFetch<void>("/user/sign", {
      method: "PUT"
    }),

  signCount: () => apiFetch<SignCount>("/user/sign/count"),

  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiFetch<UserDTO>("/user/avatar", {
      method: "POST",
      body: formData
    });
  },

  updateInfo: (payload: Partial<UserInfo>) =>
    apiFetch<UserInfo>("/user/profile", {
      method: "PUT",
      body: payload
    })
};
