import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import WorkCover from "@/components/common/WorkCover";
import { CloseIcon, ClockIcon, RefreshIcon } from "@/components/icons/Icon";
import { workService } from "@/services/workService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { formatDateTime } from "@/utils/format";
import type { Work } from "@/types";
import styles from "./RecycleBinPage.module.css";

const PAGE_SIZE = 10;

const RecycleBinPage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const [works, setWorks] = useState<Work[]>([]);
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
      const data = await workService.recycleBin(targetPage);
      const items = data ?? [];
      setWorks(items);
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
    const data = await workService.recycleBin(currentPage);
    const items = data ?? [];
    if (items.length === 0 && currentPage > 1) {
      await loadPage(currentPage - 1);
      return;
    }
    setWorks(items);
    setHasNext(items.length >= PAGE_SIZE);
  };

  const handleRevive = async (work: Work) => {
    if (busyId !== null) return;
    if (!window.confirm(`确定恢复《${work.title || "未命名作品"}》吗？恢复后会回到草稿箱。`)) return;
    setBusyId(work.id);
    try {
      await workService.revive(work.id);
      await reloadAfterAction(page);
      toast.success("已恢复到草稿箱");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复失败");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteForever = async (work: Work) => {
    if (busyId !== null) return;
    if (!window.confirm(`确定永久删除《${work.title || "未命名作品"}》吗？此操作不可恢复。`)) return;
    setBusyId(work.id);
    try {
      await workService.deleteForever(work.id);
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
      header={<PageHeader title="回收站" subtitle="删除的作品会暂存在这里" back />}
    >
      <section className={styles.card}>
        {loading ? (
          <div className={styles.tip}>加载中…</div>
        ) : works.length === 0 ? (
          <EmptyState
            icon={<ClockIcon size={26} />}
            title="回收站是空的"
            description="被删除的作品会显示在这里"
            action={<button type="button" className={styles.backButton} onClick={() => navigate("/profile")}>返回我的页面</button>}
          />
        ) : (
          <>
            <div className={styles.list}>
              {works.map(work => (
                <article key={work.id} className={styles.row}>
                  <div className={styles.cover}>
                    <WorkCover work={work} />
                  </div>
                  <div className={styles.body}>
                    <h2 className={styles.title}>{work.title || "未命名作品"}</h2>
                    <time className={styles.date} dateTime={work.createTime}>
                      创建于 {formatDateTime(work.createTime)}
                    </time>
                  </div>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.reviveButton}
                      onClick={() => void handleRevive(work)}
                      disabled={busyId !== null}
                    >
                      <RefreshIcon size={15} />
                      {busyId === work.id ? "处理中..." : "恢复"}
                    </button>
                    <button
                      type="button"
                      className={styles.deleteButton}
                      onClick={() => void handleDeleteForever(work)}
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
