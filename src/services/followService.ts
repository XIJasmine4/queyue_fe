import { apiFetch } from "./apiClient";
import type {
  FollowActionResult,
  RelationPageResponse,
  RelationStatus,
  RelationCounts,
  UserDTO
} from "@/types";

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
  common: (userId: number) => apiFetch<UserDTO[]>(`/follow/common/${userId}`),

  /** 当前登录用户与目标用户的双向关注关系 */
  status: (userId: number) => apiFetch<RelationStatus>(`/follow/status/${userId}`),

  /** 目标用户的关注数和粉丝数 */
  counter: (userId: number) => apiFetch<RelationCounts>(`/follow/counter/${userId}`),

  /** 目标用户关注的人（offset 分页） */
  following: (userId: number, offset = 0, limit = 20) =>
    apiFetch<RelationPageResponse>(`/follow/following/${userId}`, {
      params: { offset, limit }
    }),

  /** 目标用户的粉丝（offset 分页） */
  followers: (userId: number, offset = 0, limit = 20) =>
    apiFetch<RelationPageResponse>(`/follow/followers/${userId}`, {
      params: { offset, limit }
    }),
};
