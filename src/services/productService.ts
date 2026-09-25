import { apiFetch } from "./apiClient";
import type { Product, ProductDetail, ProductFavoriteActionResult, ProductFeedPageResponse } from "@/types";

export const productService = {
  /**
   * 按商品更新时间倒序查询商品分页。
   * @param current
   * @param signal
   * @return
   */
  feed: (current = 1, signal?: AbortSignal) =>
    apiFetch<ProductFeedPageResponse>("/product/feed", {
      params: { current },
      signal
    }),

  listOfShop: (shopId: number) => apiFetch<Product[]>(`/product/list/${shopId}`),

  /**
   * 查询商品详情、商铺快照和当前用户收藏状态。
   * @param id
   * @param signal
   * @return
   */
  byId: (id: number, signal?: AbortSignal) => apiFetch<ProductDetail>(`/product/${id}`, { signal }),

  favorite: (id: number) =>
    apiFetch<ProductFavoriteActionResult>(`/product/${id}/favorite`, {
      method: "PUT"
    }),

  unfavorite: (id: number) =>
    apiFetch<ProductFavoriteActionResult>(`/product/${id}/favorite`, {
      method: "DELETE"
    }),

  myFavorites: (current = 1) =>
    apiFetch<ProductFeedPageResponse>("/product/of/myfavs", {
      params: { current }
    })
};
