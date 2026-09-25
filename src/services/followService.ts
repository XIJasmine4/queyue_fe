import { apiFetch } from "./apiClient";
import type { FollowActionResult, UserDTO } from "@/types";

export const followService = {
  /** 当前用户是否关注了目标用户（静默探测：401 降级为未关注，不跳登录） */
  orNot: (userId: number) =>
    apiFetch<boolean>(`/follow/or/not/${userId}`, { skipAuthRedirect: true }),

  /** 关注/取消关注（isFollow=true 关注，false 取消） */
  follow: (userId: number, isFollow: boolean) =>
    apiFetch<FollowActionResult>(`/follow/${userId}/${isFollow}`, {
      method: "PUT"
    }),

  /** 与目标用户的共同关注 */
  common: (userId: number) => apiFetch<UserDTO[]>(`/follow/common/${userId}`)
};
