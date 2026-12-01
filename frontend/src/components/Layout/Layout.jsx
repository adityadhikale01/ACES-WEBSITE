import React from 'react';
import { Outlet, useNavigation } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import Footer from './Footer.jsx';

export function Layout() {
  const navigation = useNavigation();
  const isNavigating = navigation.state !== 'idle';

  return (
    <div className="flex flex-col min-h-screen bg-navy-950 text-slate-100">
      {isNavigating && (
        <div
          aria-label="Loading page"
          className="fixed top-0 left-0 right-0 z-[100] h-0.5 bg-gradient-to-r from-electric-blue via-electric-cyan to-electric-indigo animate-pulse"
        />
      )}
      <Navbar />
      <main className="flex-grow">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export default Layout;
