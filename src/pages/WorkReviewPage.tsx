import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { apiFetch } from "@/services/apiClient";
import type { Work } from "@/types";
import styles from "./AdminCenterPage.module.css";

type Pending = { id: number; title: string; workType: string; token: string };

const WorkReviewPage = () => {
  const { user, loading } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<Pending[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Pending>();
  const [preview, setPreview] = useState<Work>();
  const [body, setBody] = useState("");
  const load = useCallback(async (after = 0) => {
    setBusy(true);
    try {
      const rows = await apiFetch<Pending[]>("/admin/work-reviews", { params: { after } });
      setItems(prev => after ? [...prev, ...rows] : rows);
      setMore(rows.length === 20);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "审核列表加载失败");
    } finally {
      setBusy(false);
    }
  }, [toast]);
  useEffect(() => { if (user?.role === 9) void load(); }, [user?.role, load]);

  const open = async (item: Pending) => {
    setBusy(true);
    setPreview(undefined);
    setSelected(item);
    setBody("");
    try {
      const work = await apiFetch<Work>(`/admin/work-reviews/${item.id}`, { params: { token: item.token } });
      if (work.contentUrl) {
        const response = await fetch(work.contentUrl);
        if (!response.ok) throw new Error("正文读取失败，请重试");
        setBody(await response.text());
      }
      setPreview(work);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "作品加载失败");
    } finally {
      setBusy(false);
    }
  };
  const decide = async (approved: boolean) => {
    if (!selected || busy || !preview) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/work-reviews/${selected.id}`, {
        method: "PUT", body: { token: selected.token, approved }
      });
      setPreview(undefined);
      setSelected(undefined);
      toast.success(approved ? "作品已公开" : "作品已退回作者");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "审核失败");
    } finally {
      setBusy(false);
    }
  };
  if (loading) return null;
  if (user?.role !== 9) return <Navigate to="/admin" replace />;
  return <AppLayout header={<PageHeader title="作品审核" back />}>
    <button type="button" disabled={busy} className={styles.refreshBtn} onClick={() => { setPreview(undefined); void load(); }}>刷新</button>
    {items.length === 0 && !busy && <p>暂无待审核作品</p>}
    {items.map(item => <div key={item.id} className={styles.row}>
      <span>{item.title || "未命名作品"} · {item.workType === "VIDEO" ? "视频" : "图文"}</span>
      <button disabled={busy} className={styles.okBtn} onClick={() => void open(item)}>查看作品</button>
    </div>)}
    {more && <button disabled={busy} onClick={() => void load(items[items.length - 1].id)}>加载更多</button>}
    {preview && <section>
      <h2>{preview.title}</h2><p>{preview.description}</p>
      {preview.coverUrl && <img src={preview.coverUrl} alt="作品封面" style={{ maxWidth: "100%" }} />}
      {preview.videoUrl && <video controls playsInline src={preview.videoUrl} style={{ maxWidth: "100%" }} />}
      {preview.images?.split(",").filter(Boolean).map((url, i) => <img key={i} src={url} alt={`作品配图 ${i + 1}`} style={{ maxWidth: "100%" }} />)}
      <p style={{ whiteSpace: "pre-wrap" }}>{body}</p>
      <button disabled={busy} className={styles.okBtn} onClick={() => void decide(true)}>通过</button>
      <button disabled={busy} className={styles.rejectBtn} onClick={() => void decide(false)}>退回</button>
    </section>}
  </AppLayout>;
};

export default WorkReviewPage;
