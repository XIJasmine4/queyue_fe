import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import Avatar from "@/components/common/Avatar";
import Thumb from "@/components/common/Thumb";
import WorkCover from "@/components/common/WorkCover";
import WorkTypeFilter from "@/components/common/WorkTypeFilter";
import LikeButton from "@/components/common/LikeButton";
import FavoriteButton from "@/components/common/FavoriteButton";
import ProductFavoriteButton from "@/components/common/ProductFavoriteButton";
import EmptyState from "@/components/common/EmptyState";
import { workService } from "@/services/workService";
import { productService } from "@/services/productService";
import { userService } from "@/services/userService";
import { followService } from "@/services/followService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { formatDate } from "@/utils/format";
import { AddIcon, ChatIcon, ClockIcon, CloseIcon, EditIcon, LikeIcon, LocationIcon, LogoutIcon, RefreshIcon, StarIcon, UserIcon } from "@/components/icons/Icon";
import type { Work, WorkType, Product, RelationCounts } from "@/types";
import styles from "./ProfilePage.module.css";

type TabKey = "works" | "follow" | "favorites" | "productFavorites";

const ProfilePage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    user,
    userInfo: info,
    signCount,
    loading: authLoading,
    logout,
    refreshUserInfo,
    refreshSignCount
  } = useAuth();

  const [activeTab, setActiveTab] = useState<TabKey>("works");
  const [relationCounts, setRelationCounts] = useState<RelationCounts | null>(null);

  // 我的作品
  const [works, setWorks] = useState<Work[]>([]);
  const [workFilter, setWorkFilter] = useState<WorkType | "">("");
  const [worksLoading, setWorksLoading] = useState(false);

  // 关注动态（滚动分页）
  const [feed, setFeed] = useState<Work[]>([]);
  const [feedOffset, setFeedOffset] = useState(0);
  const [feedLastId, setFeedLastId] = useState(0);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedFinished, setFeedFinished] = useState(false);

  // 我的收藏（普通页码分页）
  const [favoriteWorks, setFavoriteWorks] = useState<Work[]>([]);
  const [favoritePage, setFavoritePage] = useState(1);
  const [favoriteHasMore, setFavoriteHasMore] = useState(true);
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const [favoriteLoaded, setFavoriteLoaded] = useState(false);
  // 取消收藏会让后端 OFFSET 分页整体前移；下次触底时先重读最后一个已加载页，补齐跨页数据。
  const favoriteRepairPageRef = useRef<number | null>(null);

  // 收藏的商品与博客收藏分开分页，避免两种关系和缓存版本互相影响。
  const [favoriteProducts, setFavoriteProducts] = useState<Product[]>([]);
  const [productFavoritePage, setProductFavoritePage] = useState(1);
  const [productFavoriteHasMore, setProductFavoriteHasMore] = useState(true);
  const [productFavoriteLoading, setProductFavoriteLoading] = useState(false);
  const [productFavoriteLoaded, setProductFavoriteLoaded] = useState(false);
  const productFavoriteLoadingRef = useRef(false);
  const productFavoriteRepairPageRef = useRef<number | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!moreOpen) return;

    /**
     * 点击更多操作区域外时收起列表
     * @param event
     */
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !moreRef.current?.contains(event.target)) {
        setMoreOpen(false);
      }
    };

    /**
     * 按 Escape 收起操作列表并将焦点返回更多按钮
     * @param event
     */
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMoreOpen(false);
      moreButtonRef.current?.focus();
    };

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [moreOpen]);

  // 签到
  const [signLoading, setSignLoading] = useState(false);
  const signToday = signCount?.today ?? false;
  const signStreak = signCount?.streak ?? 0;
  const signMonthDays = signCount?.monthDays ?? 0;

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/profile" } });
    }
  }, [authLoading, user, navigate]);

  const loadInfo = useCallback(async () => {
    if (!user) return;
    await refreshUserInfo();
  }, [refreshUserInfo, user]);

  const loadRelationCounts = useCallback(async () => {
    if (!user) return;
    try {
      setRelationCounts(await followService.counter(user.id));
    } catch {
      setRelationCounts(null);
    }
  }, [user]);

  const loadMyWorks = useCallback(async (isCurrent: () => boolean) => {
    setWorksLoading(true);
    try {
      const data = await workService.ofMe(1, workFilter || undefined);
      if (!isCurrent()) return;
      // 后端 /works/of/me 不过滤状态，回收站里的（status=2）在前端过滤掉
      setWorks((data ?? []).filter(b => b.status !== 2));
    } catch (err) {
      if (isCurrent()) {
        setWorks([]);
        toast.error(err instanceof Error ? err.message : "加载作品失败");
      }
    } finally {
      if (isCurrent()) setWorksLoading(false);
    }
  }, [toast, workFilter]);

  const handleSign = async () => {
    if (signLoading || signToday) return;
    setSignLoading(true);
    try {
      await userService.sign();
      const data = await refreshSignCount(true);
      toast.success(`签到成功，已连续签到 ${data?.streak ?? 1} 天`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "签到失败");
    } finally {
      setSignLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    void loadInfo();
    void loadRelationCounts();
    void refreshSignCount();
  }, [user, loadInfo, loadRelationCounts, refreshSignCount]);

  useEffect(() => {
    if (!user) return;
    let current = true;
    void loadMyWorks(() => current);
    return () => { current = false; };
  }, [user, loadMyWorks]);

  // 关注动态：clear 时重置滚动分页参数（对应 hmdp 前端 queryWorksOfFollow 逻辑）
  const feedLoadingRef = useRef(false);

  const loadFeed = useCallback(
    async (clear = false) => {
      if (!user) return;
      // ref 同步防重：避免同一帧内多次滚动事件重复发请求
      if (feedLoadingRef.current) return;
      feedLoadingRef.current = true;
      setFeedLoading(true);
      try {
        const offset = clear ? 0 : feedOffset;
        const lastId = clear ? Date.now() + 1 : feedLastId || Date.now() + 1;
        const data = await workService.ofFollow({ offset, lastId });
        if (!data || !data.list || data.list.length === 0) {
          if (clear) setFeed([]);
          setFeedFinished(true);
        } else {
          setFeed(prev => (clear ? data.list : [...prev, ...data.list]));
          setFeedOffset(data.offset ?? 0);
          setFeedLastId(data.minTime ?? 0);
          setFeedFinished(false);
        }
      } catch (err) {
        // 加载失败也要停止触底重试，否则短页面会随滚动事件反复请求
        setFeedFinished(true);
        toast.error(err instanceof Error ? err.message : "加载关注动态失败");
      } finally {
        feedLoadingRef.current = false;
        setFeedLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, feedOffset, feedLastId, toast]
  );

  const favoriteLoadingRef = useRef(false);
  const loadFavorites = useCallback(
    async (clear = false) => {
      if (!user || favoriteLoadingRef.current) return;
      favoriteLoadingRef.current = true;
      setFavoriteLoading(true);
      try {
        if (clear) favoriteRepairPageRef.current = null;
        const repairPage = clear ? null : favoriteRepairPageRef.current;
        const page = clear ? 1 : repairPage ?? favoritePage;
        const data = await workService.myFavorites(page);
        const items = data?.items ?? [];
        setFavoriteWorks(prev => {
          const base = clear ? [] : prev;
          const seen = new Set(base.map(work => work.id));
          return [...base, ...items.filter(work => !seen.has(work.id))];
        });
        setFavoritePage((data?.page ?? page) + 1);
        setFavoriteHasMore(Boolean(data?.hasMore));
        setFavoriteLoaded(true);
        if (repairPage !== null) favoriteRepairPageRef.current = null;
      } catch (err) {
        setFavoriteLoaded(true);
        setFavoriteHasMore(false);
        toast.error(err instanceof Error ? err.message : "加载收藏失败");
      } finally {
        favoriteLoadingRef.current = false;
        setFavoriteLoading(false);
      }
    },
    [user, favoritePage, toast]
  );

  const loadProductFavorites = useCallback(async (clear = false) => {
    if (!user || productFavoriteLoadingRef.current) return;
    productFavoriteLoadingRef.current = true;
    setProductFavoriteLoading(true);
    try {
      if (clear) productFavoriteRepairPageRef.current = null;
      const repairPage = clear ? null : productFavoriteRepairPageRef.current;
      const targetPage = clear ? 1 : repairPage ?? productFavoritePage;
      const data = await productService.myFavorites(targetPage);
      const items = data?.items ?? [];
      setFavoriteProducts(previous => {
        const base = clear ? [] : previous;
        const seen = new Set(base.map(item => item.id));
        return [...base, ...items.filter(item => !seen.has(item.id))];
      });
      setProductFavoritePage((data?.page ?? targetPage) + 1);
      setProductFavoriteHasMore(Boolean(data?.hasMore));
      setProductFavoriteLoaded(true);
      if (repairPage !== null) productFavoriteRepairPageRef.current = null;
    } catch (error) {
      setProductFavoriteLoaded(true);
      setProductFavoriteHasMore(false);
      toast.error(error instanceof Error ? error.message : "加载商品收藏失败");
    } finally {
      productFavoriteLoadingRef.current = false;
      setProductFavoriteLoading(false);
    }
  }, [user, productFavoritePage, toast]);

  useEffect(() => {
    if (activeTab === "follow" && feed.length === 0) {
      void loadFeed(true);
    }
    if (activeTab === "favorites" && !favoriteLoaded) {
      void loadFavorites(true);
    }
    if (activeTab === "productFavorites" && !productFavoriteLoaded) {
      void loadProductFavorites(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useInfiniteScroll(null, () => {
    if (activeTab === "follow") void loadFeed(false);
    if (activeTab === "favorites") void loadFavorites(false);
    if (activeTab === "productFavorites") void loadProductFavorites(false);
  }, {
    disabled:
      activeTab === "works" ||
      (activeTab === "follow"
        ? feedLoading || feedFinished
        : activeTab === "favorites"
          ? favoriteLoading || !favoriteLoaded || !favoriteHasMore
          : productFavoriteLoading || !productFavoriteLoaded || !productFavoriteHasMore)
  });

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      toast.success("已退出登录");
      navigate("/", { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "退出失败");
    } finally {
      setLoggingOut(false);
    }
  };

  const updateFeedWork = (id: number, patch: Partial<Work>) => {
    setFeed(prev => prev.map(b => (b.id === id ? { ...b, ...patch } : b)));
  };

  const updateFavoriteWork = (id: number, patch: Partial<Work>) => {
    if (patch.faved === false) {
      // 当前卡片保留到用户刷新；同时标记分页需要修复，避免后端列表收缩后 OFFSET 漏读一条。
      favoriteRepairPageRef.current = Math.max(1, favoritePage - 1);
      setFavoriteWorks(prev => prev.map(work => (work.id === id ? { ...work, ...patch } : work)));
      return;
    }
    setFavoriteWorks(prev => prev.map(b => (b.id === id ? { ...b, ...patch } : b)));
  };

  const updateFavoriteProduct = (id: number, patch: Partial<Product>) => {
    if (patch.faved === false) {
      // 与博客收藏一致：保留当前卡片，下次触底补读最后一页，刷新后才消失。
      productFavoriteRepairPageRef.current = Math.max(1, productFavoritePage - 1);
    }
    setFavoriteProducts(previous => previous.map(item => item.id === id ? { ...item, ...patch } : item));
  };

  if (authLoading || !user) {
    return null;
  }

  const stats = [
    { label: "粉丝", value: relationCounts?.fans ?? 0, icon: <UserIcon size={15} />, tint: styles.statCyan, path: `/user/${user.id}/followers` },
    { label: "关注", value: relationCounts?.followee ?? 0, icon: <AddIcon size={15} />, tint: styles.statGreen, path: `/user/${user.id}/following` },
    { label: "积分", value: info?.credits ?? 0, icon: <StarIcon size={15} />, tint: styles.statSky, path: null }
  ];

  const header = (
    <PageHeader
      title="个人主页"
      subtitle={formatDate(new Date())}
      right={
        <div
          ref={moreRef}
          className={styles.more}
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMoreOpen(false);
          }}
        >
          <button
            ref={moreButtonRef}
            type="button"
            className={styles.moreButton}
            aria-expanded={moreOpen}
            aria-controls="profile-more-actions"
            onClick={() => setMoreOpen(open => !open)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
            更多
          </button>
          {moreOpen ? (
            <div id="profile-more-actions" className={styles.morePanel}>
              <button type="button" className={styles.moreItem} onClick={() => { setMoreOpen(false); navigate("/profile/edit"); }}>
                <EditIcon size={17} /> 编辑资料
              </button>
              <button type="button" className={styles.moreItem} onClick={() => { setMoreOpen(false); navigate("/profile/recycle-bin"); }}>
                <ClockIcon size={17} /> 回收站
              </button>
              <button type="button" className={styles.moreItem} onClick={() => { setMoreOpen(false); navigate("/merchant"); }}>
                <LocationIcon size={17} /> {(user.role === 1 || user.role === 9) ? "我的商铺" : "商铺申请"}
              </button>
              {user.role === 9 ? (
                <button type="button" className={styles.moreItem} onClick={() => { setMoreOpen(false); navigate("/admin"); }}>
                  <UserIcon size={17} /> 管理后台
                </button>
              ) : null}
              <div className={styles.moreDivider} />
              <button type="button" className={`${styles.moreItem} ${styles.logoutItem}`} onClick={() => void handleLogout()} disabled={loggingOut}>
                <LogoutIcon size={17} /> {loggingOut ? "退出中..." : "退出登录"}
              </button>
            </div>
          ) : null}
        </div>
      }
    />
  );
  const visibleFeed = activeTab === "follow" ? feed : favoriteWorks;
  const visibleFeedLoading = activeTab === "follow" ? feedLoading : favoriteLoading || !favoriteLoaded;
  const visibleFeedFinished = activeTab === "follow" ? feedFinished : favoriteLoaded && !favoriteHasMore;

  return (
    <AppLayout variant="cardless" header={header}>
      <section className={styles.profileCard}>
        <div className={styles.profileTop}>
          <Avatar src={user.avatar} name={user.nickName} size={84} />
          <div className={styles.profileInfo}>
            <h2 className={styles.nickName}>{user.nickName}</h2>
            <span className={styles.city}>{info?.school || "杭州"}</span>
            <p className={styles.introduce}>{info?.bio || "添加个人简介，让大家更好的认识你"}</p>
          </div>
        </div>
        <div className={styles.stats}>
          {stats.map(stat => {
            const content = (
              <>
                <span className={`${styles.statIcon} ${stat.tint}`}>{stat.icon}</span>
                <b>{stat.value}</b>
                <span>{stat.label}</span>
              </>
            );
            return stat.path ? (
              <button key={stat.label} type="button" className={`${styles.statBox} ${styles.statLink}`} onClick={() => navigate(stat.path)}>
                {content}
              </button>
            ) : (
              <div key={stat.label} className={styles.statBox}>{content}</div>
            );
          })}
        </div>
      </section>

      <section className={styles.signCard}>
        <div className={styles.signInfo}>
          <div className={styles.signStat}>
            <b className={styles.signDays}>{signStreak}</b>
            <span className={styles.signLabel}>本月连续签到</span>
          </div>
          <div className={styles.signDivider} />
          <div className={styles.signStat}>
            <b className={styles.signDays}>{signMonthDays}</b>
            <span className={styles.signLabel}>本月已签天数</span>
          </div>
        </div>
        <div className={styles.signRight}>
          <button
            type="button"
            className={signToday ? `${styles.signBtn} ${styles.signBtnDone}` : styles.signBtn}
            onClick={() => void handleSign()}
            disabled={signLoading || signToday}
          >
            {signLoading ? "签到中..." : signToday ? "今日已签到" : "签到"}
          </button>
          <span className={styles.signTip}>
            {signToday ? "每日签到，积少成多" : signStreak > 0 ? "今日还未签到，别断签哦" : "每日签到，积少成多"}
          </span>
        </div>
      </section>

      <section className={styles.contentCard}>
        <div className={styles.tabs}>
          <button
            type="button"
            className={activeTab === "works" ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setActiveTab("works")}
          >
            作品
          </button>
          <button
            type="button"
            className={activeTab === "follow" ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setActiveTab("follow")}
          >
            关注动态
          </button>
          <button
            type="button"
            className={activeTab === "favorites" ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setActiveTab("favorites")}
          >
            收藏作品
          </button>
          <button
            type="button"
            className={activeTab === "productFavorites" ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setActiveTab("productFavorites")}
          >
            收藏商品
          </button>
          {activeTab !== "works" ? (
            <button
              type="button"
              className={styles.refreshBtn}
              onClick={() => activeTab === "follow"
                ? void loadFeed(true)
                : activeTab === "favorites"
                  ? void loadFavorites(true)
                  : void loadProductFavorites(true)}
              title="刷新"
              disabled={activeTab === "follow"
                ? feedLoading
                : activeTab === "favorites"
                  ? favoriteLoading
                  : productFavoriteLoading}
            >
              <RefreshIcon size={15} />
            </button>
          ) : null}
        </div>

        {activeTab === "works" ? <WorkTypeFilter value={workFilter} onChange={setWorkFilter} className={styles.workFilter} /> : null}
        {activeTab === "works" ? (
          worksLoading ? (
            <div className={styles.tip}>加载中…</div>
          ) : works.length === 0 ? (
            <EmptyState
              icon={<EditIcon size={26} />}
              title="还没有发布作品"
              description="记录一次探店，分享给更多人"
              action={
                <button type="button" className={styles.goBtn} onClick={() => navigate("/works/new")}>
                  去发作品
                </button>
              }
            />
          ) : (
            <div className={styles.workList}>
              {works.map(work => (
                <div key={work.id} className={styles.workRow}>
                <button
                  type="button"
                  className={styles.workMain}
                  onClick={() => navigate(`/works/${work.id}`)}
                  >
                    <div className={styles.workThumb}>
                      <WorkCover work={work} showVideoBadge={false} />
                    </div>
                    <div className={styles.workBody}>
                      <span className={styles.workTitleRow}>
                        <b className={styles.workTitle}>{work.title}</b>
                        {work.status !== 1 ? <span className={styles.draftBadge}>{work.status === 3 ? "待审核" : work.status === 4 ? "审核未通过" : "草稿"}</span> : null}
                      </span>
                      <span className={styles.workMeta}>
                        <LikeIcon size={12} /> {work.liked}
                        <StarIcon size={12} /> {work.favorites}
                        <ChatIcon size={12} /> {work.comments}
                        <i>{formatDate(work.createTime)}</i>
                      </span>
                    </div>
                  </button>
                  <div className={styles.workActions}>
                    <button
                      type="button"
                      className={styles.workEdit}
                      onClick={() => navigate(`/works/new?id=${work.id}`)}
                      aria-label={`编辑作品：${work.title || "未命名作品"}`}
                      title="继续编辑"
                    >
                      编辑
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : activeTab === "productFavorites" ? (
          favoriteProducts.length === 0 && !productFavoriteLoading && productFavoriteLoaded ? (
            <EmptyState
              icon={<StarIcon size={26} />}
              title="还没有收藏商品"
              description="去雀探发现喜欢的商品吧"
              action={<button type="button" className={styles.goBtn} onClick={() => navigate("/shops")}>去雀探逛逛</button>}
            />
          ) : (
            <div className={styles.feedList}>
              {favoriteProducts.map(product => (
                <article key={product.id} className={styles.feedCard}>
                  <button type="button" className={styles.feedImg} onClick={() => navigate(`/product/${product.id}`)}>
                    <Thumb src={(product.images || "").split(",")[0]} alt={product.name} kind="shop" />
                  </button>
                  <div className={styles.feedBody}>
                    <div className={styles.feedTitle}>{product.name}</div>
                    <div className={styles.feedFoot}>
                      <span className={styles.feedAuthor}>
                        <Avatar src={product.creatorIcon} name={product.creatorName} size={24} />
                        <span>{product.shopName || product.creatorName || `商家${product.createdBy ?? ""}`}</span>
                      </span>
                      <div className={styles.feedActions}>
                        <ProductFavoriteButton
                          productId={product.id}
                          favorites={product.favorites}
                          faved={product.faved}
                          onChanged={patch => updateFavoriteProduct(product.id, patch)}
                        />
                      </div>
                    </div>
                  </div>
                </article>
              ))}
              <div className={styles.tip}>
                {productFavoriteLoading
                  ? "加载中…"
                  : productFavoriteLoaded && !productFavoriteHasMore
                    ? "— 已经到底啦 —"
                    : ""}
              </div>
            </div>
          )
        ) : visibleFeed.length === 0 && !visibleFeedLoading ? (
          <EmptyState
            icon={activeTab === "follow" ? <UserIcon size={26} /> : <StarIcon size={26} />}
            title={activeTab === "follow" ? "还没有关注动态" : "还没有收藏作品"}
            description={activeTab === "follow" ? "去热门作品看看，关注感兴趣的作者吧" : "看到喜欢的作品就收藏起来吧"}
            action={
              <button type="button" className={styles.goBtn} onClick={() => navigate("/")}>
                去首页逛逛
              </button>
            }
          />
        ) : (
          <div className={styles.feedList}>
            {visibleFeed.map(work => (
              <article key={work.id} className={styles.feedCard}>
                <button
                  type="button"
                  className={styles.feedImg}
                  onClick={() => navigate(`/works/${work.id}`)}
                >
                  <WorkCover work={work} />
                </button>
                <div className={styles.feedBody}>
                  <div className={styles.feedTitle}>{work.title}</div>
                  <div className={styles.feedFoot}>
                    <button type="button" className={styles.feedAuthor} onClick={() => navigate(`/user/${work.userId}`)}>
                      <Avatar src={work.icon} name={work.name} size={24} />
                      <span>{work.name || `用户${work.userId}`}</span>
                    </button>
                    <div className={styles.feedActions}>
                      <LikeButton
                        workId={work.id}
                        liked={work.liked}
                        isLike={work.isLike}
                        onChanged={patch => activeTab === "follow"
                          ? updateFeedWork(work.id, patch)
                          : updateFavoriteWork(work.id, patch)}
                      />
                      <FavoriteButton
                        workId={work.id}
                        favorites={work.favorites}
                        faved={work.faved}
                        onChanged={patch => activeTab === "follow"
                          ? updateFeedWork(work.id, patch)
                          : updateFavoriteWork(work.id, patch)}
                      />
                    </div>
                  </div>
                </div>
            </article>
            ))}
            <div className={styles.tip}>{visibleFeedLoading ? "加载中…" : visibleFeedFinished ? "— 已经到底啦 —" : ""}</div>
          </div>
        )}
      </section>
    </AppLayout>
  );
};

export default ProfilePage;
