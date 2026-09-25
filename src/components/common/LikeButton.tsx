import { useState } from "react";
import { blogService } from "@/services/blogService";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { LikeIcon } from "@/components/icons/Icon";
import styles from "./LikeButton.module.css";

type LikeButtonProps = {
  blogId: number;
  liked: number;
  isLike?: boolean;
  size?: "small" | "large";
  onChanged?: (blog: { liked: number; isLike: boolean }) => void;
};

const LikeButton = ({ blogId, liked, isLike = false, size = "small", onChanged }: LikeButtonProps) => {
  const toast = useToast();
  const { user, loading } = useAuth();
  const [pending, setPending] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<boolean | null>(null);
  const [animation, setAnimation] = useState<"like" | "unlike" | null>(null);
  const displayedLike = pendingTarget ?? isLike;

  /**
   * 点击后立即播放点赞动画并等待接口确认计数和状态，失败时恢复原状态
   * @return
   */
  const handleClick = async () => {
    if (loading || !user) {
      toast.error("请先登录");
      return;
    }
    if (pending || animation) return;
    setPending(true);
    const target = !isLike;
    setPendingTarget(target);
    setAnimation(target ? "like" : "unlike");
    try {
      const res = target ? await blogService.like(blogId) : await blogService.unlike(blogId);
      onChanged?.({ liked: res.count, isLike: res.active });
    } catch (err) {
      setAnimation(null);
      toast.error(err instanceof Error ? err.message : "点赞失败");
    } finally {
      setPendingTarget(null);
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      className={`${styles.like} ${displayedLike ? styles.liked : ""} ${animation === "like" ? styles.animating : ""} ${animation === "unlike" ? styles.unliking : ""} ${styles[size]}`}
      onClick={handleClick}
      disabled={pending || animation !== null}
      aria-busy={pending}
      aria-pressed={displayedLike}
      title={displayedLike ? "取消点赞" : "点赞"}
    >
      <span className={styles.icon} aria-hidden="true">
        <LikeIcon className={styles.iconBase} size={size === "large" ? 22 : 14} />
        <LikeIcon
          className={styles.iconFill}
          size={size === "large" ? 22 : 14}
          onAnimationEnd={() => animation === "like" && setAnimation(null)}
        />
        <span className={styles.brokenHeart}>
          <LikeIcon className={styles.brokenLeft} size={size === "large" ? 22 : 14} />
          <LikeIcon
            className={styles.brokenRight}
            size={size === "large" ? 22 : 14}
            onAnimationEnd={() => animation === "unlike" && setAnimation(null)}
          />
        </span>
      </span>
      <span>{liked}</span>
    </button>
  );
};

export default LikeButton;
