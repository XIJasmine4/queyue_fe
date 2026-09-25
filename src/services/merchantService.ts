import { apiFetch } from "./apiClient";
import type {
  Product,
  ProductApplication,
  ProductApplyPayload,
  SeckillVoucherCreatePayload,
  ShopApplication,
  ShopApplyPayload,
  Voucher,
  VoucherCreatePayload
} from "@/types";

export const merchantService = {
  applyShop: (payload: ShopApplyPayload) =>
    apiFetch<number>("/merchant/shop-applications", {
      method: "POST",
      body: payload
    }),

  myShopApplications: (current = 1, size = 10) =>
    apiFetch<ShopApplication[]>("/merchant/shop-applications/mine", {
      params: { current, size }
    }),

  updateShopApplication: (id: number, payload: ShopApplyPayload) =>
    apiFetch<void>(`/merchant/shop-applications/${id}`, {
      method: "PUT",
      body: payload
    }),

  applyProduct: (shopId: number, payload: ProductApplyPayload) =>
    apiFetch<number>(`/merchant/shops/${shopId}/product-applications`, {
      method: "POST",
      body: payload
    }),

  myProductApplications: (shopId: number, current = 1, size = 10) =>
    apiFetch<ProductApplication[]>(
      `/merchant/shops/${shopId}/product-applications/mine`,
      { params: { current, size } }
    ),

  updateProductApplication: (id: number, payload: ProductApplyPayload) =>
    apiFetch<void>(`/merchant/product-applications/${id}`, {
      method: "PUT",
      body: payload
    }),

  myProducts: (shopId: number) =>
    apiFetch<Product[]>(`/merchant/shops/${shopId}/products`),

  changeProductStatus: (id: number, status: number) =>
    apiFetch<void>(`/merchant/products/${id}/status`, {
      method: "PUT",
      body: { status }
    }),

  createVoucher: (shopId: number, payload: VoucherCreatePayload) =>
    apiFetch<number>(`/merchant/shops/${shopId}/vouchers`, {
      method: "POST",
      body: payload
    }),

  myVouchers: (shopId: number) =>
    apiFetch<Voucher[]>(`/merchant/shops/${shopId}/vouchers`),

  changeVoucherStatus: (id: number, status: number) =>
    apiFetch<void>(`/merchant/vouchers/${id}/status`, {
      method: "PUT",
      body: { status }
    }),

  createSeckillVoucher: (shopId: number, payload: SeckillVoucherCreatePayload) =>
    apiFetch<number>(`/merchant/shops/${shopId}/seckill-vouchers`, {
      method: "POST",
      body: payload
    })
};
