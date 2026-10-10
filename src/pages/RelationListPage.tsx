import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import Avatar from "@/components/common/Avatar";
import EmptyState from "@/components/common/EmptyState";
import { UserIcon } from "@/components/icons/Icon";
import { followService } from "@/services/followService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import type { RelationUser } from "@/types";
import styles from "./RelationListPage.module.css";

type RelationListPageProps = {
  mode: "following" | "followers";
};

const PAGE_SIZE = 20;

const RelationListPage = ({ mode }: RelationListPageProps) => {
  const { id } = useParams<{ id: string }>();
  const userId = Number(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<RelationUser[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const loadingRef = useRef(false);

  const title = mode === "following" ? "关注" : "粉丝";

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: `/user/${id}/${mode}` } });
    }
  }, [authLoading, id, mode, navigate, user]);

  const load = useCallback(async (reset = false) => {
    if (!user || !Number.isSafeInteger(userId) || userId <= 0 || loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    try {
      const requestedOffset = reset ? 0 : offset;
      const data = mode === "following"
        ? await followService.following(userId, requestedOffset, PAGE_SIZE)
        : await followService.followers(userId, requestedOffset, PAGE_SIZE);
      const nextItems = data?.items ?? [];
      setItems(previous => {
        const base = reset ? [] : previous;
        const seen = new Set(base.map(item => item.id));
        return [...base, ...nextItems.filter(item => !seen.has(item.id))];
      });
      // 必须按后端本次返回的真实条数推进，不能固定加 PAGE_SIZE。
      setOffset((data?.offset ?? requestedOffset) + nextItems.length);
      setHasMore(Boolean(data?.hasMore));
    } catch (error) {
      setHasMore(false);
      toast.error(error instanceof Error ? error.message : `加载${title}列表失败`);
    } finally {
      setLoaded(true);
      setLoading(false);
      loadingRef.current = false;
    }
  }, [mode, offset, title, toast, user, userId]);

  useEffect(() => {
    setItems([]);
    setOffset(0);
    setHasMore(false);
    setLoaded(false);
    if (user && Number.isSafeInteger(userId) && userId > 0) void load(true);
    // userId 或列表类型变化时从头加载；load 会随 offset 变化，不应因此重复执行。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, userId, user]);

  if (authLoading || !user) return null;

  return (
    <AppLayout
      variant="cardless"
      header={<PageHeader title={title} subtitle={`共展示 ${items.length} 位用户`} back />}
    >
      <section className={styles.card}>
        {!Number.isSafeInteger(userId) || userId <= 0 ? (
          <EmptyState icon={<UserIcon size={26} />} title="用户参数无效" description="请返回后重新进入" />
        ) : !loaded && loading ? (
          <div className={styles.tip}>加载中…</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<UserIcon size={26} />}
            title={mode === "following" ? "还没有关注任何人" : "还没有粉丝"}
            description={mode === "following" ? "关注的雀友会显示在这里" : "关注这位用户的人会显示在这里"}
          />
        ) : (
          <>
            <div className={styles.list}>
              {items.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.row}
                  onClick={() => navigate(`/user/${item.id}`)}
                >
                  <Avatar src={item.avatar} name={item.nickName} size={52} />
                  <span className={styles.userInfo}>
                    <b>{item.nickName || `用户${item.id}`}</b>
                    <span>{item.bio || "这个人很懒，什么都没有留下"}</span>
                  </span>
                  <span className={styles.visit}>查看主页</span>
                </button>
              ))}
            </div>
            <div className={styles.footer}>
              {hasMore ? (
                <button type="button" className={styles.loadMore} onClick={() => void load()} disabled={loading}>
                  {loading ? "加载中…" : "加载更多"}
                </button>
              ) : (
                <span>没有更多了</span>
              )}
            </div>
          </>
        )}
      </section>
    </AppLayout>
  );
};

export default RelationListPage;
