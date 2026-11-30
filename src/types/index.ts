/**
 * 与 qupingque_be（黑马点评风格后端）实体字段一一对应的前端类型
 */

/** 后端统一返回结构 Result{success, errorMsg, data, total} */
export interface Result<T> {
  success: boolean;
  errorMsg?: string | null;
  data?: T;
  total?: number | null;
}

/** 店铺类型 */
export interface ShopType {
  id: number;
  name: string;
  icon: string;
  sort: number;
}

/** 店铺 */
export interface Shop {
  id: number;
  ownerUserId?: number;
  businessStatus?: number;
  name: string;
  typeId: number;
  images: string;
  area: string;
  address: string;
  x: number;
  y: number;
  avgPrice: number;
  sold: number;
  comments: number;
  score: number;
  openHours: string;
  createTime: string;
  updateTime: string;
  distance?: number;
}

/** 店铺类型 */
export interface ShopType {
  id: number;
  name: string;
  icon: string;
  sort: number;
}

export interface ShopApplication {
  id: number;
  applyType?: number;
  applicantUserId: number;
  targetShopId?: number | null;
  name: string;
  typeId: number;
  images: string;
  area?: string | null;
  address: string;
  x?: number | null;
  y?: number | null;
  avgPrice?: number | null;
  openHours?: string | null;
  auditStatus: number;
  rejectReason?: string | null;
  auditedBy?: number | null;
  auditedTime?: string | null;
  approvedShopId?: number | null;
  createTime: string;
  updateTime?: string;
}

export interface Product {
  id: number;
  shopId: number;
  createdBy?: number;
  name: string;
  description?: string | null;
  images?: string | null;
  price: number;
  stock: number;
  status: number;
  createTime?: string;
  updateTime?: string;
  /** 商品 Feed 补充的发布者和店铺展示字段 */
  creatorName?: string;
  creatorIcon?: string;
  shopName?: string;
  /** 当前登录用户是否收藏该商品 */
  faved?: boolean;
  /** 商品收藏总数 */
  favorites?: number;
}

export interface ProductDetail extends Omit<Product, "createdBy" | "creatorName" | "creatorIcon"> {
  shopImages?: string | null;
  shopAddress?: string | null;
  shopOpenHours?: string | null;
  favorites: number;
  faved: boolean;
}

/** 商品普通页码分页返回 */
export interface ProductFeedPageResponse {
  items: Product[];
  page: number;
  size: number;
  hasMore: boolean;
}

/** 收藏/取消收藏商品的最终状态 */
export interface ProductFavoriteActionResult {
  productId: number;
  active: boolean;
  changed: boolean;
  count: number;
}

export interface ProductApplication {
  id: number;
  applicantUserId: number;
  shopId: number;
  name: string;
  description?: string | null;
  images?: string | null;
  price: number;
  stock: number;
  auditStatus: number;
  rejectReason?: string | null;
  auditedBy?: number | null;
  auditedTime?: string | null;
  approvedProductId?: number | null;
  createTime: string;
  updateTime?: string;
}

export interface ShopApplyPayload {
  name: string;
  typeId: number;
  imageKeys: string[];
  area?: string;
  address: string;
  avgPrice?: number | null;
  openHours?: string;
}

export interface ShopAuditPayload {
  approved: boolean;
  x?: number | null;
  y?: number | null;
  reason?: string;
}

export interface ProductApplyPayload {
  name: string;
  description?: string;
  imageKeys: string[];
  price: number;
  stock: number;
}

export interface SimpleAuditPayload {
  approved: boolean;
  reason?: string;
}

export interface VoucherCreatePayload {
  title: string;
  subTitle?: string;
  rules?: string;
  payValue: number;
  actualValue: number;
  productId?: number | null;
}

export interface SeckillVoucherCreatePayload {
  title: string;
  subTitle?: string;
  rules?: string;
  payValue: number;
  actualValue: number;
  productId?: number | null;
  stock: number;
  beginTime: string;
  endTime: string;
}

/** 探店笔记 */
export type WorkType = "IMAGE_TEXT" | "VIDEO";

