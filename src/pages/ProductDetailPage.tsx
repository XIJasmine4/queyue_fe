import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import Thumb from "@/components/common/Thumb";
import EmptyState from "@/components/common/EmptyState";
import ProductFavoriteButton from "@/components/common/ProductFavoriteButton";
import { productService } from "@/services/productService";
import { useToast } from "@/context/ToastContext";
import { formatDate, formatPrice } from "@/utils/format";
import { ClockIcon, LocationIcon, RightIcon, TicketIcon } from "@/components/icons/Icon";
import type { ProductDetail } from "@/types";
import styles from "./ProductDetailPage.module.css";

const ProductDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setProduct(null);
    if (!id || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    productService.byId(Number(id), controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setProduct(data);
      })
      .catch(error => { if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : "加载商品失败"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); };
  }, [id, toast]);

  const images = (product?.images || "").split(",").filter(Boolean);

  return (
    <AppLayout variant="cardless" header={<PageHeader title="商品详情" back />}>
      {!product && !loading ? (
        <EmptyState icon={<TicketIcon size={28} />} title="商品不存在" description="该商品可能已经下架" />
      ) : product ? (
        <>
          <section className={styles.productCard}>
            <div className={styles.gallery}>
              {(images.length ? images : [""]).map((image, index) => (
                <div key={`${image}-${index}`} className={styles.imageItem}>
                  <Thumb src={image} alt={`${product.name} 图片${index + 1}`} kind="shop" />
                </div>
              ))}
            </div>
            <div className={styles.info}>
              <div className={styles.titleRow}>
                <h2>{product.name}</h2>
                <ProductFavoriteButton
                  productId={product.id}
                  favorites={product.favorites}
                  faved={product.faved}
                  showCount={false}
                  onChanged={patch => setProduct(current => current ? { ...current, ...patch } : current)}
                />
              </div>
              <div className={styles.price}>￥{formatPrice(product.price) ?? "0.00"}</div>
              <div className={styles.meta}>
                <span>库存 {product.stock}</span>
                {product.createTime ? <span>发布于 {formatDate(product.createTime)}</span> : null}
              </div>
              <p className={styles.description}>{product.description || "商家暂未填写商品介绍"}</p>
            </div>
          </section>

          <section className={styles.shopCard}>
            <div className={styles.sectionTitle}>所属商铺</div>
            <button type="button" className={styles.shop} onClick={() => navigate(`/shop/${product.shopId}`)}>
              <span className={styles.shopImage}>
                <Thumb
                  src={(product.shopImages || "").split(",")[0]}
                  alt={product.shopName || "所属商铺"}
                  kind="shop"
                />
              </span>
              <span className={styles.shopText}>
                <b>{product.shopName || `商铺 ${product.shopId}`}</b>
                <i><LocationIcon size={13} /> {product.shopAddress || "进入商铺查看详情"}</i>
                <i><ClockIcon size={13} /> 营业时间：{product.shopOpenHours || "暂无"}</i>
              </span>
              <RightIcon size={18} />
            </button>
          </section>
        </>
      ) : <div className={styles.loading}>加载中…</div>}
    </AppLayout>
  );
};

export default ProductDetailPage;
