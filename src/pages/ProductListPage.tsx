import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import Thumb from "@/components/common/Thumb";
import EmptyState from "@/components/common/EmptyState";
import ProductFavoriteButton from "@/components/common/ProductFavoriteButton";
import { productService } from "@/services/productService";
import { useToast } from "@/context/ToastContext";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { formatPrice } from "@/utils/format";
import { TicketIcon } from "@/components/icons/Icon";
import type { Product } from "@/types";
import styles from "./ProductListPage.module.css";

/** 雀探商品 Feed；保留 /shops 地址，避免侧栏和历史链接失效。 */
const ProductListPage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef<AbortController | null>(null);

  /**
   * 加载商品页并忽略已取消请求的结果。
   * @param targetPage
   * @param clear
   * @return
   */
  const loadPage = useCallback(async (targetPage: number, clear: boolean) => {
    if (requestRef.current && !clear) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    try {
      const data = await productService.feed(targetPage, controller.signal);
      if (controller.signal.aborted) return;
      const items = data?.items ?? [];
      setProducts(previous => {
        const base = clear ? [] : previous;
        const seen = new Set(base.map(item => item.id));
        return [...base, ...items.filter(item => {
          if (seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        })];
      });
      setPage((data?.page ?? targetPage) + 1);
      setHasMore(Boolean(data?.hasMore));
    } catch (error) {
      if (controller.signal.aborted) return;
      setHasMore(false);
      toast.error(error instanceof Error ? error.message : "加载商品失败");
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }, [toast]);

  useEffect(() => {
    setProducts([]);
    setPage(1);
    setHasMore(true);
    void loadPage(1, true);
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [loadPage]);

  useInfiniteScroll(null, () => {
    if (hasMore) void loadPage(page, false);
  }, { disabled: loading || !hasMore });

  const patchProduct = (id: number, patch: Partial<Product>) => {
    setProducts(previous => previous.map(item => item.id === id ? { ...item, ...patch } : item));
  };

  const header = (
    <PageHeader
      title="雀探"
      subtitle="发现商家发布的好物"
    />
  );

  return (
    <AppLayout variant="cardless" header={header}>
      <section className={styles.hero}>
        <div>
          <h2>发现值得入手的好物</h2>
          <p>浏览商家上架商品，进入详情可查看所属商铺</p>
        </div>
        <div className={styles.stamps}>
          <span>新品</span><span>好物</span><span>商家</span>
        </div>
      </section>

      <div className={styles.bar}>
        <b>最新商品</b>
        <span>已加载 {products.length} 件</span>
      </div>

      {products.length === 0 && !loading ? (
        <EmptyState
          icon={<TicketIcon size={28} />}
          title="还没有上架商品"
          description="商品通过审核并上架后会显示在这里"
        />
      ) : (
        <div className={styles.grid}>
          {products.map(product => (
            <article key={product.id} className={styles.card} onClick={() => navigate(`/product/${product.id}`)}>
              <div className={styles.image}>
                <Thumb src={(product.images || "").split(",")[0]} alt={product.name} kind="shop" />
              </div>
              <div className={styles.body}>
                <div className={styles.title} title={product.name}>{product.name}</div>
                {product.description ? <div className={styles.description}>{product.description}</div> : null}
                <div className={styles.merchant}>
                  <span>{product.shopName || product.creatorName || `商家 ${product.createdBy ?? ""}`}</span>
                  <span>库存 {product.stock}</span>
                </div>
                <div className={styles.foot}>
                  <span className={styles.price}>￥{formatPrice(product.price) ?? "0.00"}</span>
                  <ProductFavoriteButton
                    productId={product.id}
                    favorites={product.favorites}
                    faved={product.faved}
                    onChanged={patch => patchProduct(product.id, patch)}
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className={styles.loadingRow}>
        {loading ? <span>加载中…</span> : null}
        {!hasMore && products.length > 0 ? <span>— 已经到底啦 —</span> : null}
      </div>
    </AppLayout>
  );
};

export default ProductListPage;
