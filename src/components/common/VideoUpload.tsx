import { useEffect, useRef, useState } from "react";
import { uploadWorkVideo } from "@/services/videoUploadService";
import { computeSha256 } from "@/utils/sha256";
import { CameraIcon } from "@/components/icons/Icon";
import editorStyles from "@/pages/WorkEditPage.module.css";
import WorkVideo from "./WorkVideo";
import styles from "./VideoUpload.module.css";

type Props = {
  userId: number;
  workId: number | null;
  videoUrl: string | null;
  ready: boolean;
  poster?: string;
  disabled: boolean;
  canDelete: boolean;
  ensureDraft: () => Promise<number>;
  onBusy: (busy: boolean) => void;
  onPending: (pending: boolean) => void;
  onUploaded: (uploadId: string, file: File) => void;
  onDeleted: () => void;
};

const MAX_VIDEO_SIZE = 50 * 1024 * 1024;

const VideoUpload = ({
  userId, workId, videoUrl, ready, poster, disabled, canDelete,
  ensureDraft, onBusy, onPending, onUploaded, onDeleted,
}: Props) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [percent, setPercent] = useState(0);
  const [phase, setPhase] = useState<"idle" | "uploading" | "paused" | "completing" | "failed">("idle");
  const [error, setError] = useState("");

  useEffect(() => () => active.current?.abort(), []);

  const send = async (selected: File) => {
    if (disabled || active.current) return;
    if ((!selected.name.toLowerCase().endsWith(".mp4") && selected.type !== "video/mp4") ||
        selected.size <= 0 || selected.size > MAX_VIDEO_SIZE) {
      setError("请选择 50 MiB 以内的 MP4 视频");
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    onBusy(true);
    onPending(true);
    setFile(selected);
    setPercent(0);
    setPhase("uploading");
    setError("");

    try {
      const fingerprint = await computeSha256(selected);
      controller.signal.throwIfAborted();
      const id = await ensureDraft();
      controller.signal.throwIfAborted();
      const uploadId = await uploadWorkVideo({
        workId: id, userId, file: selected, fingerprint, signal: controller.signal,
        onProgress: setPercent,
        onCompleting: () => setPhase("completing"),
      });
      controller.signal.throwIfAborted();
      onUploaded(uploadId, selected);
      onPending(false);
      setFile(null);
      setPhase("idle");
    } catch (err) {
      if (controller.signal.aborted) {
        setPhase("paused");
      } else {
        setPhase("failed");
        setError(err instanceof Error ? err.message : "视频上传失败");
      }
    } finally {
      active.current = null;
      onBusy(false);
    }
  };

  /** 移除编辑页里的视频，保存时提交。 */
  const remove = () => {
    if (disabled || !canDelete || active.current) return;
    if (!window.confirm("移除当前视频？保存草稿后生效。")) return;
    setFile(null);
    setPercent(0);
    setPhase("idle");
    setError("");
    onPending(false);
    onDeleted();
  };

  return (
    <section className={workId && ready ? styles.panel : styles.upload} aria-label="视频上传">
      {workId && ready ? (
        <>
          <WorkVideo workId={workId} src={videoUrl} poster={poster} />
          <button type="button" className={styles.removeButton}
            disabled={disabled || !canDelete}
            onClick={remove}>
            删除视频
          </button>
          {!canDelete ? <small className={styles.hint}>已发布的作品转为草稿后可以删除视频。</small> : null}
        </>
      ) : (
        <div className={editorStyles.coverRow}>
          <input ref={inputRef} type="file" accept=".mp4,video/mp4" hidden disabled={disabled} onChange={event => {
            const selected = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (selected) void send(selected);
          }} />
          <button type="button" className={editorStyles.coverBtn} disabled={disabled} onClick={() => inputRef.current?.click()}>
            <CameraIcon size={20} />
            <span>上传视频</span>
          </button>
          <span className={editorStyles.coverTip}>MP4，最大 50 MiB。重新打开作品后，选同一个文件可以续传。</span>
        </div>
      )}
      {file ? (
        <div className={styles.row}>
          <span>{file.name}</span>
          <progress max={100} value={percent} aria-label="视频上传进度" />
          <span role="status">{phase === "completing" ? "正在合并视频…" : `${phase === "paused" ? "已暂停 · " : ""}${percent}%`}</span>
          {phase === "uploading" ? <button type="button" onClick={() => active.current?.abort()}>暂停</button> : null}
          {phase === "paused" || phase === "failed" ? (
            <div className={styles.actions}>
              <button type="button" disabled={disabled} onClick={() => void send(file)}>继续上传</button>
              <button type="button" disabled={disabled} onClick={() => {
                setFile(null);
                setError("");
                setPhase("idle");
                onPending(false);
              }}>放弃本次上传</button>
            </div>
          ) : null}
        </div>
      ) : null}
      {error ? <span role="alert">{error}</span> : null}
    </section>
  );
};

export default VideoUpload;
