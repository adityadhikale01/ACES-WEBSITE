import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, Sparkles, Users } from 'lucide-react';
import { api, resolveMediaUrl } from '../../services/api.js';

export const Hero = () => {
  const canvasRef = useRef(null);
  const [branding, setBranding] = useState({
    groupPhotoUrl: '/assets/aces-team.jpg',
    clubName: 'ACES KBTCOE',
    department: 'Department of Computer Engineering',
    college: 'KBTCOE Nashik',
    tagline: 'Where Ideas Meet Innovation.',
    heroDescription:
      'Discover departmental activities, technical workshops, competitive hackathons, and the engineering student community that makes ACES KBTCOE happen.',
    academicYear: '2026-27',
  });

  useEffect(() => {
    const fetchBranding = async () => {
      try {
        const res = await api.content.get('branding');
        if (res.success && res.data) {
          setBranding((prev) => ({
            ...prev,
            groupPhotoUrl: res.data.groupPhotoUrl || prev.groupPhotoUrl,
            clubName: res.data.clubName || prev.clubName,
            department: res.data.department || prev.department,
            college: res.data.college || prev.college,
            tagline: res.data.tagline || prev.tagline,
            heroDescription: res.data.heroDescription || prev.heroDescription,
            academicYear: res.data.academicYear || prev.academicYear,
          }));
        }
      } catch {
        // Fallback defaults
      }
    };
    fetchBranding();
  }, []);

  // Subtle animated technical particle constellation background
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId;
    let isVisible = true;
    let isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth);
    let height = (canvas.height = canvas.parentElement?.clientHeight || 650);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.height = canvas.parentElement?.clientHeight || 650;
    };
    window.addEventListener('resize', handleResize);

    const particles = [];
    const particleCount = Math.min(Math.floor(width / 22), 45);
    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        radius: Math.random() * 1.5 + 0.8,
        alpha: Math.random() * 0.4 + 0.15,
      });
    }

    const render = () => {
      if (!isVisible || !isTabVisible) {
        animationFrameId = null;
        return;
      }

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const distSq = dx * dx + dy * dy;

          if (distSq < 12100) {
            const dist = Math.sqrt(distSq);
            ctx.beginPath();
            ctx.strokeStyle = `rgba(56, 189, 248, ${0.12 * (1 - dist / 110)})`;
            ctx.lineWidth = 0.6;
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }

      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(96, 165, 250, ${p.alpha})`;
        ctx.fill();
      });

      animationFrameId = requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (!animationFrameId && isVisible && isTabVisible) {
        render();
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            isVisible = Boolean(entry?.isIntersecting);
            if (isVisible) startLoop();
          })
        : null;
    if (observer) observer.observe(canvas);

    const handleVisibility = () => {
      isTabVisible = !document.hidden;
      if (isTabVisible) startLoop();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (observer) observer.disconnect();
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, []);

  const taglineWords = branding.tagline.trim().split(' ');
  const lastWord = taglineWords.length > 1 ? taglineWords.pop() : '';
  const leadWords = taglineWords.join(' ');

  return (
    <section className="relative lg:min-h-[88vh] flex items-center justify-center pt-24 pb-10 sm:pt-28 sm:pb-16 overflow-hidden">
      {/* Background Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 pointer-events-none opacity-60 z-0"
      />

      {/* Atmospheric Radial Gradients */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-electric-blue/15 rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute top-1/3 left-1/3 w-[300px] h-[250px] bg-electric-cyan/10 rounded-full blur-[100px] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 lg:gap-8 items-center">
          {/* Left Text Content */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-6 text-center lg:text-left">
            {/* Pill Header */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-white/5 border border-white/10 text-[10px] sm:text-xs text-slate-300 backdrop-blur-md"
            >
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-electric-cyan animate-pulse" />
              <span className="font-semibold text-slate-200">{branding.department}</span>
              <span className="text-slate-500 hidden sm:inline">•</span>
              <span className="text-electric-cyan hidden sm:inline">{branding.college}</span>
            </motion.div>

            {/* Main Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="text-3xl sm:text-5xl lg:text-6xl xl:text-7xl font-extrabold tracking-tight text-white leading-[1.08]"
            >
              {leadWords} <br className="hidden sm:inline" />
              <span className="text-gradient">{lastWord || branding.tagline}</span>
            </motion.h1>

            {/* Supporting Copy */}
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-xs sm:text-base lg:text-lg text-slate-300/90 max-w-xl mx-auto lg:mx-0 leading-relaxed font-normal line-clamp-3 sm:line-clamp-none"
            >
              {branding.heroDescription}
            </motion.p>

            {/* CTAs & Metrics */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="pt-1 sm:pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-3 sm:gap-4"
            >
              <Link
                to="/events"
                className="flex items-center justify-center gap-2 px-5 py-2.5 sm:px-6 sm:py-3.5 rounded-xl bg-gradient-to-r from-electric-blue to-electric-indigo text-white font-bold text-xs sm:text-sm shadow-lg shadow-electric-blue/30 hover:shadow-electric-blue/50 hover:-translate-y-0.5 transition-all"
              >
                <span>Explore Events</span>
                <ArrowUpRight size={15} />
              </Link>

              <Link
                to="/about"
                className="flex items-center justify-center gap-2 px-4 py-2.5 sm:px-6 sm:py-3.5 rounded-xl bg-white/5 border border-white/10 text-white font-semibold text-xs sm:text-sm hover:bg-white/10 hover:border-slate-500 transition-all"
              >
                <span>Discover ACES</span>
                <Sparkles size={14} className="text-electric-cyan" />
              </Link>
            </motion.div>

            {/* Four Pillars Micro-Bar */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.4 }}
              className="pt-4 sm:pt-6 flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-5 text-[10px] sm:text-xs text-slate-400 border-t border-white/5"
            >
              <span className="flex items-center gap-1 font-medium">
                <span className="text-electric-cyan font-bold">01</span> LEARN
              </span>
              <span className="text-slate-600">/</span>
              <span className="flex items-center gap-1 font-medium">
                <span className="text-electric-cyan font-bold">02</span> BUILD
              </span>
              <span className="text-slate-600">/</span>
              <span className="flex items-center gap-1 font-medium">
                <span className="text-electric-cyan font-bold">03</span> CONNECT
              </span>
              <span className="text-slate-600">/</span>
              <span className="flex items-center gap-1 font-medium">
                <span className="text-electric-cyan font-bold">04</span> LEAD
              </span>
            </motion.div>
          </div>

          {/* Right Visual: Main Club Image Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="lg:col-span-5 relative"
          >
            <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-navy-850/70 p-2 sm:p-3 shadow-2xl shadow-black/80">
              <div className="relative rounded-xl overflow-hidden aspect-[4/3] bg-navy-900 group">
                <img
                  src={resolveMediaUrl(branding.groupPhotoUrl) || '/assets/aces-team.jpg'}
                  alt={`${branding.clubName} Team ${branding.academicYear}`}
                  decoding="async"
                  fetchPriority="high"
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-transparent to-transparent" />

                {/* Card Overlay Badge */}
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
                  <div className="bg-navy-900/90 backdrop-blur-md px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg border border-white/10 text-white font-medium flex items-center gap-1.5 truncate">
                    <Users size={13} className="text-electric-cyan flex-shrink-0" />
                    <span className="truncate">ACES Committee {branding.academicYear}</span>
                  </div>
                  <Link
                    to="/team"
                    className="bg-electric-blue/90 hover:bg-electric-blue text-white px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg font-semibold flex items-center gap-1 transition-colors flex-shrink-0"
                  >
                    <span>Team</span>
                    <ArrowUpRight size={12} />
                  </Link>
                </div>
              </div>

              {/* Quick stats ribbon */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mt-2 sm:mt-3 pt-2 border-t border-white/5 text-center">
                <div className="p-1.5 sm:p-2 rounded-lg bg-white/5">
                  <div className="text-sm sm:text-base font-bold text-white">50+</div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400 uppercase tracking-wider">Members</div>
                </div>
                <div className="p-1.5 sm:p-2 rounded-lg bg-white/5">
                  <div className="text-sm sm:text-base font-bold text-electric-cyan">03</div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400 uppercase tracking-wider">Flagships</div>
                </div>
                <div className="p-1.5 sm:p-2 rounded-lg bg-white/5">
                  <div className="text-sm sm:text-base font-bold text-amber-400">100%</div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400 uppercase tracking-wider">Student-Led</div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
export default Hero;
