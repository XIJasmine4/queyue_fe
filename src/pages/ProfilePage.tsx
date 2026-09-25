import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import Avatar from "@/components/common/Avatar";
import Thumb from "@/components/common/Thumb";
import LikeButton from "@/components/common/LikeButton";
import FavoriteButton from "@/components/common/FavoriteButton";
import ProductFavoriteButton from "@/components/common/ProductFavoriteButton";
import EmptyState from "@/components/common/EmptyState";
import { blogService } from "@/services/blogService";
import { productService } from "@/services/productService";
import { userService } from "@/services/userService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { formatDate } from "@/utils/format";
import { AddIcon, ChatIcon, ClockIcon, CloseIcon, EditIcon, LikeIcon, LocationIcon, LogoutIcon, RefreshIcon, StarIcon, UserIcon } from "@/components/icons/Icon";
import type { Blog, Product, SignCount, UserInfo } from "@/types";
import styles from "./ProfilePage.module.css";

type TabKey = "blogs" | "follow" | "favorites" | "productFavorites";

const ProfilePage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<TabKey>("blogs");
  const [info, setInfo] = useState<UserInfo | null>(null);

  // 我的笔记
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [blogsLoading, setBlogsLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingBlogId, setEditingBlogId] = useState<number | null>(null);

  // 关注动态（滚动分页）
  const [feed, setFeed] = useState<Blog[]>([]);
  const [feedOffset, setFeedOffset] = useState(0);
  const [feedLastId, setFeedLastId] = useState(0);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedFinished, setFeedFinished] = useState(false);

  // 我的收藏（普通页码分页）
  const [favoriteBlogs, setFavoriteBlogs] = useState<Blog[]>([]);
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
  const [signToday, setSignToday] = useState(false);
  const [signStreak, setSignStreak] = useState(0);
  const [signMonthDays, setSignMonthDays] = useState(0);
  const [signLoading, setSignLoading] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/profile" } });
    }
  }, [authLoading, user, navigate]);

  const loadInfo = useCallback(async () => {
    if (!user) return;
    try {
      const data = await userService.info(user.id);
      setInfo(data);
    } catch {
      setInfo(null);
    }
  }, [user]);

  const loadMyBlogs = useCallback(async () => {
    setBlogsLoading(true);
    try {
      const data = await blogService.ofMe(1);
      // 后端 /blog/of/me 不过滤状态，回收站里的（status=2）在前端过滤掉
      setBlogs((data ?? []).filter(b => b.status !== 2));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载笔记失败");
    } finally {
      setBlogsLoading(false);
    }
  }, [toast]);

  /** 删除笔记：调后端软删除接口（进回收站，7天内可恢复） */
  const handleDeleteBlog = async (blog: Blog) => {
    if (deletingId !== null) return;
    const label = blog.status === 0 ? "草稿" : "笔记";
    if (!window.confirm(`确定删除这篇${label}吗？删除后进入回收站，7天内可恢复`)) return;
    setDeletingId(blog.id);
    try {
      await blogService.remove(blog.id);
      setBlogs(prev => prev.filter(b => b.id !== blog.id));
      toast.success("已移入回收站");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeletingId(null);
    }
  };

  // 签到状态（today=今日是否已签；streak=连续天数，今日未签时为截至昨天；monthDays=本月累计已签）
  const loadSignCount = useCallback(async () => {
    if (!user) return;
    try {
      const data = await userService.signCount();
      setSignToday(data?.today ?? false);
      setSignStreak(data?.streak ?? 0);
      setSignMonthDays(data?.monthDays ?? 0);
    } catch {
      setSignToday(false);
      setSignStreak(0);
      setSignMonthDays(0);
    }
  }, [user]);

  const handleSign = async () => {
    if (signLoading || signToday) return;
    setSignLoading(true);
    try {
      await userService.sign();
      const data = await userService.signCount();
      setSignToday(data?.today ?? true);
      setSignStreak(data?.streak ?? 1);
      setSignMonthDays(data?.monthDays ?? 1);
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
    void loadMyBlogs();
    void loadSignCount();
  }, [user, loadInfo, loadMyBlogs, loadSignCount]);

  // 关注动态：clear 时重置滚动分页参数（对应 hmdp 前端 queryBlogsOfFollow 逻辑）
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
        const data = await blogService.ofFollow({ offset, lastId });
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
        const data = await blogService.myFavorites(page);
        const items = data?.items ?? [];
        setFavoriteBlogs(prev => {
          const base = clear ? [] : prev;
          const seen = new Set(base.map(blog => blog.id));
          return [...base, ...items.filter(blog => !seen.has(blog.id))];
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
      activeTab === "blogs" ||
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

  const updateFeedBlog = (id: number, patch: Partial<Blog>) => {
    setFeed(prev => prev.map(b => (b.id === id ? { ...b, ...patch } : b)));
  };

  const updateFavoriteBlog = (id: number, patch: Partial<Blog>) => {
    if (patch.faved === false) {
      // 当前卡片保留到用户刷新；同时标记分页需要修复，避免后端列表收缩后 OFFSET 漏读一条。
      favoriteRepairPageRef.current = Math.max(1, favoritePage - 1);
      setFavoriteBlogs(prev => prev.map(blog => (blog.id === id ? { ...blog, ...patch } : blog)));
      return;
    }
    setFavoriteBlogs(prev => prev.map(b => (b.id === id ? { ...b, ...patch } : b)));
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
    { label: "粉丝", value: info?.fans ?? 0, icon: <UserIcon size={15} />, tint: styles.statCyan },
    { label: "关注", value: info?.followee ?? 0, icon: <AddIcon size={15} />, tint: styles.statGreen },
    { label: "积分", value: info?.credits ?? 0, icon: <StarIcon size={15} />, tint: styles.statSky }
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
  const visibleFeed = activeTab === "follow" ? feed : favoriteBlogs;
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
          {stats.map(stat => (
            <div key={stat.label} className={styles.statBox}>
              <span className={`${styles.statIcon} ${stat.tint}`}>{stat.icon}</span>
              <b>{stat.value}</b>
              <span>{stat.label}</span>
            </div>
          ))}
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
            className={activeTab === "blogs" ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setActiveTab("blogs")}
          >
            笔记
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
            收藏笔记
          </button>
          <button
            type="button"
            className={activeTab === "productFavorites" ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setActiveTab("productFavorites")}
          >
            收藏商品
          </button>
          {activeTab !== "blogs" ? (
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

        {activeTab === "blogs" ? (
          blogsLoading ? (
            <div className={styles.tip}>加载中…</div>
          ) : blogs.length === 0 ? (
            <EmptyState
              icon={<EditIcon size={26} />}
              title="还没有发布笔记"
              description="记录一次探店，分享给更多人"
              action={
                <button type="button" className={styles.goBtn} onClick={() => navigate("/blog/new")}>
                  去发笔记
                </button>
              }
            />
          ) : (
            <div className={styles.blogList}>
              {blogs.map(blog => (
                <div key={blog.id} className={styles.blogRow}>
                  <button
                    type="button"
                    className={styles.blogMain}
                    onClick={() => navigate(blog.status === 0 ? `/blog/new?id=${blog.id}` : `/blog/${blog.id}`)}
                  >
                    <div className={styles.blogThumb}>
                      <Thumb src={blog.coverUrl || (blog.images || "").split(",")[0]} alt={blog.title} kind="blog" />
                    </div>
                    <div className={styles.blogBody}>
                      <span className={styles.blogTitleRow}>
                        <b className={styles.blogTitle}>{blog.title}</b>
                        {blog.status === 0 ? <span className={styles.draftBadge}>草稿</span> : null}
                      </span>
                      <span className={styles.blogMeta}>
                        <LikeIcon size={12} /> {blog.liked}
                        <StarIcon size={12} /> {blog.favorites}
                        <ChatIcon size={12} /> {blog.comments}
                        <i>{formatDate(blog.createTime)}</i>
                      </span>
                    </div>
                  </button>
                  <div className={styles.blogActions}>
                    {editingBlogId === blog.id ? (
                      <>
                        <button
                          type="button"
                          className={styles.blogDelete}
                          onClick={() => void handleDeleteBlog(blog)}
                          disabled={deletingId !== null}
                          aria-label="删除笔记"
                          title="删除（移入回收站）"
                        >
                          {deletingId === blog.id ? "删除中..." : "删除"}
                        </button>
                        <button
                          type="button"
                          className={styles.blogCancel}
                          onClick={() => setEditingBlogId(null)}
                          disabled={deletingId !== null}
                        >
                          取消
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className={styles.blogEdit}
                        onClick={() => setEditingBlogId(blog.id)}
                        aria-label="编辑笔记操作"
                        title="显示删除操作"
                      >
                        编辑
                      </button>
                    )}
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
            title={activeTab === "follow" ? "还没有关注动态" : "还没有收藏笔记"}
            description={activeTab === "follow" ? "去热门笔记看看，关注感兴趣的作者吧" : "看到喜欢的笔记就收藏起来吧"}
            action={
              <button type="button" className={styles.goBtn} onClick={() => navigate("/")}>
                去首页逛逛
              </button>
            }
          />
        ) : (
          <div className={styles.feedList}>
            {visibleFeed.map(blog => (
              <article key={blog.id} className={styles.feedCard}>
                <button
                  type="button"
                  className={styles.feedImg}
                  onClick={() => navigate(`/blog/${blog.id}`)}
                >
                  <Thumb src={blog.coverUrl || (blog.images || "").split(",")[0]} alt={blog.title} kind="blog" />
                </button>
                <div className={styles.feedBody}>
                  <div className={styles.feedTitle}>{blog.title}</div>
                  <div className={styles.feedFoot}>
                    <button type="button" className={styles.feedAuthor} onClick={() => navigate(`/user/${blog.userId}`)}>
                      <Avatar src={blog.icon} name={blog.name} size={24} />
                      <span>{blog.name || `用户${blog.userId}`}</span>
                    </button>
                    <div className={styles.feedActions}>
                      <LikeButton
                        blogId={blog.id}
                        liked={blog.liked}
                        isLike={blog.isLike}
                        onChanged={patch => activeTab === "follow"
                          ? updateFeedBlog(blog.id, patch)
                          : updateFavoriteBlog(blog.id, patch)}
                      />
                      <FavoriteButton
                        blogId={blog.id}
                        favorites={blog.favorites}
                        faved={blog.faved}
                        onChanged={patch => activeTab === "follow"
                          ? updateFeedBlog(blog.id, patch)
                          : updateFavoriteBlog(blog.id, patch)}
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
