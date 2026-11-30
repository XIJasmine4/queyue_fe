import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import Avatar from "@/components/common/Avatar";
import FollowButton from "@/components/common/FollowButton";
import LikeButton from "@/components/common/LikeButton";
import FavoriteButton from "@/components/common/FavoriteButton";
import EmptyState from "@/components/common/EmptyState";
import { workService } from "@/services/workService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { formatDateTime } from "@/utils/format";
import { resolveImgUrl } from "@/utils/image";
import { ChatIcon, ImageIcon, LeftIcon, RightIcon } from "@/components/icons/Icon";
import type { Work } from "@/types";
import WorkVideo from "@/components/common/WorkVideo";
import styles from "./WorkDetailPage.module.css";

const SlideImg = ({ src, alt }: { src: string; alt: string }) => {
  const [failed, setFailed] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const resolved = resolveImgUrl(src);

  const applyOrientation = (img: HTMLImageElement | null) => {
    if (!img) return;
    if (img.complete && img.naturalWidth > 0) {
      setPortrait(img.naturalHeight >= img.naturalWidth * 0.9);
    }
  };

  if (failed) {
    return (
      <div className={styles.slideFallback} role="img" aria-label={alt || "图片"}>
        <ImageIcon size={26} />
      </div>
    );
  }
  return (
    <img
      ref={applyOrientation}
      className={styles.slideImg}
      style={portrait ? { objectFit: "cover" } : undefined}
      src={resolved}
      alt={alt}
      loading="lazy"
      onLoad={e => applyOrientation(e.currentTarget)}
      onError={() => setFailed(true)}
    />
  );
};

const WorkDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();

  const [work, setWork] = useState<Work | null>(null);
  const [contentText, setContentText] = useState("");
  const [active, setActive] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);

  const workId = Number(id);

  const loadWork = async (targetId: number) => {
    try {
      const data = await workService.byId(targetId);
      setWork(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载作品失败");
    }
  };

  useEffect(() => {
    if (!work?.contentUrl) {
      setContentText("");
      return;
    }
    let cancelled = false;
    fetch(work.contentUrl)
      .then(r => (r.ok ? r.text() : Promise.reject(new Error("正文加载失败"))))
      .then(text => {
        if (!cancelled) setContentText(text);
      })
      .catch(() => {
        if (!cancelled) setContentText("");
      });
    return () => {
      cancelled = true;
    };
  }, [work?.contentUrl]);

  useEffect(() => {
    if (!workId) return;
    void loadWork(workId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workId]);

  const images = (work?.images || "").split(",").filter(Boolean);
  const displayImages = images.length > 0 ? images : work?.coverUrl ? [work.coverUrl] : [];

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el) return;
    const width = el.clientWidth || 1;
    setActive(Math.min(displayImages.length - 1, Math.max(0, Math.round(el.scrollLeft / width))));
  };

  const scrollCarousel = (dir: number) => {
    const el = carouselRef.current;
    if (!el) return;
    const width = el.clientWidth || 1;
    el.scrollBy({ left: dir * width, behavior: "smooth" });
  };

  const patchWork = (patch: Partial<Work>) => {
    setWork(prev => (prev ? { ...prev, ...patch } : prev));
  };

  const isSelf = !!user && !!work && user.id === work.userId;

  const header = <PageHeader title="作品详情" back />;

  return (
    <AppLayout variant="cardless" header={header}>
      {!work ? (
        <EmptyState icon={<ChatIcon size={28} />} title="作品不存在" description="该作品可能已删除" />
      ) : (
        <div className={styles.detailLayout}>
          <div className={`${styles.imagePane} ${displayImages.length > 0 ? styles.imagePaneDark : ""}`}>
            {work.workType === "VIDEO" ? (
              work.videoUrl ? <WorkVideo workId={work.id} src={work.videoUrl} poster={work.coverUrl} /> : (
                <EmptyState title="暂无视频" description="上传完成后可以播放" />
              )
            ) : displayImages.length > 0 ? (
              <>
                <div className={styles.carousel} ref={carouselRef} onScroll={handleCarouselScroll}>
                  {displayImages.map((img, i) => (
                    <div key={i} className={styles.slide}>
                      <SlideImg src={img} alt={`${work.title} 图${i + 1}`} />
                    </div>
                  ))}
                </div>
                {displayImages.length > 1 ? (
                  <>
                    <button type="button" className={`${styles.arrow} ${styles.arrowLeft}`} onClick={() => scrollCarousel(-1)} aria-label="上一张">
                      <LeftIcon size={18} />
                    </button>
                    <button type="button" className={`${styles.arrow} ${styles.arrowRight}`} onClick={() => scrollCarousel(1)} aria-label="下一张">
                      <RightIcon size={18} />
                    </button>
                    <div className={styles.dots}>
                      {displayImages.map((_, i) => (
                        <span key={i} className={i === active ? `${styles.dot} ${styles.dotActive}` : styles.dot} />
                      ))}
                    </div>
                  </>
                ) : null}
              </>
            ) : (
              <EmptyState icon={<ChatIcon size={28} />} title="暂无图片" description="这篇作品没有配图" />
            )}
          </div>

          <div className={styles.sidePane}>
            <div className={styles.authorRow}>
              <button
                type="button"
                className={styles.author}
                onClick={() => navigate(isSelf ? "/profile" : `/user/${work.userId}`)}
              >
                <Avatar src={work.icon} name={work.name} size={46} />
                <span className={styles.authorText}>
                  <b>{work.name || `用户${work.userId}`}</b>
                  <i>发布于 {formatDateTime(work.createTime)}</i>
                </span>
              </button>
              {!isSelf ? <FollowButton userId={work.userId} initial={work.followed ?? false} /> : null}
            </div>

            {work.title ? <h2 className={styles.title}>{work.title}</h2> : null}
            <div className={styles.content}>{work.workType === "VIDEO" ? work.description : contentText}</div>

            <div className={styles.commentsBlock}>
              <div className={styles.sectionTitle}>
                <span className={styles.chatBadge}>
                  <ChatIcon size={14} />
                </span>
                <b>评论</b>
              </div>
              <EmptyState
                icon={<ChatIcon size={26} />}
                title="评论区即将开放"
                description="后端评论接口正在建设中，敬请期待"
              />
            </div>

            {work.status === 1 ? <div className={styles.likeBox}>
              <LikeButton
                workId={work.id}
                liked={work.liked}
                isLike={work.isLike}
                size="large"
                onChanged={({ liked, isLike }) => patchWork({ liked, isLike })}
              />
              <FavoriteButton
                workId={work.id}
                favorites={work.favorites}
                faved={work.faved}
                size="large"
                onChanged={({ favorites, faved }) => patchWork({ favorites, faved })}
              />
            </div> : null}
          </div>
        </div>
      )}
    </AppLayout>
  );
};

export default WorkDetailPage;
