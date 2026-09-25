import { useState } from "react";
import { productService } from "@/services/productService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { StarIcon } from "@/components/icons/Icon";
import favoriteStyles from "./FavoriteButton.module.css";

type ProductFavoriteButtonProps = {
  productId: number;
  favorites?: number;
  faved?: boolean;
  showCount?: boolean;
  onChanged?: (patch: { favorites: number; faved: boolean }) => void;
};

/** 商品只保留收藏行为，不复用博客点赞逻辑。 */
const ProductFavoriteButton = ({
  productId,
  favorites = 0,
  faved = false,
  showCount = true,
  onChanged
}: ProductFavoriteButtonProps) => {
  const { user, loading } = useAuth();
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<boolean | null>(null);
  const [animation, setAnimation] = useState<"favorite" | "unfavorite" | null>(null);
  const displayedFavorite = pendingTarget ?? faved;

  /**
   * 点击后立即播放商品收藏动画并等待接口确认，失败时恢复原状态
   * @return
   */
  const toggle = async () => {
    if (loading || !user) {
      toast.error("请先登录");
      return;
    }
    if (pending || animation) return;
    setPending(true);
    const target = !faved;
    setPendingTarget(target);
    setAnimation(target ? "favorite" : "unfavorite");
    try {
      const result = target
        ? await productService.favorite(productId)
        : await productService.unfavorite(productId);
      onChanged?.({ favorites: result.count, faved: result.active });
    } catch (error) {
      setAnimation(null);
      toast.error(error instanceof Error ? error.message : "商品收藏失败");
    } finally {
      setPendingTarget(null);
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      className={`${favoriteStyles.fav} ${displayedFavorite ? favoriteStyles.faved : ""} ${animation === "favorite" ? favoriteStyles.favoriting : ""} ${animation === "unfavorite" ? favoriteStyles.unfavoriting : ""}`}
      onClick={event => {
        event.stopPropagation();
        void toggle();
      }}
      disabled={pending || animation !== null}
      aria-busy={pending}
      aria-pressed={displayedFavorite}
      aria-label={displayedFavorite ? "取消收藏商品" : "收藏商品"}
      title={displayedFavorite ? "取消收藏" : "收藏"}
    >
      <span className={favoriteStyles.icon} aria-hidden="true">
        <StarIcon className={favoriteStyles.iconBase} size={14} />
        <StarIcon
          className={favoriteStyles.iconFill}
          size={14}
          onAnimationEnd={() => animation === "favorite" && setAnimation(null)}
        />
        <span className={favoriteStyles.sparkles}>
          {Array.from({ length: 8 }, (_, index) => (
            <StarIcon
              key={index}
              className={favoriteStyles.sparkle}
              size={6}
              onAnimationEnd={index === 7 ? () => animation === "unfavorite" && setAnimation(null) : undefined}
            />
          ))}
        </span>
      </span>
      {showCount ? <span>{favorites}</span> : <span>{faved ? "已收藏" : "收藏"}</span>}
    </button>
  );
};

export default ProductFavoriteButton;
