import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import Avatar from "@/components/common/Avatar";
import FollowButton from "@/components/common/FollowButton";
import LikeButton from "@/components/common/LikeButton";
import FavoriteButton from "@/components/common/FavoriteButton";
import EmptyState from "@/components/common/EmptyState";
import { blogService } from "@/services/blogService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { formatDateTime } from "@/utils/format";
import { resolveImgUrl } from "@/utils/image";
import { ChatIcon, ImageIcon, LeftIcon, RightIcon } from "@/components/icons/Icon";
import type { Blog } from "@/types";
import styles from "./BlogDetailPage.module.css";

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

const BlogDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();

  const [blog, setBlog] = useState<Blog | null>(null);
  const [contentText, setContentText] = useState("");
  const [active, setActive] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);

  const blogId = Number(id);

  const loadBlog = async (targetId: number) => {
    try {
      const data = await blogService.byId(targetId);
      setBlog(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载笔记失败");
    }
  };

  useEffect(() => {
    if (!blog?.contentUrl) {
      setContentText("");
      return;
    }
    let cancelled = false;
    fetch(blog.contentUrl)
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
  }, [blog?.contentUrl]);

  useEffect(() => {
    if (!blogId) return;
    void loadBlog(blogId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blogId]);

  const images = (blog?.images || "").split(",").filter(Boolean);
  const displayImages = images.length > 0 ? images : blog?.coverUrl ? [blog.coverUrl] : [];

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

  const patchBlog = (patch: Partial<Blog>) => {
    setBlog(prev => (prev ? { ...prev, ...patch } : prev));
  };

  const isSelf = !!user && !!blog && user.id === blog.userId;

  const header = (
    <PageHeader
      title="笔记详情"
      back
      right={
        <button type="button" className={styles.shareBtn}>···</button>
      }
    />
  );

  return (
    <AppLayout variant="cardless" header={header}>
      {!blog ? (
        <EmptyState icon={<ChatIcon size={28} />} title="笔记不存在" description="该笔记可能已删除" />
      ) : (
        <div className={styles.detailLayout}>
          <div className={`${styles.imagePane} ${displayImages.length > 0 ? styles.imagePaneDark : ""}`}>
            {displayImages.length > 0 ? (
              <>
                <div className={styles.carousel} ref={carouselRef} onScroll={handleCarouselScroll}>
                  {displayImages.map((img, i) => (
                    <div key={i} className={styles.slide}>
                      <SlideImg src={img} alt={`${blog.title} 图${i + 1}`} />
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
              <EmptyState icon={<ChatIcon size={28} />} title="暂无图片" description="这篇笔记没有配图" />
            )}
          </div>

          <div className={styles.sidePane}>
            <div className={styles.authorRow}>
              <button
                type="button"
                className={styles.author}
                onClick={() => navigate(isSelf ? "/profile" : `/user/${blog.userId}`)}
              >
                <Avatar src={blog.icon} name={blog.name} size={46} />
                <span className={styles.authorText}>
                  <b>{blog.name || `用户${blog.userId}`}</b>
                  <i>发布于 {formatDateTime(blog.createTime)}</i>
                </span>
              </button>
              {!isSelf ? <FollowButton userId={blog.userId} initial={blog.followed ?? false} /> : null}
            </div>

            {blog.title ? <h2 className={styles.title}>{blog.title}</h2> : null}
            <div className={styles.content}>{contentText}</div>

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

            <div className={styles.likeBox}>
              <LikeButton
                blogId={blog.id}
                liked={blog.liked}
                isLike={blog.isLike}
                size="large"
                onChanged={({ liked, isLike }) => patchBlog({ liked, isLike })}
              />
              <FavoriteButton
                blogId={blog.id}
                favorites={blog.favorites}
                faved={blog.faved}
                size="large"
                onChanged={({ favorites, faved }) => patchBlog({ favorites, faved })}
              />
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
};

export default BlogDetailPage;
