import { useState } from "react";
import { workService } from "@/services/workService";
import { resolveImgUrl } from "@/utils/image";
import styles from "./WorkVideo.module.css";

type Props = { workId: number; src?: string | null; poster?: string };

const VideoPlayer = ({ workId, src, poster }: Props) => {
  const [url, setUrl] = useState(src);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState(src ? "" : "暂时没有可播放的视频");
  const posterUrl = resolveImgUrl(poster?.trim());

  const refresh = async () => {
    if (src?.startsWith("blob:")) {
      setError("");
      return;
    }
    setRetrying(true);
    try {
      const work = await workService.byId(workId);
      if (!work.videoUrl) throw new Error("暂时没有可播放的视频");
      setUrl(work.videoUrl);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "获取播放地址失败");
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className={styles.player}>
      {url && !error ? (
        <video src={url} poster={posterUrl || undefined} controls playsInline preload={posterUrl ? "metadata" : "auto"}
          onError={() => setError("视频播放失败")} />
      ) : <span role="status">{error || "视频上传完成后可以预览"}</span>}
      {error ? <button type="button" disabled={retrying} onClick={() => void refresh()}>
        {retrying ? "加载中…" : "重新加载视频"}
      </button> : null}
    </div>
  );
};

const WorkVideo = (props: Props) => <VideoPlayer key={props.src} {...props} />;

export default WorkVideo;
