import React, { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { getAdminToken, getAdminUser } from './api.js';
import { hasAdminPermission } from './permissions.js';
import AdminLayout from './components/AdminLayout.jsx';
import AdminAuthPage from './pages/AdminAuthPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import UsersDataPage from './pages/UsersDataPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import OffersPage from './pages/OffersPage.jsx';
import PayoutsPage from './pages/PayoutsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import WebsiteCmsPage from './pages/WebsiteCmsPage.jsx';
import SupportCenterPage from './pages/SupportCenterPage.jsx';
import GalleryManagementPage from './pages/GalleryManagementPage.jsx';
import MlmManagementPage from './pages/MlmManagementPage.jsx';

function RequirePermission({ perms, children }) {
  const admin = getAdminUser();
  if (!hasAdminPermission(admin, perms)) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getAdminToken()));

  return (
    <Routes>
      <Route path="/login" element={<AdminAuthPage onAuth={() => setAuthed(true)} />} />
      <Route
        path="/"
        element={authed ? <AdminLayout onLogout={() => setAuthed(false)} /> : <Navigate to="/login" replace />}
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="website-cms" element={<RequirePermission perms={['settings']}><WebsiteCmsPage /></RequirePermission>} />
        <Route path="gallery-management" element={<RequirePermission perms={['gallery']}><GalleryManagementPage /></RequirePermission>} />
        <Route path="support-center" element={<RequirePermission perms={['support']}><SupportCenterPage /></RequirePermission>} />
        <Route path="users" element={<RequirePermission perms={['users', 'kyc']}><UsersDataPage /></RequirePermission>} />
        <Route path="mlm" element={<Navigate to="/units-profit" replace />} />
        <Route path="units-profit" element={<RequirePermission perms={['users', 'finance']}><MlmManagementPage section="units" /></RequirePermission>} />
        <Route path="referral-management" element={<RequirePermission perms={['users', 'finance']}><MlmManagementPage section="referral" /></RequirePermission>} />
        <Route path="sponsor-management" element={<RequirePermission perms={['users', 'finance']}><MlmManagementPage section="sponsor" /></RequirePermission>} />
        <Route path="salary-income" element={<RequirePermission perms={['users', 'finance']}><MlmManagementPage section="salary" /></RequirePermission>} />
        <Route path="traveling-funds" element={<RequirePermission perms={['users', 'finance']}><MlmManagementPage section="funds" /></RequirePermission>} />
        <Route path="life-reward" element={<RequirePermission perms={['users', 'finance']}><MlmManagementPage section="rewards" /></RequirePermission>} />
        <Route path="products" element={<RequirePermission perms={['products', 'categories']}><ProductsPage /></RequirePermission>} />
        <Route path="orders" element={<RequirePermission perms={['orders']}><OrdersPage /></RequirePermission>} />
        <Route path="offers" element={<RequirePermission perms={['offers']}><OffersPage /></RequirePermission>} />
        <Route path="payouts" element={<RequirePermission perms={['finance']}><PayoutsPage /></RequirePermission>} />
        <Route path="settings" element={<RequirePermission perms={['settings', 'logs']}><SettingsPage /></RequirePermission>} />
      </Route>
      <Route path="*" element={<Navigate to={authed ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}
