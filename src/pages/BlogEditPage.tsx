import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import { blogService } from "@/services/blogService";
import { storageService } from "@/services/storageService";
import type { ConfirmResponse } from "@/services/storageService";
import { computeSha256 } from "@/utils/sha256";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { CameraIcon, CloseIcon } from "@/components/icons/Icon";
import styles from "./BlogEditPage.module.css";

type StoredFile = { url: string; objectKey: string };

/** 上次成功保存的载荷快照（脏检查用） */
type SavedSnapshot = { title: string; images: string; coverUrl: string };

/** 从公开 URL 反推 OSS objectKey（回填编辑时用） */
const urlToKey = (url: string) => url.replace(/^https?:\/\/[^/]+\//, "");

/** 从预签名 URL 去掉签名参数得到公开访问 URL */
const publicUrlOf = (putUrl: string) => putUrl.split("?")[0];

const BlogEditPage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();

  const editId = Number(searchParams.get("id") || 0);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const statusButtonRef = useRef<HTMLButtonElement>(null);

  const [blogId, setBlogId] = useState<number | null>(null);
  const [blogStatus, setBlogStatus] = useState<number | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [cover, setCover] = useState<StoredFile | null>(null);
  const [picList, setPicList] = useState<StoredFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [statusChanging, setStatusChanging] = useState(false);
  // 上次确认后的正文正式区 key（blogs/ 前缀）；仅在 confirm 成功后更新
  const [confirmedContentKey, setConfirmedContentKey] = useState<string | undefined>(undefined);
  // 上次成功保存时的正文 SHA-256；加载草稿时用已保存正文做种子，避免首存就重传
  const lastContentHashRef = useRef<string | null>(null);
  // 上次成功保存的载荷快照：标题/图片/封面都没变就不重复写库（ref 不触发渲染）
  const savedSnapshotRef = useRef<SavedSnapshot | null>(null);

  // 登录校验
  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: `/blog/new${editId ? `?id=${editId}` : ""}` } });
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
    setLoadingDraft(true);
    (async () => {
      try {
        const draft = await blogService.byId(editId);
        setBlogId(draft.id);
        setBlogStatus(draft.status ?? 0);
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
            setContent(text);
            // 加载出来的正文即上次保存的内容，用它的 hash 做种子：
            // 打开草稿只改标题/图片就保存时，正文未变直接跳过上传
            lastContentHashRef.current = await computeSha256(text);
          } catch {
            setContent("");
          }
        }
        // 沿用库里已确认的正文 key（blogs/ 前缀），正文没变时直接复用它
        setConfirmedContentKey(draft.contentObjectKey);
        // 用已落库的内容建快照：打开草稿不改任何东西就保存时，直接判为"没有改动"
        savedSnapshotRef.current = {
          title: draft.title || "",
          images: draft.images || "",
          coverUrl: draft.coverUrl || ""
        };
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "加载草稿失败");
        navigate("/profile");
      } finally {
        setLoadingDraft(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user]);

  /** 懒创建：第一次上传/保存时才建空草稿，返回可用的 blogId */
  const ensureDraft = async (): Promise<number> => {
    if (blogId) return blogId;
    const id = await blogService.saveDraft({});
    setBlogId(id);
    return id;
  };

  /** 上传一个文件到 OSS 临时区（unconfirmed/）：签名 → 直传 → 返回 {url, objectKey} */
  const uploadFile = async (file: File, scene: "blog_cover" | "blog_image"): Promise<StoredFile> => {
    const id = await ensureDraft();
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const p = await storageService.presign(scene, String(id), file.type || "image/jpeg", ext);
    await storageService.putObject(p.putUrl, file, p.headers);
    return { url: publicUrlOf(p.putUrl), objectKey: p.objectKey };
  };

  /** 上传正文文本到 OSS 临时区，返回临时 objectKey（空文本返回 undefined） */
  const uploadContent = async (text: string, id: number): Promise<string | undefined> => {
    if (!text.trim()) return undefined;
    const p = await storageService.presign("blog_content", String(id), "text/markdown", "md");
    const blob = new Blob([text], { type: "text/markdown" });
    await storageService.putObject(p.putUrl, blob, p.headers);
    return p.objectKey;
  };

  const handleCoverSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || uploading) return;
    setUploading(true);
    try {
      const stored = await uploadFile(file, "blog_cover");
      // 纯流派 A：换封面只改本地引用，旧文件成为 blogs/ 孤儿，交给未来的差集 GC 清理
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
        uploaded.push(await uploadFile(file, "blog_image"));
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
  const isDirty = (contentHash: string) => {
    const snap = savedSnapshotRef.current;
    if (!snap) return true; // 新建草稿还没有快照，必然要保存
    return (
      title.trim() !== snap.title ||
      picList.map(p => p.url).join(",") !== snap.images ||
      (cover?.url ?? "") !== snap.coverUrl ||
      contentHash !== lastContentHashRef.current
    );
  };

  /**
   * 确认提交并组装载荷（流派 A，增量版）：
   * - 正文 hash 去重：与上次保存的 hash 相同则跳过直传，沿用已确认的正文 key
   *   （hash 由调用方在脏检查时算好传入，避免重复计算）；
   * - confirm 增量：只把 unconfirmed/ 临时区新对象传给后端搬入正式区（blogs/），
   *   已是 blogs/ 的正式区引用后端天然幂等，不再重复提交；
   * - 本地状态只替换本次真正搬移的部分，避免临时 URL 留在页面上（生命周期到期会裂图）。
   */
  const buildPayload = async (id: number, contentHash: string) => {
    // —— 正文：按 hash 决定要不要重新直传 ——
    let nextContentKey: string | undefined;
    if (!content.trim()) {
      // 空正文没有正文对象（沿用旧行为：contentObjectKey 传空，由后端落库策略处理）
      nextContentKey = undefined;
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
      confirmed = await storageService.confirm({
        postId: String(id),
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
      title: title.trim(),
      images: mergedImages.map(c => c.url).join(","),
      // 封面传空串才能清掉数据库里的旧值（null 会被 MP 跳过导致旧 URL 残留）
      coverUrl: mergedCover?.url ?? "",
      contentObjectKey: finalContentKey,
      contentText: content.trim()
    };
  };

  /** 保存草稿：留在本页继续编辑（未建草稿时先懒创建；无改动时跳过写库） */
  const saveDraft = async () => {
    if (saving) return;
    const contentHash = await computeSha256(content);
    if (!isDirty(contentHash)) {
      // 内容与上次保存一致：数据本来就在库里，无需重复写库，直接告知保存成功
      toast.success("保存成功");
      return;
    }
    setSaving(true);
    try {
      const id = await ensureDraft();
      const payload = await buildPayload(id, contentHash);
      await blogService.saveDraft(payload);
      // 落库成功才更新快照和 hash（失败时保持旧值，下次保存能重试）
      savedSnapshotRef.current = { title: payload.title, images: payload.images, coverUrl: payload.coverUrl };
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
    if (publishing) return;
    if (!title.trim()) {
      toast.error("请填写标题");
      return;
    }
    setPublishing(true);
    try {
      const id = await ensureDraft();
      const contentHash = await computeSha256(content);
      if (isDirty(contentHash)) {
        const payload = await buildPayload(id, contentHash);
        await blogService.saveDraft(payload);
        savedSnapshotRef.current = { title: payload.title, images: payload.images, coverUrl: payload.coverUrl };
        lastContentHashRef.current = contentHash;
      }
      // 发布本身是状态变更（status/publishTime），即使内容无改动也不能跳过
      await blogService.publish(id);
      toast.success("发布成功");
      navigate("/profile");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "发布失败");
    } finally {
      setPublishing(false);
    }
  };

  /** 已发布笔记保存修改：后端保存接口会先置为草稿，因此保存后立即重新发布。 */
  const savePublishedChanges = async () => {
    if (statusChanging || !blogId) return;
    if (!title.trim()) {
      toast.error("请填写标题");
      return;
    }
    setStatusMenuOpen(false);
    setStatusChanging(true);
    let savedAsDraft = false;
    try {
      const contentHash = await computeSha256(content);
      if (!isDirty(contentHash)) {
        toast.success("内容没有修改");
        return;
      }
      const payload = await buildPayload(blogId, contentHash);
      await blogService.saveDraft(payload);
      savedAsDraft = true;
      await blogService.publish(blogId);
      savedSnapshotRef.current = { title: payload.title, images: payload.images, coverUrl: payload.coverUrl };
      lastContentHashRef.current = contentHash;
      setBlogStatus(1);
      toast.success("修改已保存，笔记保持发布状态");
    } catch (err) {
      if (savedAsDraft) {
        setBlogStatus(0);
        toast.error("修改已保存为草稿，但重新发布失败，请点击发布重试");
      } else {
        toast.error(err instanceof Error ? err.message : "保存修改失败");
      }
    } finally {
      setStatusChanging(false);
    }
  };

  /** 用户明确选择后，保存当前内容并把已发布笔记转换为草稿。 */
  const convertToDraft = async () => {
    if (statusChanging || !blogId) return;
    if (!window.confirm("确定将这篇已发布笔记转为草稿吗？转换后将不再公开展示。")) return;
    setStatusMenuOpen(false);
    setStatusChanging(true);
    try {
      const contentHash = await computeSha256(content);
      const payload = await buildPayload(blogId, contentHash);
      await blogService.saveDraft(payload);
      savedSnapshotRef.current = { title: payload.title, images: payload.images, coverUrl: payload.coverUrl };
      lastContentHashRef.current = contentHash;
      setBlogStatus(0);
      toast.success("已转为草稿");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "转为草稿失败");
    } finally {
      setStatusChanging(false);
    }
  };

  const isPublishedEdit = Boolean(editId && blogStatus === 1);

  const header = (
    <PageHeader
      title="发笔记"
      subtitle="分享你的生活与知识"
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
              aria-controls="blog-status-actions"
              onClick={() => setStatusMenuOpen(open => !open)}
              disabled={statusChanging || loadingDraft}
            >
              <span aria-hidden="true">•••</span>
              {statusChanging ? "处理中..." : "修改状态"}
            </button>
            {statusMenuOpen ? (
              <div id="blog-status-actions" className={styles.statusPanel}>
                <button type="button" className={styles.statusItem} onClick={() => void savePublishedChanges()}>
                  <b>保存修改</b>
                  <span>保存内容并保持发布</span>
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
            <button type="button" className={styles.draftBtn} onClick={() => void saveDraft()} disabled={saving || publishing}>
              {saving ? "保存中..." : "保存草稿"}
            </button>
            <button type="button" className={styles.publishBtn} onClick={() => void publish()} disabled={publishing || saving}>
              {publishing ? "发布中..." : "发布"}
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

        {/* 封面 */}
        <div className={styles.coverRow}>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className={styles.hiddenInput}
            onChange={event => void handleCoverSelected(event)}
          />
          <button type="button" className={styles.coverBtn} onClick={() => coverInputRef.current?.click()} disabled={uploading}>
            <CameraIcon size={20} />
            <span>{uploading && !cover ? "上传中..." : "上传封面"}</span>
          </button>
          {cover ? (
            <div className={styles.coverBox}>
              <img src={cover.url} alt="封面" />
              <button type="button" className={styles.picClose} onClick={() => deleteCover()} aria-label="删除封面">
                <CloseIcon size={12} />
              </button>
            </div>
          ) : (
            <span className={styles.coverTip}>封面会展示在推荐列表</span>
          )}
        </div>

        {/* 图片 */}
        <div className={styles.uploadBox}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className={styles.hiddenInput}
            onChange={event => void handleFilesSelected(event)}
          />
          <button type="button" className={styles.uploadBtn} onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            <CameraIcon size={22} />
            <span>{uploading ? "上传中..." : "上传照片"}</span>
          </button>
          <div className={styles.picList}>
            {picList.map((item, i) => (
              <div key={item.url + i} className={styles.picBox}>
                <img src={item.url} alt={`已选图片${i + 1}`} />
                <button type="button" className={styles.picClose} onClick={() => deletePic(i)} aria-label="删除图片">
                  <CloseIcon size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <input
          className={styles.titleInput}
          value={title}
          onChange={event => setTitle(event.target.value)}
          placeholder="填写标题更容易上首页哦~"
          maxLength={60}
        />
        <textarea
          className={styles.contentInput}
          value={content}
          onChange={event => setContent(event.target.value)}
          placeholder="分享你的生活、知识或探店体验…"
          rows={8}
        />
      </section>
    </AppLayout>
  );
};

export default BlogEditPage;
