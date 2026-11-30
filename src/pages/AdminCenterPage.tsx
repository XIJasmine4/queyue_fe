import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { adminService } from "@/services/adminService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { formatDateTime, formatPrice } from "@/utils/format";
import { LocationIcon, RefreshIcon, TicketIcon } from "@/components/icons/Icon";
import type { ProductApplication, ShopApplication } from "@/types";
import styles from "./AdminCenterPage.module.css";

type TabKey = "shop" | "product";

const auditStatusText = (status: number) =>
  status === 1 ? "已通过" : status === 2 ? "已拒绝" : "待审核";

const AdminCenterPage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<TabKey>("shop");
  const [filter, setFilter] = useState<number | undefined>(0);
  const [applyFilter, setApplyFilter] = useState<number | undefined>(undefined);
  const [shopApps, setShopApps] = useState<ShopApplication[]>([]);
  const [productApps, setProductApps] = useState<ProductApplication[]>([]);
  const [current, setCurrent] = useState(1);
  const [loading, setLoading] = useState(false);
  const [finished, setFinished] = useState(false);

  const [auditId, setAuditId] = useState<number | null>(null);
  const [mode, setMode] = useState<"approve" | "reject">("approve");
  const [reason, setReason] = useState("");
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const [acting, setActing] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/admin" } });
    }
  }, [authLoading, user, navigate]);

  const loadPage = useCallback(
    async (page: number, statusFilter: number | undefined, reset: boolean) => {
      setLoading(true);
      try {
        let data: unknown[] = [];
        if (activeTab === "shop") {
          data = (await adminService.shopApplications(applyFilter, statusFilter, page, 20)) ?? [];
          setShopApps(prev => (reset ? data as ShopApplication[] : [...prev, ...(data as ShopApplication[])]));
        } else {
          data = (await adminService.productApplications(statusFilter, page, 20)) ?? [];
          setProductApps(prev => (reset ? data as ProductApplication[] : [...prev, ...(data as ProductApplication[])]));
        }
        setFinished(data.length < 20);
        setCurrent(page);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "加载申请失败");
      } finally {
        setLoading(false);
      }
    },
    [activeTab, applyFilter, toast]
  );

  useEffect(() => {
    setCurrent(1);
    setFinished(false);
    void loadPage(1, filter, true);
  }, [activeTab, filter, applyFilter, loadPage]);

  const loadMore = () => {
    if (loading || finished) return;
    void loadPage(current + 1, filter, false);
  };

  const handleRefresh = () => {
    setAuditId(null);
    setCurrent(1);
    setFinished(false);
    void loadPage(1, filter, true);
  };

  const closeAudit = () => {
    setAuditId(null);
    setMode("approve");
    setReason("");
    setX("");
    setY("");
  };

  const startAudit = (id: number, nextMode: "approve" | "reject") => {
    setAuditId(id);
    setMode(nextMode);
    setReason("");
    setX("");
    setY("");
  };

  const submitAudit = async () => {
    if (auditId == null) return;
    if (mode === "reject" && !reason.trim()) {
      toast.error("拒绝时必须填写原因");
      return;
    }
    const auditApp = shopApps.find(a => a.id === auditId) ?? null;
    const isModify = (auditApp?.applyType ?? 0) === 1;
    if (activeTab === "shop" && mode === "approve" && !isModify) {
      if (!x.trim() || !y.trim()) {
        toast.error("审核通过时必须补齐经纬度");
        return;
      }
      const xNum = parseFloat(x);
      const yNum = parseFloat(y);
      if (Number.isNaN(xNum) || xNum < -180 || xNum > 180) {
        toast.error("经度必须在 -180 ~ 180 之间");
        return;
      }
      if (Number.isNaN(yNum) || yNum < -90 || yNum > 90) {
        toast.error("纬度必须在 -90 ~ 90 之间");
        return;
      }
    }
    setActing(true);
    try {
      if (activeTab === "shop") {
        await adminService.auditShopApplication(auditId, {
          approved: mode === "approve",
          x: mode === "approve" && x.trim() ? parseFloat(x) : null,
          y: mode === "approve" && y.trim() ? parseFloat(y) : null,
          reason: reason.trim() || undefined
        });
      } else {
        await adminService.auditProductApplication(auditId, {
          approved: mode === "approve",
          reason: reason.trim() || undefined
        });
      }
      toast.success(mode === "approve" ? "已通过审核，正式记录已生成" : "已拒绝该申请");
      closeAudit();
      void loadPage(1, filter, true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "审核失败");
    } finally {
      setActing(false);
    }
  };

  if (authLoading || !user) {
    return null;
  }

  const role = user.role ?? 0;
  if (role !== 9) {
    return (
      <AppLayout variant="cardless" header={<PageHeader title="管理后台" back />}>
        <EmptyState icon={<LocationIcon size={28} />} title="仅管理员可访问" description="需要管理员角色（role=9）才能进入审核后台" />
      </AppLayout>
    );
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: "shop", label: "商铺审核" },
    { key: "product", label: "商品审核" }
  ];

  const filterOptions: { value: number | undefined; label: string }[] = [
    { value: 0, label: "待审核" },
    { value: 1, label: "已通过" },
    { value: 2, label: "已拒绝" },
    { value: undefined, label: "全部" }
  ];

  const applyTypeOptions: { value: number | undefined; label: string }[] = [
    { value: undefined, label: "全部申请" },
    { value: 0, label: "新建申请" },
    { value: 1, label: "修改申请" }
  ];

  const currentList: ShopApplication[] | ProductApplication[] =
    activeTab === "shop" ? shopApps : productApps;

  const auditApp = shopApps.find(a => a.id === auditId) ?? null;

  const renderShopRow = (app: ShopApplication) => (
    <div key={app.id} className={styles.row}>
      <div className={styles.rowBody}>
        <b>{app.name}</b>
        <span className={styles.muted}>
          {app.applyType === 1 ? `修改申请 · 目标店铺 id：${app.targetShopId ?? "-"}` : "新建申请"}
        </span>
        <span>
          申请人 id：{app.applicantUserId} · 类型 id：{app.typeId}
        </span>
        <span>{app.address}</span>
        <span className={styles.muted}>
          提交于 {formatDateTime(app.createTime)} · 均价 ￥{app.avgPrice ?? 0} · 营业 {app.openHours || "未填"}
        </span>
        {app.approvedShopId ? <span className={styles.ok}>正式店铺 id：{app.approvedShopId}</span> : null}
        {app.auditStatus === 2 && app.rejectReason ? <span className={styles.reject}>拒绝原因：{app.rejectReason}</span> : null}
      </div>
      <div className={styles.rowSide}>
        <span className={`${styles.badge} ${app.auditStatus === 1 ? styles.badgeOk : app.auditStatus === 2 ? styles.badgeReject : styles.badgePending}`}>
          {auditStatusText(app.auditStatus)}
        </span>
        {app.auditStatus === 0 ? (
          <>
            <button type="button" className={styles.okBtn} onClick={() => startAudit(app.id, "approve")}>
              通过
            </button>
            <button type="button" className={styles.rejectBtn} onClick={() => startAudit(app.id, "reject")}>
              拒绝
            </button>
          </>
        ) : null}
      </div>
    </div>
  );

  const renderProductRow = (app: ProductApplication) => (
    <div key={app.id} className={styles.row}>
      <div className={styles.rowBody}>
        <b>{app.name}</b>
        <span>
          店铺 id：{app.shopId} · 申请人 id：{app.applicantUserId}
        </span>
        <span>
          ￥{formatPrice(app.price)} · 库存 {app.stock} · {app.description || "无描述"}
        </span>
        <span className={styles.muted}>提交于 {formatDateTime(app.createTime)}</span>
        {app.approvedProductId ? <span className={styles.ok}>正式商品 id：{app.approvedProductId}</span> : null}
        {app.auditStatus === 2 && app.rejectReason ? <span className={styles.reject}>拒绝原因：{app.rejectReason}</span> : null}
      </div>
      <div className={styles.rowSide}>
        <span className={`${styles.badge} ${app.auditStatus === 1 ? styles.badgeOk : app.auditStatus === 2 ? styles.badgeReject : styles.badgePending}`}>
          {auditStatusText(app.auditStatus)}
        </span>
        {app.auditStatus === 0 ? (
          <>
            <button type="button" className={styles.okBtn} onClick={() => startAudit(app.id, "approve")}>
              通过
            </button>
            <button type="button" className={styles.rejectBtn} onClick={() => startAudit(app.id, "reject")}>
              拒绝
            </button>
          </>
        ) : null}
      </div>
    </div>
  );

  const header = (
    <PageHeader
      title="管理后台"
      subtitle="商铺与商品申请审核"
      right={
        <button type="button" className={styles.refreshBtn} onClick={handleRefresh} title="刷新">
          <RefreshIcon size={16} />
        </button>
      }
    />
  );

  return (
    <AppLayout variant="cardless" header={header}>
      <button type="button" className={styles.tab} onClick={() => navigate("/admin/works")}>作品审核</button>
      <section className={styles.tabs}>
        {tabs.map(tab => (
          <button
            key={tab.key}
            type="button"
            className={activeTab === tab.key ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => {
              setActiveTab(tab.key);
              setAuditId(null);
            }}
          >
            {tab.label}
          </button>
        ))}
      </section>

      <section className={styles.filters}>
        {activeTab === "shop" ? (
          <div className={styles.filterRow}>
            {applyTypeOptions.map(option => (
              <button
                key={option.value ?? "all-type"}
                type="button"
                className={applyFilter === option.value ? `${styles.filter} ${styles.filterActive}` : styles.filter}
                onClick={() => setApplyFilter(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className={styles.filterRow}>
          {filterOptions.map(option => (
            <button
              key={option.value ?? "all"}
              type="button"
              className={filter === option.value ? `${styles.filter} ${styles.filterActive}` : styles.filter}
              onClick={() => setFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      {auditId != null ? (
        <section className={styles.auditBox}>
          <b className={styles.auditTitle}>{mode === "approve" ? "通过审核" : "拒绝申请"}</b>
          {activeTab === "shop" && mode === "approve" && (auditApp?.applyType ?? 0) !== 1 ? (
            <>
              <label className={styles.auditField}>
                <span>经度 x（-180 ~ 180，必填）</span>
                <input
                  type="number"
                  step="0.0000001"
                  value={x}
                  placeholder="例如：121.5012345"
                  onChange={e => setX(e.target.value)}
                />
              </label>
              <label className={styles.auditField}>
                <span>纬度 y（-90 ~ 90，必填）</span>
                <input
                  type="number"
                  step="0.0000001"
                  value={y}
                  placeholder="例如：31.2356789"
                  onChange={e => setY(e.target.value)}
                />
              </label>
            </>
          ) : activeTab === "shop" && mode === "approve" ? (
            <span className={styles.muted}>修改申请：坐标将沿用店铺现有位置，如无需调整可留空</span>
          ) : null}
          <label className={styles.auditField}>
            <span>{mode === "reject" ? "拒绝原因（必填）" : "备注（可选）"}</span>
            <textarea
              value={reason}
              maxLength={512}
              rows={3}
              placeholder={mode === "reject" ? "例如：门店地址无法核验" : ""}
              onChange={e => setReason(e.target.value)}
            />
          </label>
          <div className={styles.auditActions}>
            <button type="button" className={styles.okBtn} onClick={() => void submitAudit()} disabled={acting}>
              {acting ? "提交中..." : mode === "approve" ? "确认通过" : "确认拒绝"}
            </button>
            <button type="button" className={styles.ghostBtn} onClick={closeAudit}>
              取消
            </button>
          </div>
        </section>
      ) : null}

      <section className={styles.list}>
        {currentList.length === 0 && !loading ? (
          <EmptyState
            icon={activeTab === "shop" ? <LocationIcon size={28} /> : <TicketIcon size={28} />}
            title={filter === 0 ? "暂无待审核申请" : "暂无申请"}
            description={filter === 0 ? "所有申请都已处理完毕" : "换个筛选条件试试"}
          />
        ) : (
          <>
            {currentList.map(item =>
              activeTab === "shop" ? renderShopRow(item as ShopApplication) : renderProductRow(item as ProductApplication)
            )}
            <div className={styles.moreRow}>
              {loading ? <span className={styles.muted}>加载中…</span> : null}
              {!finished && !loading ? (
                <button type="button" className={styles.ghostBtn} onClick={loadMore}>
                  加载更多
                </button>
              ) : null}
              {finished && currentList.length > 0 ? <span className={styles.muted}>— 已经到底啦 —</span> : null}
            </div>
          </>
        )}
      </section>
    </AppLayout>
  );
};

export default AdminCenterPage;
