import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normId = id.replace(/\\/g, '/');

          if (normId.includes('node_modules')) {
            if (normId.includes('/html5-qrcode')) return 'qr-scanner';
            if (
              normId.includes('/react-router') ||
              normId.includes('/react-dom/') ||
              normId.includes('/react/') ||
              normId.includes('/scheduler/')
            ) {
              return 'react-vendor';
            }
            if (normId.includes('/framer-motion/') || normId.includes('/lucide-react/')) {
              return 'motion-ui';
            }
            return 'vendor';
          }

          if (normId.includes('/src/pages/AdminDashboard/components/QrScannerModal')) {
            return 'qr-scanner';
          }
          if (
            normId.includes('/src/admin/AdminPortalRoute') ||
            normId.includes('/src/pages/AdminDashboard/') ||
            normId.includes('/src/pages/LoginPage/') ||
            normId.includes('/src/loaders/adminLoader') ||
            normId.includes('/src/actions/loginAction') ||
            normId.includes('/src/auth/ProtectedRoute')
          ) {
            return 'admin-portal';
          }
          if (
            normId.includes('/src/services/') ||
            normId.includes('/src/auth/') ||
            normId.includes('/src/components/Layout/') ||
            normId.includes('/src/utils/') ||
            normId.includes('preload-helper')
          ) {
            return 'app-core';
          }
        },
      },
    },
  },
});
