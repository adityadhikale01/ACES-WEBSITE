import React from 'react';
import ProtectedRoute from '../auth/ProtectedRoute.jsx';
import AdminDashboard from '../pages/AdminDashboard/AdminDashboard.jsx';

export function AdminPortalRoute() {
  return (
    <ProtectedRoute adminOnly>
      <AdminDashboard />
    </ProtectedRoute>
  );
}

export default AdminPortalRoute;
