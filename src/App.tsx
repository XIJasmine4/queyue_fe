import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ProductListPage from "./pages/ProductListPage";
import ShopDetailPage from "./pages/ShopDetailPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import WorkDetailPage from "./pages/WorkDetailPage";
import WorkEditPage from "./pages/WorkEditPage";
import MessagesPage from "./pages/MessagesPage";
import ProfilePage from "./pages/ProfilePage";
import EditProfilePage from "./pages/EditProfilePage";
import RecycleBinPage from "./pages/RecycleBinPage";
import UserPage from "./pages/UserPage";
import RelationListPage from "./pages/RelationListPage";
import MerchantCenterPage from "./pages/MerchantCenterPage";
import WorkReviewPage from "./pages/WorkReviewPage";
import AdminCenterPage from "./pages/AdminCenterPage";

/** 路由切换时立即回到页面顶部，避免保留旧滚动位置导致页面跳动 */
const ScrollToTop = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname, search]);
  return null;
};

function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/shops" element={<ProductListPage />} />
        <Route path="/shop/:id" element={<ShopDetailPage />} />
        <Route path="/product/:id" element={<ProductDetailPage />} />
        <Route path="/works/:id" element={<WorkDetailPage />} />
        <Route path="/works/new" element={<WorkEditPage />} />
        <Route path="/messages" element={<MessagesPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/profile/edit" element={<EditProfilePage />} />
        <Route path="/profile/recycle-bin" element={<RecycleBinPage />} />
        <Route path="/user/:id" element={<UserPage />} />
        <Route path="/user/:id/following" element={<RelationListPage mode="following" />} />
        <Route path="/user/:id/followers" element={<RelationListPage mode="followers" />} />
        <Route path="/merchant" element={<MerchantCenterPage />} />
        <Route path="/admin/works" element={<WorkReviewPage />} />
        <Route path="/admin" element={<AdminCenterPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default App;
