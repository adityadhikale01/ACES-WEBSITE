import React, { useState, useEffect } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Menu,
  X,
  ChevronDown,
  ArrowUpRight,
  ShieldCheck,
  LogOut,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../auth/authContext.jsx';
import { api, resolveMediaUrl } from '../../services/api.js';

const mainLinks = [
  { label: 'Home', path: '/' },
  { label: 'About', path: '/about' },
  { label: 'Events', path: '/events' },
  { label: 'Gallery', path: '/gallery' },
  { label: 'Team', path: '/team' },
  { label: 'Contact', path: '/contact' },
];

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [branding, setBranding] = useState({
    logoUrl: '/assets/aces-logo.jpeg',
    clubName: 'ACES',
    department: 'Computer Engineering',
  });

  const { user, currentUser, isAuthenticated, isSuperAdmin, isAdmin, logout } = useAuth();
  const activeUser = user || currentUser;
  const navigate = useNavigate();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);

    api.content
      .get('branding')
      .then((res) => {
        if (res.success && res.data) {
          setBranding((prev) => ({
            ...prev,
            logoUrl: res.data.logoUrl || prev.logoUrl,
            clubName: res.data.clubName || 'ACES KBTCOE',
            department: res.data.department || prev.department,
          }));
        }
      })
      .catch(() => {});

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const closeMobile = () => {
    setIsMobileOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    setIsUserMenuOpen(false);
    navigate('/');
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isScrolled ? 'py-2 sm:py-3' : 'py-2.5 sm:py-4'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div
            className={`flex items-center justify-between px-3 sm:px-6 h-14 sm:h-16 rounded-xl sm:rounded-2xl transition-all duration-300 border ${
              isScrolled
                ? 'bg-navy-900/90 backdrop-blur-xl border-slate-700/40 shadow-2xl shadow-black/50'
                : 'bg-navy-850/60 backdrop-blur-md border-white/10'
            }`}
          >
            {/* Brand Logo & Title */}
            <Link to="/" onClick={closeMobile} className="flex items-center gap-2.5 sm:gap-3 group">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl overflow-hidden bg-white/5 border border-white/10 flex items-center justify-center p-0.5 group-hover:border-electric-cyan/50 transition-colors">
                <img
                  src={resolveMediaUrl(branding.logoUrl, { variant: 'logo' }) || '/assets/aces-logo.jpeg'}
                  alt="ACES KBTCOE Logo"
                  decoding="async"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.target.style.display = 'none';
                  }}
                />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-heading font-extrabold text-lg text-white tracking-tight">
                    ACES
                  </span>
                  <span className="text-[10px] font-semibold tracking-wider px-1.5 py-0.5 rounded bg-electric-blue/20 text-electric-cyan border border-electric-blue/30">
                    KBTCOE
                  </span>
                </div>
                <span className="text-[9px] uppercase tracking-wider text-slate-400 font-medium hidden sm:block truncate max-w-[170px]">
                  {branding.department}
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1 lg:gap-2">
              {mainLinks.map((link) => (
                <NavLink
                  key={link.path}
                  to={link.path}
                  end={link.path === '/'}
                  className={({ isActive }) =>
                    `px-3.5 py-2 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                      isActive
                        ? 'text-white bg-white/10 shadow-inner'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>

            {/* Desktop Admin Auth & Portal */}
            <div className="hidden md:flex items-center gap-3">
              {isAuthenticated && isAdmin ? (
                <div className="relative">
                  <button
                    onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                    className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-white/5 border border-white/10 hover:border-slate-500 transition-colors"
                  >
                    <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-electric-blue to-electric-indigo text-white flex items-center justify-center text-xs font-bold shadow">
                      {(activeUser?.fullName || activeUser?.name)?.charAt(0).toUpperCase() || 'A'}
                    </div>
                    <span className="text-xs font-semibold text-slate-200 max-w-[100px] truncate">
                      {(activeUser?.fullName || activeUser?.name)?.split(' ')[0]}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[9px] font-bold rounded border ${
                        isSuperAdmin
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          : 'bg-electric-blue/20 text-electric-cyan border-electric-blue/30'
                      }`}
                    >
                      {isSuperAdmin ? 'SUPERADMIN' : 'ADMIN'}
                    </span>
                    <ChevronDown size={13} className="text-slate-400" />
                  </button>

                  <AnimatePresence>
                    {isUserMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 w-56 p-2 rounded-xl bg-navy-850/95 backdrop-blur-2xl border border-slate-700/60 shadow-2xl z-50"
                      >
                        <div className="px-3 py-2 border-b border-white/5 mb-1">
                          <div className="text-xs font-bold text-white truncate">
                            {activeUser?.fullName || activeUser?.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{activeUser?.email}</div>
                        </div>

                        <Link
                          to="/admin"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-amber-300 hover:bg-amber-500/10 transition-colors"
                        >
                          <ShieldCheck size={14} className="text-amber-400" />
                          <span>Open Admin Panel</span>
                        </Link>

                        <button
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-500/10 transition-colors text-left"
                        >
                          <LogOut size={14} />
                          <span>Sign Out</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/login"
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-200 hover:text-white hover:bg-white/10 text-xs font-semibold transition-all"
                  >
                    <Lock size={13} className="text-electric-cyan" />
                    <span>Admin Login</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Menu Button */}
            <div className="flex md:hidden items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMobileOpen(!isMobileOpen)}
                className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
                aria-label="Toggle navigation"
              >
                {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 z-40 bg-navy-950/95 backdrop-blur-2xl pt-24 px-6 pb-8 flex flex-col justify-between overflow-y-auto md:hidden"
          >
            <div className="space-y-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3">
                Navigation
              </div>
              <div className="space-y-1">
                {mainLinks.map((link) => (
                  <NavLink
                    key={link.path}
                    to={link.path}
                    end={link.path === '/'}
                    onClick={closeMobile}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-4 py-3 rounded-xl text-base font-semibold ${
                        isActive
                          ? 'bg-electric-blue/20 text-electric-cyan border border-electric-blue/30'
                          : 'text-slate-200 hover:bg-white/5'
                      }`
                    }
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight size={16} className="text-slate-500" />
                  </NavLink>
                ))}
              </div>
            </div>

            {/* Mobile Admin Portal Bottom CTA */}
            <div className="pt-6 border-t border-white/10 space-y-3">
              {isAuthenticated && isAdmin ? (
                <>
                  <Link
                    to="/admin"
                    onClick={closeMobile}
                    className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-amber-500/20 text-amber-300 font-semibold text-sm border border-amber-500/30"
                  >
                    <ShieldCheck size={16} />
                    <span>
                      Admin Portal ({isSuperAdmin ? 'Superadmin' : 'Event Admin'})
                    </span>
                  </Link>
                  <button
                    onClick={() => {
                      handleLogout();
                      closeMobile();
                    }}
                    className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-rose-400 font-semibold text-xs hover:bg-rose-500/10"
                  >
                    <LogOut size={14} />
                    <span>Sign Out</span>
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={closeMobile}
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-white/5 border border-white/10 text-white font-semibold text-sm"
                >
                  <Lock size={14} className="text-electric-cyan" />
                  <span>Admin Portal Sign In</span>
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default Navbar;
