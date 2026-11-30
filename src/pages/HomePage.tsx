import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import Avatar from "@/components/common/Avatar";
import WorkCover from "@/components/common/WorkCover";
import LikeButton from "@/components/common/LikeButton";
import FavoriteButton from "@/components/common/FavoriteButton";
import EmptyState from "@/components/common/EmptyState";
import { workService } from "@/services/workService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { BirdIcon, RefreshIcon } from "@/components/icons/Icon";
import type { Work } from "@/types";
import styles from "./HomePage.module.css";

const HomePage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();

  const [works, setWorks] = useState<Work[]>([]);
  const [current, setCurrent] = useState(1);
  const [loading, setLoading] = useState(false);
  const [finished, setFinished] = useState(false);
  const loadingRef = useRef(false);

  // 查询最新作品（/works/hot?current=n）
  const loadMore = useCallback(async () => {
    if (loadingRef.current || finished) return;
    loadingRef.current = true;
    setLoading(true);
    try {
      const data = await workService.hot(current);
      const items = data?.items ?? [];
      if (items.length === 0) {
        setFinished(true);
      } else {
        setWorks(prev => [...prev, ...items]);
        setCurrent((data.page ?? current) + 1);
        setFinished(!data.hasMore);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载作品失败");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [current, finished, toast]);

  useEffect(() => {
    void loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useInfiniteScroll(null, loadMore, { disabled: loading || finished });

  const updateWork = (id: number, patch: Partial<Work>) => {
    setWorks(prev => prev.map(b => (b.id === id ? { ...b, ...patch } : b)));
  };

  const handleUserClick = () => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/" } });
    } else {
      navigate("/profile");
    }
  };

  const header = (
    <div className={styles.topBar}>
      <button type="button" className={styles.brand} onClick={() => navigate("/")}>
        <span className={styles.brandLogo}>
          <BirdIcon size={26} />
        </span>
        <span className={styles.brandText}>
          <b>雀跃</b>
          <i>沉寂已久的心情，掀起了雀跃</i>
        </span>
      </button>
      <button type="button" className={styles.userBadge} onClick={handleUserClick}>
        <Avatar src={user?.avatar} name={user?.nickName} size={40} />
        <span className={styles.userName}>{user ? user.nickName : "登录 / 注册"}</span>
      </button>
    </div>
  );

  return (
    <AppLayout header={header}>
      <section>
        <div className={styles.sectionHead}>
          <h3>最新作品</h3>
          <button type="button" className={styles.refreshBtn} onClick={() => void loadMore()} title="刷新">
            <RefreshIcon size={16} />
          </button>
        </div>
        {works.length === 0 && !loading ? (
          <EmptyState title="还没有最新作品" description="快去发布第一篇探店作品吧" />
        ) : (
          <div className={styles.waterfall}>
            {works.map(work => (
              <article key={work.id} className={styles.card}>
                <button
                  type="button"
                  className={styles.cardImg}
                  onClick={() => navigate(`/works/${work.id}`)}
                >
                  <WorkCover work={work} />
                </button>
                <div className={styles.cardBody}>
                  <div className={styles.cardTitle} title={work.title}>
                    {work.title}
                  </div>
                  {work.description ? <div className={styles.cardDesc}>{work.description}</div> : null}
                  <div className={styles.cardFoot}>
                    <button
                      type="button"
                      className={styles.author}
                      onClick={() => navigate(`/user/${work.userId}`)}
                    >
                      <Avatar src={work.icon} name={work.name} size={24} />
                      <span>{work.name || `用户${work.userId}`}</span>
                    </button>
                    <div className={styles.actions}>
                      <LikeButton
                        workId={work.id}
                        liked={work.liked}
                        isLike={work.isLike}
                        onChanged={({ liked, isLike }) => updateWork(work.id, { liked, isLike })}
                      />
                      <FavoriteButton
                        workId={work.id}
                        favorites={work.favorites}
                        faved={work.faved}
                        onChanged={({ favorites, faved }) => updateWork(work.id, { favorites, faved })}
                      />
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className={styles.loadingRow}>
          {loading ? <span className={styles.loading}>加载中…</span> : null}
          {finished && works.length > 0 ? <span className={styles.finished}>— 已经到底啦 —</span> : null}
        </div>
      </section>
    </AppLayout>
  );
};

export default HomePage;
