import { apiFetch } from "./apiClient";
import type {
  ProductApplication,
  ShopApplication,
  ShopAuditPayload,
  SimpleAuditPayload
} from "@/types";

export const adminService = {
  shopApplications: (applyType?: number, auditStatus?: number, current = 1, size = 20) =>
    apiFetch<ShopApplication[]>("/admin/shop-applications", {
      params: { applyType, auditStatus, current, size }
    }),

  auditShopApplication: (id: number, payload: ShopAuditPayload) =>
    apiFetch<number>(`/admin/shop-applications/${id}/audit`, {
      method: "PUT",
      body: payload
    }),

  productApplications: (auditStatus?: number, current = 1, size = 20) =>
    apiFetch<ProductApplication[]>("/admin/product-applications", {
      params: { auditStatus, current, size }
    }),

  auditProductApplication: (id: number, payload: SimpleAuditPayload) =>
    apiFetch<number>(`/admin/product-applications/${id}/audit`, {
      method: "PUT",
      body: payload
    })
};
