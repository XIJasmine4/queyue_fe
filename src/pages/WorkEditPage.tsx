import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import { workService } from "@/services/workService";
import { storageService } from "@/services/storageService";
import type { ConfirmResponse } from "@/services/storageService";
import VideoUpload from "@/components/common/VideoUpload";
import type { WorkType } from "@/types";
import { computeSha256 } from "@/utils/sha256";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { CameraIcon, CloseIcon } from "@/components/icons/Icon";
import styles from "./WorkEditPage.module.css";

type StoredFile = { url: string; objectKey: string };

/** 上次成功保存的载荷快照（脏检查用） */
type SavedSnapshot = { title: string; images: string; coverUrl: string; description?: string };

/** 从公开 URL 反推 OSS objectKey（回填编辑时用） */
const urlToKey = (url: string) => url.replace(/^https?:\/\/[^/]+\//, "");

/** 从预签名 URL 去掉签名参数得到公开访问 URL */
const publicUrlOf = (putUrl: string) => putUrl.split("?")[0];

const WorkEditor = ({ editId }: { editId: number }) => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();

  const coverInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const statusButtonRef = useRef<HTMLButtonElement>(null);

  const draftIdRef = useRef<number | null>(null);
  const [workType, setWorkType] = useState<WorkType>("IMAGE_TEXT");
  const [description, setDescription] = useState("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoUploadId, setVideoUploadId] = useState<string>();
  useEffect(() => () => {
    if (videoUrl?.startsWith("blob:")) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);
  const [videoReady, setVideoReady] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoPending, setVideoPending] = useState(false);
  const [workId, setWorkId] = useState<number | null>(null);
  const [workStatus, setWorkStatus] = useState<number | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(Boolean(editId));
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [cover, setCover] = useState<StoredFile | null>(null);
  const [picList, setPicList] = useState<StoredFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [statusChanging, setStatusChanging] = useState(false);
  const busy = workStatus === 3 || loadingDraft || uploading || saving || publishing || statusChanging || videoBusy;
  // 上次确认后的正文正式区 key（works/ 前缀）；仅在 confirm 成功后更新
  const [confirmedContentKey, setConfirmedContentKey] = useState<string | undefined>(undefined);
  // 上次成功保存时的正文 SHA-256；加载草稿时用已保存正文做种子，避免首存就重传
  const lastContentHashRef = useRef<string | null>(null);
  // 上次成功保存的载荷快照：标题/图片/封面都没变就不重复写库（ref 不触发渲染）
  const savedSnapshotRef = useRef<SavedSnapshot | null>(null);

  // 登录校验
  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: `/works/new${editId ? `?id=${editId}` : ""}` } });
    }
  }, [authLoading, user, navigate, editId]);

  useEffect(() => {
    if (!statusMenuOpen) return;

    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !statusMenuRef.current?.contains(event.target)) {
        setStatusMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setStatusMenuOpen(false);
      statusButtonRef.current?.focus();
    };

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [statusMenuOpen]);

  // 进入页面：仅编辑模式加载草稿；新建模式不做任何事（懒创建）
  useEffect(() => {
    if (authLoading || !user) return;
    if (!editId) return;
    let cancelled = false;
    setLoadingDraft(true);
    (async () => {
      try {
        const draft = await workService.byId(editId);
        if (cancelled) return;
        draftIdRef.current = draft.id;
        setWorkId(draft.id);
        setWorkType(draft.workType);
        setDescription(draft.description || "");
        setVideoUrl(draft.videoUrl ?? null);
        setVideoReady(Boolean(draft.videoUrl));
        setWorkStatus(draft.status ?? 0);
        setTitle(draft.title || "");
        setCover(draft.coverUrl ? { url: draft.coverUrl, objectKey: urlToKey(draft.coverUrl) } : null);
        setPicList(
          (draft.images || "")
            .split(",")
            .filter(Boolean)
            .map(url => ({ url, objectKey: urlToKey(url) }))
        );
        if (draft.contentUrl) {
          try {
            const text = await fetch(draft.contentUrl).then(r => {
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return r.text();
            });
            if (cancelled) return;
            setContent(text);
            // 加载出来的正文即上次保存的内容，用它的 hash 做种子：
            // 打开草稿只改标题/图片就保存时，正文未变直接跳过上传
            lastContentHashRef.current = await computeSha256(text);
          } catch {
            if (!cancelled) toast.error("正文加载失败，重新打开后再编辑正文");
          }
        }
        // 沿用库里已确认的正文 key（works/ 前缀），正文没变时直接复用它
        setConfirmedContentKey(draft.contentObjectKey);
        // 用已落库的内容建快照：打开草稿不改任何东西就保存时，直接判为"没有改动"
        savedSnapshotRef.current = {
          title: draft.title || "",
          images: draft.images || "",
          coverUrl: draft.coverUrl || "",
          description: draft.description || ""
        };
      } catch (err) {
        if (cancelled) return;
        toast.error(err instanceof Error ? err.message : "加载草稿失败");
        navigate("/profile");
      } finally {
        if (!cancelled) setLoadingDraft(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, editId]);

  /** 懒创建：第一次上传/保存时才建空草稿，返回可用的 workId */
  const ensureDraft = async (): Promise<number> => {
    if (draftIdRef.current) return draftIdRef.current;
    const id = await workService.saveDraft({ workType });
    draftIdRef.current = id;
    setWorkId(id);
    return id;
  };

  /** 上传一个文件到 OSS 临时区（unconfirmed/）：签名 → 直传 → 返回 {url, objectKey} */
  const uploadFile = async (file: File, scene: "work_cover" | "work_image"): Promise<StoredFile> => {
    const id = await ensureDraft();
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const p = await storageService.presign(scene, id, file.type || "image/jpeg", ext);
    await storageService.putObject(p.putUrl, file, p.headers);
    return { url: publicUrlOf(p.putUrl), objectKey: p.objectKey };
  };

  /** 上传正文文本到 OSS 临时区，返回临时 objectKey（空文本返回 undefined） */
  const uploadContent = async (text: string, id: number): Promise<string | undefined> => {
    if (!text.trim()) return undefined;
    const p = await storageService.presign("work_content", id, "text/markdown", "md");
    const blob = new Blob([text], { type: "text/markdown" });
    await storageService.putObject(p.putUrl, blob, p.headers);
    return p.objectKey;
  };

  const handleCoverSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || uploading) return;
    setUploading(true);
    try {
      const stored = await uploadFile(file, "work_cover");
      // 纯流派 A：换封面只改本地引用，旧文件成为 works/ 孤儿，交给未来的差集 GC 清理
      setCover(stored);
      toast.success("封面已更新");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "封面上传失败");
    } finally {
      setUploading(false);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  };

  const handleFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0 || uploading) return;
    setUploading(true);
    try {
      const uploaded: StoredFile[] = [];
      for (const file of files) {
        uploaded.push(await uploadFile(file, "work_image"));
      }
      setPicList(prev => [...prev, ...uploaded]);
      toast.success(`成功上传 ${uploaded.length} 张图片`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "图片上传失败");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  /** 删除图片：只移除本地引用，不删 OSS（未提交的由生命周期回收，已提交的由差集 GC 回收） */
  const deletePic = (index: number) => {
    setPicList(prev => prev.filter((_, i) => i !== index));
  };

  /** 删除封面：只移除本地引用，不删 OSS */
  const deleteCover = () => {
    setCover(null);
  };

  /** 脏检查：标题/图片/封面/正文 hash 与上次成功保存的快照比对，全都没变就不是脏数据 */
  const isDirty = (contentHash: string | null) => {
    const snap = savedSnapshotRef.current;
    if (!snap) return true; // 新建草稿还没有快照，必然要保存
    return (
      videoUploadId !== undefined ||
      title.trim() !== snap.title ||
      picList.map(p => p.url).join(",") !== snap.images ||
      (cover?.url ?? "") !== snap.coverUrl ||
      (workType === "VIDEO" && description.trim() !== (snap.description ?? "")) ||
      contentHash !== lastContentHashRef.current
    );
  };

  /**
   * 确认提交并组装载荷（流派 A，增量版）：
   * - 正文 hash 去重：与上次保存的 hash 相同则跳过直传，沿用已确认的正文 key
   *   （hash 由调用方在脏检查时算好传入，避免重复计算）；
   * - confirm 增量：只把 unconfirmed/ 临时区新对象传给后端搬入正式区（works/），
   *   已是 works/ 的正式区引用后端天然幂等，不再重复提交；
   * - 本地状态只替换本次真正搬移的部分，避免临时 URL 留在页面上（生命周期到期会裂图）。
   */
  const buildPayload = async (id: number, contentHash: string | null) => {
    // —— 正文：按 hash 决定要不要重新直传 ——
    let nextContentKey: string | undefined;
    if (!content.trim()) {
      // 空正文没有正文对象（沿用旧行为：contentObjectKey 传空，由后端落库策略处理）
      nextContentKey = lastContentHashRef.current === null ? confirmedContentKey : "";
    } else if (confirmedContentKey && contentHash === lastContentHashRef.current) {
      // 正文没变：跳过直传，复用上次确认的正式区 key
      nextContentKey = confirmedContentKey;
    } else {
      // 正文有变化（或首次保存）：直传到临时区
      nextContentKey = await uploadContent(content, id);
    }

    // —— confirm 增量：只有 unconfirmed/ 前缀才是新对象，其余是上次确认过的正式区引用 ——
    const newImageKeys = picList.filter(p => p.objectKey.startsWith("unconfirmed/")).map(p => p.objectKey);
    const newCoverKey = cover && cover.objectKey.startsWith("unconfirmed/") ? cover.objectKey : undefined;
    const newContentKey = nextContentKey && nextContentKey.startsWith("unconfirmed/") ? nextContentKey : undefined;

    let confirmed: ConfirmResponse | null = null;
    if (newImageKeys.length || newCoverKey || newContentKey) {
      confirmed = await storageService.confirm(id, {
        imageKeys: newImageKeys,
        coverKey: newCoverKey,
        contentKey: newContentKey
      });
    }

    // 本地状态换成正式区引用：只替换本次搬移的部分，其余保持原样
    let confirmedIndex = 0;
    const mergedImages = picList.map(item => {
      if (!item.objectKey.startsWith("unconfirmed/")) return item;
      const co = confirmed?.images[confirmedIndex++];
      return co ? { url: co.url, objectKey: co.objectKey } : item;
    });
    const mergedCover =
      newCoverKey && confirmed?.cover ? { url: confirmed.cover.url, objectKey: confirmed.cover.objectKey } : cover;
    const finalContentKey = newContentKey && confirmed?.content ? confirmed.content.objectKey : nextContentKey;

    setPicList(mergedImages);
    setCover(mergedCover);
    setConfirmedContentKey(finalContentKey);
    // 注意：lastContentHashRef 由调用方在落库成功后更新（失败时不更新，保证重试仍会上传）

    return {
      id,
      workType,
      description: workType === "VIDEO" ? description.trim() : undefined,
      title: title.trim(),
      images: mergedImages.map(c => c.url).join(","),
      // 封面传空串才能清掉数据库里的旧值（null 会被 MP 跳过导致旧 URL 残留）
      coverUrl: mergedCover?.url ?? "",
      videoUploadId,
      contentObjectKey: workType === "IMAGE_TEXT" ? finalContentKey : undefined,
      contentText: workType === "IMAGE_TEXT" ? content.trim() : undefined
    };
  };

  /** 保存草稿：留在本页继续编辑（未建草稿时先懒创建；无改动时跳过写库） */
  const saveDraft = async () => {
    if (busy) return;
    setSaving(true);
    try {
      const contentHash = workType === "IMAGE_TEXT" ? await computeSha256(content) : null;
      if (!isDirty(contentHash)) {
        toast.success("草稿已保存");
        return;
      }
      const id = await ensureDraft();
      const payload = await buildPayload(id, contentHash);
      await workService.saveDraft(payload);
      setVideoUploadId(undefined);
      // 落库成功才更新快照和 hash（失败时保持旧值，下次保存能重试）
      savedSnapshotRef.current = { title: payload.title, images: payload.images, coverUrl: payload.coverUrl, description: payload.description };
      lastContentHashRef.current = contentHash;
      toast.success("草稿已保存");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存草稿失败");
    } finally {
      setSaving(false);
    }
  };

  /** 发布：先落最新内容，再改状态（未建草稿时先懒创建；无改动时跳过落库、只改状态） */
  const publish = async () => {
    if (busy) return;
    if (workType === "VIDEO" && (!videoReady || videoPending)) {
      toast.error("请先完成当前视频的上传");
      return;
    }
    if (workType === "IMAGE_TEXT" && !picList.length && !content.trim() && !confirmedContentKey) {
      toast.error("请添加图片或正文");
      return;
    }
    if (!title.trim()) {
      toast.error("请填写标题");
      return;
    }
    setPublishing(true);
    try {
      const id = await ensureDraft();
      const contentHash = workType === "IMAGE_TEXT" ? await computeSha256(content) : null;
      if (isDirty(contentHash)) {
        const payload = await buildPayload(id, contentHash);
        await workService.saveDraft(payload);
        setVideoUploadId(undefined);
        savedSnapshotRef.current = { title: payload.title, images: payload.images, coverUrl: payload.coverUrl, description: payload.description };
        lastContentHashRef.current = contentHash;
      }
      // 内容没有改动时也要把已保存的草稿送审。
      await workService.publish(id);
      toast.success("已提交审核，通过后会公开展示");
      navigate("/profile");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "发布失败");
    } finally {
      setPublishing(false);
    }
  };

  /** 保存已公开作品的修改并重新送审。 */
  const savePublishedChanges = async () => {
    if (busy || !workId) return;
    if (!title.trim()) {
      toast.error("请填写标题");
      return;
    }
    setStatusMenuOpen(false);
    setStatusChanging(true);
    let savedAsDraft = false;
    try {
      const contentHash = workType === "IMAGE_TEXT" ? await computeSha256(content) : null;
      if (!isDirty(contentHash)) {
        toast.success("内容没有修改");
        return;
      }
      const payload = await buildPayload(workId, contentHash);
      await workService.saveDraft(payload);
      setVideoUploadId(undefined);
      savedAsDraft = true;
      savedSnapshotRef.current = { title: payload.title, images: payload.images, coverUrl: payload.coverUrl, description: payload.description };
      lastContentHashRef.current = contentHash;
      await workService.publish(workId);
      setWorkStatus(3);
      toast.success("修改已提交审核");
    } catch (err) {
      if (savedAsDraft) {
        // 草稿已经落库，后续发布可以直接重试。
        setWorkStatus(0);
        toast.error("修改已保存为草稿，请重新提交审核");
      } else {
        toast.error(err instanceof Error ? err.message : "保存修改失败");
      }
    } finally {
      setStatusChanging(false);
    }
  };

  /** 用户明确选择后，保存当前内容并把已发布作品转换为草稿。 */
  const convertToDraft = async () => {
    if (busy || !workId) return;
    if (!window.confirm("确定将这篇已发布作品转为草稿吗？转换后将不再公开展示。")) return;
    setStatusMenuOpen(false);
    setStatusChanging(true);
    try {
      const contentHash = workType === "IMAGE_TEXT" ? await computeSha256(content) : null;
      const payload = await buildPayload(workId, contentHash);
      await workService.saveDraft(payload);
      setVideoUploadId(undefined);
      savedSnapshotRef.current = { title: payload.title, images: payload.images, coverUrl: payload.coverUrl, description: payload.description };
      lastContentHashRef.current = contentHash;
      setWorkStatus(0);
      toast.success("已转为草稿");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "转为草稿失败");
    } finally {
      setStatusChanging(false);
    }
  };

  const isPublishedEdit = workStatus === 1;
  const draftMediaDisabled = busy || isPublishedEdit;

  const header = (
    <PageHeader
      title={editId ? "编辑作品" : "发布作品"}
      back
      right={
        isPublishedEdit ? (
          <div
            ref={statusMenuRef}
            className={styles.statusMenu}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setStatusMenuOpen(false);
            }}
          >
            <button
              ref={statusButtonRef}
              type="button"
              className={styles.statusButton}
              aria-expanded={statusMenuOpen}
              aria-controls="work-status-actions"
              onClick={() => setStatusMenuOpen(open => !open)}
              disabled={busy}
            >
              <span aria-hidden="true">•••</span>
              {statusChanging ? "处理中..." : "修改状态"}
            </button>
            {statusMenuOpen ? (
              <div id="work-status-actions" className={styles.statusPanel}>
                <button type="button" className={styles.statusItem} onClick={() => void savePublishedChanges()}>
                  <b>保存修改</b>
                  <span>保存并重新提交审核</span>
                </button>
                <button type="button" className={`${styles.statusItem} ${styles.draftStatusItem}`} onClick={() => void convertToDraft()}>
                  <b>转为草稿</b>
                  <span>取消公开展示并继续编辑</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className={styles.headerBtns}>
            <button type="button" className={styles.draftBtn} onClick={() => void saveDraft()} disabled={busy}>
              {saving ? "保存中..." : "保存草稿"}
            </button>
            <button type="button" className={styles.publishBtn} onClick={() => void publish()} disabled={busy || (workType === "VIDEO" && (!videoReady || videoPending))}>
              {workStatus === 3 ? "待审核" : publishing ? "提交中..." : "提交审核"}
            </button>
          </div>
        )
      }
    />
  );

  return (
    <AppLayout variant="cardless" header={header}>
      <section className={styles.card}>
        {loadingDraft ? <div className={styles.loadingTip}>草稿加载中…</div> : null}

        <fieldset className={styles.typePicker} disabled={Boolean(workId || editId || busy)}>
          <legend>作品类型</legend>
          {(["IMAGE_TEXT", "VIDEO"] as const).map(type => (
            <label key={type}>
              <input type="radio" name="work-type" checked={workType === type} onChange={() => setWorkType(type)} />
              <span>{type === "IMAGE_TEXT" ? "图文" : "视频"}</span>
            </label>
          ))}
        </fieldset>

        {/* 封面 */}
        <div className={styles.coverRow}>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className={styles.hiddenInput}
            onChange={event => void handleCoverSelected(event)}
          />
          <button type="button" className={styles.coverBtn} onClick={() => coverInputRef.current?.click()} disabled={draftMediaDisabled}>
            <CameraIcon size={20} />
            <span>{uploading && !cover ? "上传中..." : "上传封面"}</span>
          </button>
          {cover ? (
            <div className={styles.coverBox}>
              <img src={cover.url} alt="封面" />
              <button type="button" className={styles.picClose} onClick={() => deleteCover()} disabled={draftMediaDisabled} aria-label="删除封面">
                <CloseIcon size={12} />
              </button>
            </div>
          ) : (
            <span className={styles.coverTip}>
              {workType === "VIDEO" ? "未上传封面时，作品会展示视频首帧" : "未上传封面时，作品会展示第一张图片"}
            </span>
          )}
        </div>

        {isPublishedEdit ? <span className={styles.coverTip}>修改封面或图文附件前，请先转为草稿。</span> : null}

        {workType === "IMAGE_TEXT" ? <div className={styles.uploadBox}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className={styles.hiddenInput}
            onChange={event => void handleFilesSelected(event)}
          />
          <button type="button" className={styles.uploadBtn} onClick={() => fileInputRef.current?.click()} disabled={draftMediaDisabled}>
            <CameraIcon size={22} />
            <span>{uploading ? "上传中..." : "上传照片"}</span>
          </button>
          <div className={styles.picList}>
            {picList.map((item, i) => (
              <div key={item.url + i} className={styles.picBox}>
                <img src={item.url} alt={`已选图片${i + 1}`} />
                <button type="button" className={styles.picClose} onClick={() => deletePic(i)} disabled={draftMediaDisabled} aria-label="删除图片">
                  <CloseIcon size={12} />
                </button>
              </div>
            ))}
          </div>
        </div> : user ? (
          <VideoUpload userId={user.id} workId={workId} videoUrl={videoUrl} ready={videoReady}
            poster={cover?.url} disabled={busy} canDelete={!isPublishedEdit} ensureDraft={ensureDraft}
            onBusy={setVideoBusy} onPending={setVideoPending} onUploaded={(uploadId, file) => {
              setVideoUploadId(uploadId);
              setVideoReady(true);
              setVideoUrl(URL.createObjectURL(file));
              toast.success("视频已上传，保存后生效");
            }} onDeleted={() => {
              setVideoUploadId("");
              setVideoReady(false);
              setVideoUrl(null);
              toast.success("视频已移除，保存后生效");
            }} />
        ) : null}

        <input
          className={styles.titleInput}
          value={title}
          onChange={event => setTitle(event.target.value)}
          placeholder="填写标题更容易上首页哦~"
          maxLength={60}
          disabled={busy}
          aria-label="作品标题"
        />
        {workType === "VIDEO" ? <textarea className={styles.contentInput} value={description}
          onChange={event => setDescription(event.target.value)} placeholder="视频简介（选填）"
          aria-label="视频简介" maxLength={50} rows={3} disabled={busy} /> : <textarea
          className={styles.contentInput}
          value={content}
          onChange={event => setContent(event.target.value)}
          placeholder="分享你的生活、知识或探店体验…"
          rows={8}
          disabled={busy}
        />}
      </section>
    </AppLayout>
  );
};

const WorkEditPage = () => {
  const [searchParams] = useSearchParams();
  const editId = Number(searchParams.get("id") || 0);
  return <WorkEditor key={editId} editId={editId} />;
};

export default WorkEditPage;
