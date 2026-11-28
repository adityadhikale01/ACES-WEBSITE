import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Lock, Mail, AlertCircle, ArrowRight, ShieldCheck, Calendar } from "lucide-react";
import { useAuth } from "../../auth/authContext.jsx";
import { isValidEmail } from "../../utils/formValidation.js";

export const LoginPage = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/admin", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError("Please enter a valid admin email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    try {
      setLoading(true);
      await login(email.trim(), password);
      navigate("/admin");
    } catch (err) {
      setError(err.message || "Invalid admin credentials");
    } finally {
      setLoading(false);
    }
  };

  const fillSuperAdmin = () => {
    setEmail("aces.kbtcoe@gmail.com");
    setPassword("AcesAdmin@2026");
  };

  const fillEventAdmin = () => {
    setEmail("events.admin@kbtcoe.org");
    setPassword("AcesEvent@2026");
  };

  return (
    <div className="pt-28 pb-20 min-h-screen flex items-center justify-center px-4 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="glass-card p-5 sm:p-8 rounded-2xl sm:rounded-3xl border border-white/10 shadow-2xl relative">
          <div className="text-center space-y-2 mb-8">
            <div className="w-12 h-12 rounded-2xl bg-electric-blue/15 border border-electric-blue/30 text-electric-cyan flex items-center justify-center mx-auto mb-3">
              <ShieldCheck size={24} />
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">ACES Admin Portal</h1>
            <p className="text-xs text-slate-400">
              Authorized access for <strong className="text-slate-200">Superadmin</strong> (Full Website) and{" "}
              <strong className="text-slate-200">Event Admin</strong> (Operations Desk).
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs mb-6 flex items-center gap-2">
              <AlertCircle size={15} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Admin Email</label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  required
                  placeholder="admin@kbtcoe.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white placeholder-slate-600 focus:outline-none focus:border-electric-cyan"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Password</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-navy-950 border border-white/10 text-white placeholder-slate-600 focus:outline-none focus:border-electric-cyan"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-electric-blue to-electric-indigo text-white font-bold text-xs shadow-lg shadow-electric-blue/30 hover:shadow-electric-blue/50 transition-all flex items-center justify-center gap-2"
              >
                <span>{loading ? "Signing In..." : "Sign In to Admin Panel"}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </form>

          {/* Development Quick-Fill Reference Box (Automatically stripped from production Vite builds) */}
          {import.meta.env.DEV && (
            <div className="mt-6 space-y-2.5">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-[11px] text-slate-400 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                    <ShieldCheck size={13} />
                    <span>Superadmin (Full Access)</span>
                  </span>
                  <button
                    type="button"
                    onClick={fillSuperAdmin}
                    className="text-electric-cyan font-bold hover:underline"
                  >
                    Auto-fill
                  </button>
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  aces.kbtcoe@gmail.com / AcesAdmin@2026
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-[11px] text-slate-400 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-electric-cyan flex items-center gap-1.5">
                    <Calendar size={13} />
                    <span>Event Admin (Operations Desk)</span>
                  </span>
                  <button
                    type="button"
                    onClick={fillEventAdmin}
                    className="text-electric-cyan font-bold hover:underline"
                  >
                    Auto-fill
                  </button>
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  events.admin@kbtcoe.org / AcesEvent@2026
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default LoginPage;
