import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import Thumb from "@/components/common/Thumb";
import { CloseIcon, ClockIcon, RefreshIcon } from "@/components/icons/Icon";
import { blogService } from "@/services/blogService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { formatDateTime } from "@/utils/format";
import type { Blog } from "@/types";
import styles from "./RecycleBinPage.module.css";

const PAGE_SIZE = 10;

const coverOf = (blog: Blog) => blog.coverUrl || (blog.images || "").split(",")[0];

const RecycleBinPage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/profile/recycle-bin" } });
    }
  }, [authLoading, user, navigate]);

  const loadPage = useCallback(async (targetPage: number) => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await blogService.recycleBin(targetPage);
      const items = data ?? [];
      setBlogs(items);
      setPage(targetPage);
      // 后端接口只返回列表，没有 total；满页时继续允许下一页。
      setHasNext(items.length >= PAGE_SIZE);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载回收站失败");
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (user) void loadPage(1);
  }, [user, loadPage]);

  const reloadAfterAction = async (currentPage: number) => {
    const data = await blogService.recycleBin(currentPage);
    const items = data ?? [];
    if (items.length === 0 && currentPage > 1) {
      await loadPage(currentPage - 1);
      return;
    }
    setBlogs(items);
    setHasNext(items.length >= PAGE_SIZE);
  };

  const handleRevive = async (blog: Blog) => {
    if (busyId !== null) return;
    if (!window.confirm(`确定恢复《${blog.title || "未命名笔记"}》吗？恢复后会回到草稿箱。`)) return;
    setBusyId(blog.id);
    try {
      await blogService.revive(blog.id);
      await reloadAfterAction(page);
      toast.success("已恢复到草稿箱");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复失败");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteForever = async (blog: Blog) => {
    if (busyId !== null) return;
    if (!window.confirm(`确定永久删除《${blog.title || "未命名笔记"}》吗？此操作不可恢复。`)) return;
    setBusyId(blog.id);
    try {
      await blogService.deleteForever(blog.id);
      await reloadAfterAction(page);
      toast.success("已永久删除");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "永久删除失败");
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading || !user) return null;

  return (
    <AppLayout
      variant="cardless"
      header={<PageHeader title="回收站" subtitle="删除的笔记会暂存在这里" back />}
    >
      <section className={styles.card}>
        {loading ? (
          <div className={styles.tip}>加载中…</div>
        ) : blogs.length === 0 ? (
          <EmptyState
            icon={<ClockIcon size={26} />}
            title="回收站是空的"
            description="被删除的笔记会显示在这里"
            action={<button type="button" className={styles.backButton} onClick={() => navigate("/profile")}>返回我的页面</button>}
          />
        ) : (
          <>
            <div className={styles.list}>
              {blogs.map(blog => (
                <article key={blog.id} className={styles.row}>
                  <div className={styles.cover}>
                    <Thumb src={coverOf(blog)} alt={blog.title || "笔记封面"} kind="blog" />
                  </div>
                  <div className={styles.body}>
                    <h2 className={styles.title}>{blog.title || "未命名笔记"}</h2>
                    <time className={styles.date} dateTime={blog.createTime}>
                      创建于 {formatDateTime(blog.createTime)}
                    </time>
                  </div>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.reviveButton}
                      onClick={() => void handleRevive(blog)}
                      disabled={busyId !== null}
                    >
                      <RefreshIcon size={15} />
                      {busyId === blog.id ? "处理中..." : "恢复"}
                    </button>
                    <button
                      type="button"
                      className={styles.deleteButton}
                      onClick={() => void handleDeleteForever(blog)}
                      disabled={busyId !== null}
                    >
                      <CloseIcon size={15} /> 永久删除
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <div className={styles.pagination}>
              <button
                type="button"
                className={styles.pageButton}
                onClick={() => void loadPage(page - 1)}
                disabled={loading || page <= 1}
              >
                上一页
              </button>
              <span>第 {page} 页</span>
              <button
                type="button"
                className={styles.pageButton}
                onClick={() => void loadPage(page + 1)}
                disabled={loading || !hasNext}
              >
                下一页
              </button>
            </div>
          </>
        )}
      </section>
    </AppLayout>
  );
};

export default RecycleBinPage;
