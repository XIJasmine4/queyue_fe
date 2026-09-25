import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import Thumb from "@/components/common/Thumb";
import ImageUploader from "@/components/common/ImageUploader";
import type { ImageUploadValue } from "@/components/common/ImageUploader";
import { merchantService } from "@/services/merchantService";
import { shopService } from "@/services/shopService";
import { storageService } from "@/services/storageService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { formatDateTime, formatPrice } from "@/utils/format";
import { LocationIcon, RefreshIcon, TicketIcon } from "@/components/icons/Icon";
import type {
  Product,
  ProductApplication,
  Shop,
  ShopApplication,
  ShopType,
  Voucher
} from "@/types";
import styles from "./MerchantCenterPage.module.css";

type TabKey = "shop" | "product" | "voucher" | "seckill";

const auditStatusText = (status: number) =>
  status === 1 ? "已通过" : status === 2 ? "已拒绝" : "审核中";

const yuanToFen = (value: string): number => Math.round((parseFloat(value) || 0) * 100);
const fenToYuan = (value?: number | null): string =>
  value == null ? "" : String((value / 100).toFixed(2));
const padSeconds = (value: string): string =>
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00` : value;

const emptyShopForm = { name: "", typeId: 0, imageItems: [] as ImageUploadValue[], area: "", address: "", avgPrice: "", openHours: "" };
const emptyProductForm = { name: "", description: "", imageItems: [] as ImageUploadValue[], priceYuan: "", stock: "" };
const emptyVoucherForm = { title: "", subTitle: "", rules: "", payYuan: "", actualYuan: "", productId: 0 };
const emptySeckillForm = {
  title: "",
  subTitle: "",
  rules: "",
  payYuan: "",
  actualYuan: "",
  productId: 0,
  stock: "",
  beginTime: "",
  endTime: ""
};

const objectKeyFromUrl = (value: string): string => {
  try {
    return decodeURIComponent(new URL(value).pathname).replace(/^\/+/, "");
  } catch {
    return value;
  }
};

const imageItemsFromUrls = (images?: string | null): ImageUploadValue[] =>
  (images ?? "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean)
    .map(url => ({ objectKey: objectKeyFromUrl(url), url }));

const previewUrl = (putUrl: string): string => {
  const url = new URL(putUrl);
  url.search = "";
  url.hash = "";
  return url.toString();
};

const MerchantCenterPage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<TabKey>("shop");
  const [shopTypes, setShopTypes] = useState<ShopType[]>([]);
  const [shopApps, setShopApps] = useState<ShopApplication[]>([]);
  const [shopForm, setShopForm] = useState(emptyShopForm);
  const [editingShopId, setEditingShopId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [productApps, setProductApps] = useState<ProductApplication[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);

  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [voucherForm, setVoucherForm] = useState(emptyVoucherForm);
  const [productLoaded, setProductLoaded] = useState(false);
  const [voucherLoaded, setVoucherLoaded] = useState(false);

  const [seckillForm, setSeckillForm] = useState(emptySeckillForm);

  const [myShopInfo, setMyShopInfo] = useState<Shop | null>(null);
  const [editingShop, setEditingShop] = useState(false);
  const [shopEditForm, setShopEditForm] = useState({
    name: "",
    typeId: 0,
    imageItems: [] as ImageUploadValue[],
    area: "",
    address: "",
    avgPriceYuan: "",
    openHours: ""
  });

  const myShop = useMemo(
    () => shopApps.find(app => app.auditStatus === 1 && app.approvedShopId != null) ?? null,
    [shopApps]
  );
  const myShopId = myShop?.approvedShopId ?? 0;
  const onShelfProducts = useMemo(() => products.filter(p => p.status === 1), [products]);
  const pendingUpdate = useMemo(
    () => shopApps.some(a => a.applyType === 1 && a.auditStatus === 0 && a.targetShopId === myShopId),
    [shopApps, myShopId]
  );
  const visibleShopApps = useMemo(
    () => shopApps.filter(app => app.auditStatus !== 1),
    [shopApps]
  );

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/merchant" } });
    }
  }, [authLoading, user, navigate]);

  const loadShopTypes = useCallback(() => {
    shopService
      .typeList()
      .then(data => setShopTypes(data ?? []))
      .catch(() => setShopTypes([]));
  }, []);

  const loadShopApps = useCallback(async () => {
    try {
      const data = await merchantService.myShopApplications(1, 50);
      setShopApps(data ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载商铺申请失败");
    }
  }, [toast]);

  const loadProductData = useCallback(async () => {
    if (!myShopId) return;
    try {
      const [apps, list] = await Promise.all([
        merchantService.myProductApplications(myShopId, 1, 50),
        merchantService.myProducts(myShopId)
      ]);
      setProductApps(apps ?? []);
      setProducts(list ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载商品数据失败");
    }
  }, [myShopId, toast]);

  const loadVouchers = useCallback(async () => {
    if (!myShopId) return;
    try {
      const list = await merchantService.myVouchers(myShopId);
      setVouchers(list ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载优惠券失败");
    }
  }, [myShopId, toast]);

  useEffect(() => {
    loadShopTypes();
    void loadShopApps();
  }, [loadShopTypes, loadShopApps]);

  useEffect(() => {
    setProductLoaded(false);
    setVoucherLoaded(false);
  }, [myShopId]);

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab);
    if (!myShopId) return;
    const needProduct = tab === "product" || tab === "voucher" || tab === "seckill";
    const needVoucher = tab === "voucher";
    if (needProduct && !productLoaded) {
      setProductLoaded(true);
      void loadProductData();
    }
    if (needVoucher && !voucherLoaded) {
      setVoucherLoaded(true);
      void loadVouchers();
    }
  };

  const loadMyShopInfo = useCallback(async () => {
    if (!myShopId) {
      setMyShopInfo(null);
      return;
    }
    const isMerchantUser = (user?.role ?? 0) === 1 || (user?.role ?? 0) === 9;
    if (!isMerchantUser) return;
    try {
      const data = await shopService.byId(myShopId);
      setMyShopInfo(data);
    } catch {
      setMyShopInfo(null);
    }
  }, [myShopId, user]);

  useEffect(() => {
    void loadMyShopInfo();
  }, [loadMyShopInfo]);

  const handleRefresh = () => {
    loadShopTypes();
    if (activeTab === "shop") {
      void loadShopApps();
      void loadMyShopInfo();
      return;
    }
    void loadProductData();
    if (activeTab === "voucher" || activeTab === "seckill") {
      void loadVouchers();
    }
  };

  const uploadShopImage = async (file: File): Promise<ImageUploadValue> => {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const p = await storageService.presignShopImage(file.type || "image/jpeg", ext);
    await storageService.putObject(p.putUrl, file, p.headers);
    return { objectKey: p.objectKey, url: previewUrl(p.putUrl) };
  };

  const uploadProductImage = async (file: File): Promise<ImageUploadValue> => {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const p = await storageService.presignProductImage(file.type || "image/jpeg", ext);
    await storageService.putObject(p.putUrl, file, p.headers);
    return { objectKey: p.objectKey, url: previewUrl(p.putUrl) };
  };

  const openShopEdit = () => {
    if (!myShopInfo) return;
    setShopEditForm({
      name: myShopInfo.name,
      typeId: myShopInfo.typeId,
      imageItems: imageItemsFromUrls(myShopInfo.images),
      area: myShopInfo.area || "",
      address: myShopInfo.address,
      avgPriceYuan: myShopInfo.avgPrice != null ? fenToYuan(myShopInfo.avgPrice) : "",
      openHours: myShopInfo.openHours || ""
    });
    setEditingShop(true);
  };

  const saveShopEdit = async () => {
    if (!myShopId) return;
    if (!shopEditForm.name.trim() || !shopEditForm.typeId) {
      toast.error("请填写商铺名称并选择类型");
      return;
    }
    if (!shopEditForm.address.trim()) {
      toast.error("请填写商铺地址");
      return;
    }
    setSubmitting(true);
    try {
      await shopService.update(myShopId, {
        name: shopEditForm.name.trim(),
        typeId: shopEditForm.typeId,
        imageKeys: shopEditForm.imageItems.map(image => image.objectKey),
        area: shopEditForm.area.trim(),
        address: shopEditForm.address.trim(),
        avgPrice: shopEditForm.avgPriceYuan ? yuanToFen(shopEditForm.avgPriceYuan) : null,
        openHours: shopEditForm.openHours.trim()
      });
      toast.success("修改申请已提交，等待管理员审核");
      setEditingShop(false);
      setShopEditForm({
        name: "",
        typeId: 0,
        imageItems: [],
        area: "",
        address: "",
        avgPriceYuan: "",
        openHours: ""
      });
      await loadShopApps();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitShop = async () => {
    if (!shopForm.name.trim() || !shopForm.typeId) {
      toast.error("请填写商铺名称并选择类型");
      return;
    }
    if (!shopForm.address.trim()) {
      toast.error("请填写商铺地址");
      return;
    }
    setSubmitting(true);
    const payload = {
      name: shopForm.name.trim(),
      typeId: shopForm.typeId,
      imageKeys: shopForm.imageItems.map(image => image.objectKey),
      area: shopForm.area.trim(),
      address: shopForm.address.trim(),
      avgPrice: shopForm.avgPrice ? yuanToFen(shopForm.avgPrice) : null,
      openHours: shopForm.openHours.trim()
    };
    try {
      if (editingShopId != null) {
        await merchantService.updateShopApplication(editingShopId, payload);
        toast.success("申请已修改，重新进入审核");
      } else {
        await merchantService.applyShop(payload);
        toast.success("商铺申请已提交，等待管理员审核");
      }
      setShopForm(emptyShopForm);
      setEditingShopId(null);
      await loadShopApps();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditShop = (app: ShopApplication) => {
    setEditingShopId(app.id);
    setShopForm({
      name: app.name,
      typeId: app.typeId,
      imageItems: imageItemsFromUrls(app.images),
      area: app.area || "",
      address: app.address,
      avgPrice: app.avgPrice != null ? fenToYuan(app.avgPrice) : "",
      openHours: app.openHours || ""
    });
    setActiveTab("shop");
  };

  const handleSubmitProduct = async () => {
    if (!myShopId) {
      toast.error("店铺审核通过后才能发布商品");
      return;
    }
    if (!productForm.name.trim() || !productForm.priceYuan) {
      toast.error("请填写商品名称和售价");
      return;
    }
    setSubmitting(true);
    const payload = {
      name: productForm.name.trim(),
      description: productForm.description.trim(),
      imageKeys: productForm.imageItems.map(image => image.objectKey),
      price: yuanToFen(productForm.priceYuan),
      stock: parseInt(productForm.stock || "0", 10)
    };
    try {
      if (editingProductId != null) {
        await merchantService.updateProductApplication(editingProductId, payload);
        toast.success("商品申请已修改，重新进入审核");
      } else {
        await merchantService.applyProduct(myShopId, payload);
        toast.success("商品申请已提交，等待管理员审核");
      }
      setProductForm(emptyProductForm);
      setEditingProductId(null);
      await loadProductData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditProduct = (app: ProductApplication) => {
    setEditingProductId(app.id);
    setProductForm({
      name: app.name,
      description: app.description || "",
      imageItems: imageItemsFromUrls(app.images),
      priceYuan: fenToYuan(app.price),
      stock: String(app.stock ?? 0)
    });
    setActiveTab("product");
  };

  const handleProductStatus = async (product: Product) => {
    const next = product.status === 1 ? 2 : 1;
    try {
      await merchantService.changeProductStatus(product.id, next);
      toast.success(next === 1 ? "商品已上架" : "商品已下架");
      await loadProductData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleCreateVoucher = async () => {
    if (!myShopId) {
      toast.error("店铺审核通过后才能创建优惠券");
      return;
    }
    if (!voucherForm.title.trim() || !voucherForm.payYuan || !voucherForm.actualYuan) {
      toast.error("请填写标题、支付金额和抵扣金额");
      return;
    }
    setSubmitting(true);
    const payload = {
      title: voucherForm.title.trim(),
      subTitle: voucherForm.subTitle.trim(),
      rules: voucherForm.rules.trim(),
      payValue: yuanToFen(voucherForm.payYuan),
      actualValue: yuanToFen(voucherForm.actualYuan),
      productId: voucherForm.productId > 0 ? voucherForm.productId : null
    };
    try {
      await merchantService.createVoucher(myShopId, payload);
      toast.success("普通优惠券已创建（默认下架），上架后客户端可见");
      setVoucherForm(emptyVoucherForm);
      await loadVouchers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoucherStatus = async (voucher: Voucher) => {
    const next = voucher.status === 1 ? 2 : 1;
    try {
      await merchantService.changeVoucherStatus(voucher.id, next);
      toast.success(next === 1 ? "优惠券已上架" : "优惠券已下架");
      await loadVouchers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleSubmitSeckill = async () => {
    if (!myShopId) {
      toast.error("店铺审核通过后才能创建秒杀券");
      return;
    }
    if (!seckillForm.title.trim() || !seckillForm.stock || !seckillForm.beginTime || !seckillForm.endTime) {
      toast.error("请填写标题、库存、开始与结束时间");
      return;
    }
    setSubmitting(true);
    const payload = {
      title: seckillForm.title.trim(),
      subTitle: seckillForm.subTitle.trim(),
      rules: seckillForm.rules.trim(),
      payValue: yuanToFen(seckillForm.payYuan),
      actualValue: yuanToFen(seckillForm.actualYuan),
      productId: seckillForm.productId > 0 ? seckillForm.productId : null,
      stock: parseInt(seckillForm.stock, 10),
      beginTime: padSeconds(seckillForm.beginTime),
      endTime: padSeconds(seckillForm.endTime)
    };
    try {
      await merchantService.createSeckillVoucher(myShopId, payload);
      toast.success("秒杀券已创建（默认下架），上架后客户端可见");
      setSeckillForm(emptySeckillForm);
      await loadVouchers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建失败");
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || !user) {
    return null;
  }

  const isMerchant = (user.role ?? 0) === 1 || (user.role ?? 0) === 9;

  const tabs: { key: TabKey; label: string }[] = isMerchant
    ? [
        { key: "shop", label: "商铺" },
        { key: "product", label: "商品" },
        { key: "voucher", label: "优惠券" },
        { key: "seckill", label: "秒杀券" }
      ]
    : [{ key: "shop", label: "商铺申请" }];

  const header = (
    <PageHeader
      title={isMerchant ? "我的商铺" : "商铺申请"}
      subtitle={myShop ? `我的店铺：${myShopInfo?.name ?? myShop.name}` : "提交商铺申请，审核通过后即可经营"}
      right={
        <button type="button" className={styles.refreshBtn} onClick={handleRefresh} title="刷新">
          <RefreshIcon size={16} />
        </button>
      }
    />
  );

  return (
    <AppLayout variant="cardless" header={header}>
      <section className={styles.tabs}>
        {tabs.map(tab => (
          <button
            key={tab.key}
            type="button"
            className={activeTab === tab.key ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => switchTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </section>

      {activeTab === "shop" ? (
        isMerchant ? (
          <section className={styles.panel}>
            {!myShopId ? (
              <EmptyState icon={<LocationIcon size={26} />} title="暂无店铺" description="你还没有审核通过的店铺" />
            ) : myShopInfo == null ? (
              <div className={styles.tip}>加载中…</div>
            ) : (
              <>
                <div className={`${styles.appRow} ${styles.myShopRow}`}>
                  <div className={styles.myShopThumb}>
                    <Thumb src={(myShopInfo.images || "").split(",")[0]} alt={myShopInfo.name} kind="shop" />
                  </div>
                  <div className={`${styles.appBody} ${styles.myShopBody}`}>
                    <b>{myShopInfo.name}</b>
                    <span>
                      {shopTypes.find(t => t.id === myShopInfo.typeId)?.name ?? "未知类型"} · {myShopInfo.area || "未填商圈"}
                    </span>
                    <span>{myShopInfo.address}</span>
                    <span className={styles.muted}>
                      人均 ￥{myShopInfo.avgPrice ?? 0} · 营业 {myShopInfo.openHours || "未填"}
                    </span>
                    <span className={myShopInfo.businessStatus === 1 ? styles.ok : styles.muted}>
                      {myShopInfo.businessStatus === 1 ? "营业中" : myShopInfo.businessStatus === 2 ? "暂停营业" : "已关闭"}
                    </span>
                    {pendingUpdate ? <span className={styles.reject}>有一份店铺资料修改申请待管理员审核</span> : null}
                  </div>
                  <div className={styles.appSide}>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={openShopEdit}
                      disabled={pendingUpdate}
                    >
                      {pendingUpdate ? "修改审核中" : "修改"}
                    </button>
                  </div>
                </div>
                {editingShop ? (
                  <>
                    <h3 className={styles.panelTitle}>修改店铺资料（提交后需管理员审核）</h3>
                    <div className={styles.form}>
                      <label className={styles.field}>
                        <span>商铺名称 <span className={styles.requiredStar}>*</span></span>
                        <input
                          value={shopEditForm.name}
                          maxLength={128}
                          placeholder="例如：雀跃咖啡"
                          onChange={e => setShopEditForm({ ...shopEditForm, name: e.target.value })}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>商铺类型 <span className={styles.requiredStar}>*</span></span>
                        <select
                          value={shopEditForm.typeId}
                          onChange={e => setShopEditForm({ ...shopEditForm, typeId: Number(e.target.value) })}
                        >
                          <option value={0}>请选择类型</option>
                          {shopTypes.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.field}>
                        <span>商铺图片（可上传多张，可不填）</span>
                        <ImageUploader
                          images={shopEditForm.imageItems}
                          onChange={imageItems => setShopEditForm({ ...shopEditForm, imageItems })}
                          upload={uploadShopImage}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>商圈</span>
                        <input
                          value={shopEditForm.area}
                          maxLength={128}
                          placeholder="例如：陆家嘴"
                          onChange={e => setShopEditForm({ ...shopEditForm, area: e.target.value })}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>地址</span>
                        <input
                          value={shopEditForm.address}
                          maxLength={255}
                          placeholder="例如：上海市浦东新区世纪大道100号"
                          onChange={e => setShopEditForm({ ...shopEditForm, address: e.target.value })}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>人均价格（元）</span>
                        <input
                          type="number"
                          min={0}
                          value={shopEditForm.avgPriceYuan}
                          placeholder="例如：35"
                          onChange={e => setShopEditForm({ ...shopEditForm, avgPriceYuan: e.target.value })}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>营业时间</span>
                        <input
                          value={shopEditForm.openHours}
                          maxLength={32}
                          placeholder="例如：10:00-22:00"
                          onChange={e => setShopEditForm({ ...shopEditForm, openHours: e.target.value })}
                        />
                      </label>
                      <div className={styles.formActions}>
                        <button type="button" className={styles.primaryBtn} onClick={() => void saveShopEdit()} disabled={submitting}>
                          {submitting ? "保存中..." : "保存"}
                        </button>
                        <button type="button" className={styles.ghostBtn} onClick={() => setEditingShop(false)}>
                          取消
                        </button>
                      </div>
                    </div>
                  </>
                ) : null}
                <h3 className={styles.panelTitle}>我的申请记录</h3>
                {shopApps.length === 0 ? (
                  <div className={styles.tip}>暂无申请记录</div>
                ) : (
                  <div className={styles.appList}>
                    {shopApps.map(app => (
                      <div key={app.id} className={styles.appRow}>
                        <div className={styles.appBody}>
                          <b>{app.name}</b>
                          <span className={styles.muted}>
                            {app.applyType === 1 ? `修改申请 · 目标店铺 id：${app.targetShopId ?? "-"}` : "新建申请"}
                          </span>
                          <span>{app.address}</span>
                          <span className={styles.muted}>{formatDateTime(app.createTime)}</span>
                          {app.auditStatus === 2 && app.rejectReason ? (
                            <span className={styles.reject}>拒绝原因：{app.rejectReason}</span>
                          ) : null}
                        </div>
                        <div className={styles.appSide}>
                          <span className={`${styles.badge} ${app.auditStatus === 1 ? styles.badgeOk : app.auditStatus === 2 ? styles.badgeReject : styles.badgePending}`}>
                            {auditStatusText(app.auditStatus)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        ) : (
        <section className={styles.panel}>
          <h3 className={styles.panelTitle}>{editingShopId != null ? "修改商铺申请" : "提交商铺申请"}</h3>
          <div className={styles.form}>
            <label className={styles.field}>
              <span>商铺名称 <span className={styles.requiredStar}>*</span></span>
              <input
                value={shopForm.name}
                maxLength={128}
                placeholder="例如：雀跃咖啡"
                onChange={e => setShopForm({ ...shopForm, name: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span>商铺类型 <span className={styles.requiredStar}>*</span></span>
              <select
                value={shopForm.typeId}
                onChange={e => setShopForm({ ...shopForm, typeId: Number(e.target.value) })}
              >
                <option value={0}>请选择类型</option>
                {shopTypes.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>商铺图片（可上传多张，可不填）</span>
              <ImageUploader
                images={shopForm.imageItems}
                onChange={imageItems => setShopForm({ ...shopForm, imageItems })}
                upload={uploadShopImage}
              />
            </label>
            <label className={styles.field}>
              <span>商圈</span>
              <input
                value={shopForm.area}
                maxLength={128}
                placeholder="例如：陆家嘴"
                onChange={e => setShopForm({ ...shopForm, area: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span>地址（经纬度由管理员审核时补齐）</span>
              <input
                value={shopForm.address}
                maxLength={255}
                placeholder="例如：上海市浦东新区世纪大道100号"
                onChange={e => setShopForm({ ...shopForm, address: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span>人均价格（元）</span>
              <input
                type="number"
                min={0}
                value={shopForm.avgPrice}
                placeholder="例如：35"
                onChange={e => setShopForm({ ...shopForm, avgPrice: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span>营业时间</span>
              <input
                value={shopForm.openHours}
                maxLength={32}
                placeholder="例如：10:00-22:00"
                onChange={e => setShopForm({ ...shopForm, openHours: e.target.value })}
              />
            </label>
            <div className={styles.formActions}>
              <button type="button" className={styles.primaryBtn} onClick={() => void handleSubmitShop()} disabled={submitting}>
                {submitting ? "提交中..." : editingShopId != null ? "保存修改" : "提交申请"}
              </button>
              {editingShopId != null ? (
                <button
                  type="button"
                  className={styles.ghostBtn}
                  onClick={() => {
                    setEditingShopId(null);
                    setShopForm(emptyShopForm);
                  }}
                >
                  取消修改
                </button>
              ) : null}
            </div>
          </div>

          <h3 className={styles.panelTitle}>我的商铺申请</h3>
          {visibleShopApps.length === 0 ? (
            <EmptyState icon={<LocationIcon size={26} />} title="没有进行中的申请" description="填写上方表单提交第一家店铺" />
          ) : (
            <div className={styles.appList}>
              {visibleShopApps.map(app => (
                <div key={app.id} className={styles.appRow}>
                  <div className={styles.appBody}>
                    <b>{app.name}</b>
                    <span>{app.address}</span>
                    <span className={styles.muted}>{formatDateTime(app.createTime)}</span>
                    {app.auditStatus === 2 && app.rejectReason ? (
                      <span className={styles.reject}>拒绝原因：{app.rejectReason}</span>
                    ) : null}
                    {app.auditStatus === 1 && app.approvedShopId ? (
                      <span className={styles.ok}>正式店铺 id：{app.approvedShopId}</span>
                    ) : null}
                  </div>
                  <div className={styles.appSide}>
                    <span className={`${styles.badge} ${app.auditStatus === 1 ? styles.badgeOk : app.auditStatus === 2 ? styles.badgeReject : styles.badgePending}`}>
                      {auditStatusText(app.auditStatus)}
                    </span>
                    {app.auditStatus !== 1 ? (
                      <button type="button" className={styles.ghostBtn} onClick={() => handleEditShop(app)}>
                        编辑
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        )
      ) : null}

      {activeTab === "product" ? (
        <section className={styles.panel}>
          {!myShopId ? (
            <EmptyState icon={<LocationIcon size={26} />} title="店铺尚未通过审核" description="商铺审核通过后才能发布商品" />
          ) : (
            <>
              <h3 className={styles.panelTitle}>{editingProductId != null ? "修改商品申请" : "提交商品申请"}</h3>
              <div className={styles.form}>
                <label className={styles.field}>
                  <span>商品名称 *</span>
                  <input
                    value={productForm.name}
                    maxLength={128}
                    placeholder="例如：冰美式"
                    onChange={e => setProductForm({ ...productForm, name: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>商品描述</span>
                  <input
                    value={productForm.description}
                    maxLength={1024}
                    placeholder="例如：无糖冰咖啡"
                    onChange={e => setProductForm({ ...productForm, description: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>商品图片（可上传多张，可不填）</span>
                  <ImageUploader
                    images={productForm.imageItems}
                    onChange={imageItems => setProductForm({ ...productForm, imageItems })}
                    upload={uploadProductImage}
                  />
                </label>
                <label className={styles.field}>
                  <span>售价（元）*</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={productForm.priceYuan}
                    placeholder="例如：18"
                    onChange={e => setProductForm({ ...productForm, priceYuan: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>库存 *</span>
                  <input
                    type="number"
                    min={0}
                    value={productForm.stock}
                    placeholder="例如：100"
                    onChange={e => setProductForm({ ...productForm, stock: e.target.value })}
                  />
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.primaryBtn} onClick={() => void handleSubmitProduct()} disabled={submitting}>
                    {submitting ? "提交中..." : editingProductId != null ? "保存修改" : "提交申请"}
                  </button>
                  {editingProductId != null ? (
                    <button
                      type="button"
                      className={styles.ghostBtn}
                      onClick={() => {
                        setEditingProductId(null);
                        setProductForm(emptyProductForm);
                      }}
                    >
                      取消修改
                    </button>
                  ) : null}
                </div>
              </div>

              <h3 className={styles.panelTitle}>我的商品申请</h3>
              {productApps.length === 0 ? (
                <div className={styles.tip}>暂无商品申请</div>
              ) : (
                <div className={styles.appList}>
                  {productApps.map(app => (
                    <div key={app.id} className={styles.appRow}>
                      <div className={styles.appBody}>
                        <b>{app.name}</b>
                        <span>
                          ￥{fenToYuan(app.price)} · 库存 {app.stock}
                        </span>
                        <span className={styles.muted}>{formatDateTime(app.createTime)}</span>
                        {app.auditStatus === 2 && app.rejectReason ? (
                          <span className={styles.reject}>拒绝原因：{app.rejectReason}</span>
                        ) : null}
                      </div>
                      <div className={styles.appSide}>
                        <span className={`${styles.badge} ${app.auditStatus === 1 ? styles.badgeOk : app.auditStatus === 2 ? styles.badgeReject : styles.badgePending}`}>
                          {auditStatusText(app.auditStatus)}
                        </span>
                        {app.auditStatus !== 1 ? (
                          <button type="button" className={styles.ghostBtn} onClick={() => handleEditProduct(app)}>
                            编辑
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <h3 className={styles.panelTitle}>正式商品（审核通过后默认下架，确认后可上架）</h3>
              {products.length === 0 ? (
                <div className={styles.tip}>暂无正式商品</div>
              ) : (
                <div className={styles.appList}>
                  {products.map(product => (
                    <div key={product.id} className={styles.appRow}>
                      <div className={styles.appThumb}>
                        <Thumb src={(product.images || "").split(",")[0]} alt={product.name} kind="shop" />
                      </div>
                      <div className={styles.appBody}>
                        <b>{product.name}</b>
                        <span>
                          ￥{fenToYuan(product.price)} · 库存 {product.stock}
                        </span>
                        <span className={product.status === 1 ? styles.ok : styles.muted}>
                          {product.status === 1 ? "已上架（客户端可见）" : "已下架"}
                        </span>
                      </div>
                      <div className={styles.appSide}>
                        <button type="button" className={styles.primaryBtn} onClick={() => void handleProductStatus(product)}>
                          {product.status === 1 ? "下架" : "上架"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      ) : null}

      {activeTab === "voucher" ? (
        <section className={styles.panel}>
          {!myShopId ? (
            <EmptyState icon={<TicketIcon size={26} />} title="店铺尚未通过审核" description="商铺审核通过后才能创建优惠券" />
          ) : (
            <>
              <h3 className={styles.panelTitle}>创建普通优惠券（店主自主发布，无需管理员审核）</h3>
              <div className={styles.form}>
                <label className={styles.field}>
                  <span>标题 *</span>
                  <input
                    value={voucherForm.title}
                    maxLength={255}
                    placeholder="例如：满30减5"
                    onChange={e => setVoucherForm({ ...voucherForm, title: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>副标题</span>
                  <input
                    value={voucherForm.subTitle}
                    maxLength={255}
                    placeholder="例如：咖啡饮品通用"
                    onChange={e => setVoucherForm({ ...voucherForm, subTitle: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>使用规则</span>
                  <input
                    value={voucherForm.rules}
                    maxLength={1024}
                    placeholder="例如：满30元可用，每人限领1张"
                    onChange={e => setVoucherForm({ ...voucherForm, rules: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>支付金额（元）*</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={voucherForm.payYuan}
                    placeholder="例如：25"
                    onChange={e => setVoucherForm({ ...voucherForm, payYuan: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>抵扣金额（元，须 ≥ 支付金额）*</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={voucherForm.actualYuan}
                    placeholder="例如：30"
                    onChange={e => setVoucherForm({ ...voucherForm, actualYuan: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>适用商品（可选，商品专属券）</span>
                  <select
                    value={voucherForm.productId}
                    onChange={e => setVoucherForm({ ...voucherForm, productId: Number(e.target.value) })}
                  >
                    <option value={0}>不指定商品（店铺通用）</option>
                    {onShelfProducts.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.primaryBtn} onClick={() => void handleCreateVoucher()} disabled={submitting}>
                    {submitting ? "创建中..." : "创建优惠券"}
                  </button>
                </div>
              </div>

              <h3 className={styles.panelTitle}>我的优惠券</h3>
              {vouchers.length === 0 ? (
                <div className={styles.tip}>暂无优惠券</div>
              ) : (
                <div className={styles.appList}>
                  {vouchers.map(voucher => (
                    <div key={voucher.id} className={styles.appRow}>
                      <div className={styles.appBody}>
                        <b>
                          {voucher.title} {voucher.type === 1 ? <span className={styles.seckillTag}>秒杀券</span> : <span className={styles.normalTag}>普通券</span>}
                        </b>
                        <span>
                          ￥{formatPrice(voucher.payValue)} 抵 ￥{formatPrice(voucher.actualValue)}
                        </span>
                        <span className={voucher.status === 1 ? styles.ok : styles.muted}>
                          {voucher.status === 1 ? "已上架（客户端可见）" : voucher.status === 3 ? "已过期" : "已下架"}
                        </span>
                      </div>
                      <div className={styles.appSide}>
                        {voucher.status !== 3 ? (
                          <button type="button" className={styles.primaryBtn} onClick={() => void handleVoucherStatus(voucher)}>
                            {voucher.status === 1 ? "下架" : "上架"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      ) : null}

      {activeTab === "seckill" ? (
        <section className={styles.panel}>
          {!myShopId ? (
            <EmptyState icon={<TicketIcon size={26} />} title="店铺尚未通过审核" description="商铺审核通过后才能创建秒杀券" />
          ) : (
            <>
              <h3 className={styles.panelTitle}>创建秒杀券（店主自主创建，无需管理员审核）</h3>
              <div className={styles.form}>
                <label className={styles.field}>
                  <span>标题 *</span>
                  <input
                    value={seckillForm.title}
                    maxLength={255}
                    placeholder="例如：限时秒杀咖啡券"
                    onChange={e => setSeckillForm({ ...seckillForm, title: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>副标题</span>
                  <input
                    value={seckillForm.subTitle}
                    maxLength={255}
                    placeholder="例如：每日10点开抢"
                    onChange={e => setSeckillForm({ ...seckillForm, subTitle: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>使用规则</span>
                  <input
                    value={seckillForm.rules}
                    maxLength={1024}
                    placeholder="例如：每人限购1张"
                    onChange={e => setSeckillForm({ ...seckillForm, rules: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>支付金额（元）*</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={seckillForm.payYuan}
                    placeholder="例如：1"
                    onChange={e => setSeckillForm({ ...seckillForm, payYuan: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>抵扣金额（元，须 ≥ 支付金额）*</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={seckillForm.actualYuan}
                    placeholder="例如：30"
                    onChange={e => setSeckillForm({ ...seckillForm, actualYuan: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>适用商品（可选，商品专属券）</span>
                  <select
                    value={seckillForm.productId}
                    onChange={e => setSeckillForm({ ...seckillForm, productId: Number(e.target.value) })}
                  >
                    <option value={0}>不指定商品</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>库存 *</span>
                  <input
                    type="number"
                    min={1}
                    value={seckillForm.stock}
                    placeholder="例如：50"
                    onChange={e => setSeckillForm({ ...seckillForm, stock: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>开始时间 *</span>
                  <input
                    type="datetime-local"
                    value={seckillForm.beginTime}
                    onChange={e => setSeckillForm({ ...seckillForm, beginTime: e.target.value })}
                  />
                </label>
                <label className={styles.field}>
                  <span>结束时间 *（须晚于开始时间）</span>
                  <input
                    type="datetime-local"
                    value={seckillForm.endTime}
                    onChange={e => setSeckillForm({ ...seckillForm, endTime: e.target.value })}
                  />
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.primaryBtn} onClick={() => void handleSubmitSeckill()} disabled={submitting}>
                    {submitting ? "创建中..." : "创建秒杀券"}
                  </button>
                </div>
              </div>

              <div className={styles.tip}>创建成功后可在“优惠券”页签中查看并上架</div>
            </>
          )}
        </section>
      ) : null}
    </AppLayout>
  );
};

export default MerchantCenterPage;