export interface Work {
  workType: WorkType;
  videoUrl?: string | null;
  id: number;
  userId: number;
  /** 作者昵称（作品列表和详情返回） */
  icon?: string;
  name?: string;
  /** 当前登录用户是否点赞（未登录时后端不返回） */
  isLike?: boolean;
  faved?: boolean;
  /** 当前登录用户是否已关注作者（未登录时后端不返回） */
  followed?: boolean;
  title: string;
  /** 摘要/简述（热门笔记卡片展示） */
  description?: string;
  /** 图片 URL 列表，逗号分隔 */
  images?: string | null;
  /** 封面 URL（OSS） */
  coverUrl?: string;
  /** 正文 OSS 对象键 */
  contentObjectKey?: string;
  /** 详情接口返回：正文访问 URL，前端 fetch 获取文本 */
  contentUrl?: string;
  liked: number;
  favorites: number;
  comments: number;
  /** 0=草稿 1=已发布 */
  status?: number;
  publishTime?: string;
  createTime: string;
  updateTime: string;
}

export interface CounterActionResult {
  workId: number;
  active: boolean;
  changed: boolean;
  count: number;
}

export interface FollowActionResult {
  targetUserId: number;
  following: boolean;
  changed: boolean;
}

/** 新版关系模块：当前用户与目标用户的双向关注关系 */
export interface RelationStatus {
  userId: number;
  otherUserId: number;
  following: boolean;
  followedBy: boolean;
  mutual: boolean;
}

/** 用户关注数和粉丝数 */
export interface RelationCounts {
  followee: number;
  fans: number;
}

/** 关注列表中的轻量用户信息 */
export interface RelationUser {
  id: number;
  nickName: string;
  avatar?: string | null;
  bio?: string | null;
}

/** 关注/粉丝 offset 分页结果 */
export interface RelationPageResponse {
  items: RelationUser[];
  offset: number;
  limit: number;
  hasMore: boolean;
}

/** 登录用户信息（UserDTO） */
export interface UserDTO {
  id: number;
  nickName: string;
  avatar: string;
  role?: number;
  email?: string | null;
  bio?: string | null;
  qyId?: string | null;
  gender?: string | null;
  birthday?: string | null;
  school?: string | null;
  tagsJson?: string | null;
  credits?: number;
  level?: number;
}

/** 用户完整信息（/user/{id} 约定返回） */
export interface User extends UserDTO {
  phone: string;
  createTime: string;
}

/** 用户详情（UserInfo） */
export interface UserInfo {
  id: number;
  nickName: string;
  avatar: string;
  email?: string | null;
  bio?: string | null;
  qyId?: string | null;
  gender?: string | null;
  birthday?: string | null;
  school?: string | null;
  tagsJson?: string | null;
  credits?: number;
  level?: number;
  createTime?: string;
  updateTime?: string;
}

/** 优惠券 */
export interface Voucher {
  id: number;
  shopId: number;
  createdBy?: number;
  productId?: number | null;
  title: string;
  subTitle: string;
  rules: string;
  /** 支付金额（分） */
  payValue: number;
  /** 抵扣金额（分） */
  actualValue: number;
  /** 0 普通券 / 1 秒杀券 */
  type: number;
  status: number;
  stock: number;
  beginTime?: string;
  endTime?: string;
  createTime?: string;
  updateTime?: string;
}

/** 关注流分页返回（滚动分页） */
export interface ScrollResult {
  list: Work[];
  minTime: number;
  offset: number;
}

/** 普通页码分页返回（我的收藏等接口） */
export interface FeedPageResponse {
  items: Work[];
  page: number;
  size: number;
  hasMore: boolean;
}

/** 登录表单（手机号 + 验证码 或 手机号 + 密码） */
export interface LoginForm {
  phone: string;
  code?: string;
  password?: string;
}

/** 签到状态（/user/sign/count 返回） */
export interface SignCount {
  /** 今日是否已签到 */
  today: boolean;
  /** 连续签到天数：今日已签为截至今天；今日未签为截至昨天 */
  streak: number;
  /** 本月累计已签天数（断签不清零） */
  monthDays: number;
}

export interface TokenPair {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

export interface RegisterForm {
  phone: string;
  code: string;
  password: string;
}

export interface ResetPasswordForm {
  phone: string;
  code: string;
  newPassword: string;
}
