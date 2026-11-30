import { useEffect, useRef, useState } from "react";
import { workService } from "@/services/workService";
import type { Work } from "@/types";
import Thumb from "./Thumb";
import styles from "./WorkCover.module.css";

type VideoCoverProps = { workId: number; videoUrl?: string | null; alt: string };

const VideoCover = ({ workId, videoUrl, alt }: VideoCoverProps) => {
  const previewRef = useRef<HTMLDivElement>(null);
  const [media, setMedia] = useState<{ image?: string; video?: string }>({});
  const [frameReady, setFrameReady] = useState(false);

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    const controller = new AbortController();

    // 列表进入视口后，再取缺失封面的视频播放地址。
    const load = async () => {
      if (videoUrl) {
        setMedia({ video: videoUrl });
        return;
      }
      try {
        const detail = await workService.byId(workId, { signal: controller.signal, skipAuthRedirect: true });
        if (controller.signal.aborted) return;
        const image = detail.coverUrl?.trim();
        setMedia(image ? { image } : { video: detail.videoUrl ?? undefined });
      } catch {
        // 播放地址暂时不可用时，保留占位图。
      }
    };

    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      if (controller.signal.aborted || !entries.some(entry => entry.isIntersecting)) return;
      observer?.disconnect();
      void load();
    });
    if (observer) observer.observe(preview);
    else void load();

    return () => {
      observer?.disconnect();
      controller.abort();
    };
  }, [workId, videoUrl]);

  return (
    <div className={styles.preview} ref={previewRef}>
      {!frameReady ? <Thumb src={media.image} alt={alt} /> : null}
      {media.video ? (
        <video className={styles.frame} data-ready={frameReady}
          src={media.video} muted playsInline preload={frameReady ? "metadata" : "auto"}
          role="img" aria-label={alt} aria-hidden={!frameReady}
          onLoadedData={event => setFrameReady(event.currentTarget.videoWidth > 0)}
          onError={() => {
            setMedia({});
            setFrameReady(false);
          }} />
      ) : null}
    </div>
  );
};

const WorkCover = ({ work, showVideoBadge = true }: { work: Work; showVideoBadge?: boolean }) => {
  const cover = work.coverUrl?.trim();
  const alt = work.title || "作品封面";
  const isVideo = work.workType === "VIDEO";
  const firstImage = isVideo ? undefined : work.images?.split(",").map(url => url.trim()).find(Boolean);

  return (
    <div className={styles.cover}>
      {isVideo && !cover
        ? <VideoCover key={work.id + ":" + (work.videoUrl ?? "")} workId={work.id} videoUrl={work.videoUrl} alt={alt} />
        : <Thumb src={cover || firstImage} alt={alt} />}
      {isVideo && showVideoBadge ? <span className={styles.video}>▶ 视频</span> : null}
    </div>
  );
};

export default WorkCover;
