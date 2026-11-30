import { useState } from "react";
import { workService } from "@/services/workService";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { StarIcon } from "@/components/icons/Icon";
import styles from "./FavoriteButton.module.css";

type FavoriteButtonProps = {
  workId: number;
  favorites: number;
  faved?: boolean;
  size?: "small" | "large";
  onChanged?: (work: { favorites: number; faved: boolean }) => void;
};

const FavoriteButton = ({ workId, favorites, faved = false, size = "small", onChanged }: FavoriteButtonProps) => {
  const toast = useToast();
  const { user, loading } = useAuth();
  const [pending, setPending] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<boolean | null>(null);
  const [animation, setAnimation] = useState<"favorite" | "unfavorite" | null>(null);
  const displayedFavorite = pendingTarget ?? faved;

  /**
   * 点击后立即播放收藏动画并等待接口确认计数和状态，失败时恢复原状态
   * @return
   */
  const handleClick = async () => {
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
      const res = target
        ? await workService.favorite(workId)
        : await workService.unfavorite(workId);
      onChanged?.({ favorites: res.count, faved: res.active });
    } catch (err) {
      setAnimation(null);
      toast.error(err instanceof Error ? err.message : "收藏失败");
    } finally {
      setPendingTarget(null);
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      className={`${styles.fav} ${displayedFavorite ? styles.faved : ""} ${animation === "favorite" ? styles.favoriting : ""} ${animation === "unfavorite" ? styles.unfavoriting : ""} ${styles[size]}`}
      onClick={handleClick}
      disabled={pending || animation !== null}
      aria-busy={pending}
      aria-pressed={displayedFavorite}
      title={displayedFavorite ? "取消收藏" : "收藏"}
    >
      <span className={styles.icon} aria-hidden="true">
        <StarIcon className={styles.iconBase} size={size === "large" ? 20 : 14} />
        <StarIcon
          className={styles.iconFill}
          size={size === "large" ? 20 : 14}
          onAnimationEnd={() => animation === "favorite" && setAnimation(null)}
        />
        <span className={styles.sparkles}>
          {Array.from({ length: 8 }, (_, index) => (
            <StarIcon
              key={index}
              className={styles.sparkle}
              size={size === "large" ? 8 : 6}
              onAnimationEnd={index === 7 ? () => animation === "unfavorite" && setAnimation(null) : undefined}
            />
          ))}
        </span>
      </span>
      <span>{favorites}</span>
    </button>
  );
};

export default FavoriteButton;
