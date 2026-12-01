import React from 'react';
import { Navigate } from 'react-router-dom';

/**
 * Isolated Admin Portal routes loaded on-demand via React Router v7 Data Mode `lazy()`.
 * Excludes Admin login, operations dashboard, CMS tabs, and QR scanner from initial public loads.
 */
export const adminRoutes = [
  {
    path: 'login',
    lazy: async () => {
      const [{ default: Component }, { loginAction }] = await Promise.all([
        import('../pages/LoginPage/LoginPage.jsx'),
        import('../actions/loginAction.js'),
      ]);
      return { Component, action: loginAction };
    },
  },
  {
    path: 'dashboard',
    element: <Navigate to="/admin" replace />,
  },
  {
    path: 'admin',
    lazy: async () => {
      const [{ default: Component }, { adminLoader }] = await Promise.all([
        import('./AdminPortalRoute.jsx'),
        import('../loaders/adminLoader.js'),
      ]);
      return { Component, loader: adminLoader };
    },
  },
];

export default adminRoutes;
