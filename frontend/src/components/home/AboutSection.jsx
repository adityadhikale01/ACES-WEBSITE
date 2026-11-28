import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, Code2, Users2, Sparkles, ArrowUpRight } from 'lucide-react';

const pillars = [
  {
    number: '01',
    title: 'LEARN',
    tag: 'Technical Foundation',
    desc: 'Creating continuous opportunities for students to strengthen their foundations in DSA, web architecture, AI, and systems engineering.',
    icon: BookOpen,
    bullets: ['Data Structures & Algorithms', 'AI & Machine Learning', 'Cloud & Emerging Tech', 'Technical Workshops'],
  },
  {
    number: '02',
    title: 'BUILD',
    tag: 'Practical Experience',
    desc: 'Learning becomes powerful when applied. We encourage turning concepts into working software, student projects, and hackathon prototypes.',
    icon: Code2,
    bullets: ['Departmental Hackathons', 'Open Source Projects', 'Web & Mobile Dev', 'Technical Challenges'],
  },
  {
    number: '03',
    title: 'CONNECT',
    tag: 'Student Community',
    desc: 'Bringing computer engineering students together through peer-to-peer mentoring, senior guidance, and alumni industry talks.',
    icon: Users2,
    bullets: ['Peer Code Reviews', 'Senior-Junior Mentorship', 'Alumni Tech Talks', 'Study Circles'],
  },
  {
    number: '04',
    title: 'LEAD',
    tag: 'Real-World Impact',
    desc: 'Nurturing engineering students who take ownership, manage complex initiatives, and create a lasting legacy for the department.',
    icon: Sparkles,
    bullets: ['Event Organization', 'Public Speaking', 'Team Leadership', 'Community Outreach'],
  },
];

export const AboutSection = () => {
  return (
    <section className="py-12 sm:py-20 bg-navy-900/90 relative border-t border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.5 }}
          className="flex flex-col md:flex-row md:items-end justify-between mb-8 sm:mb-14 gap-4 sm:gap-6"
        >
          <div className="space-y-2 sm:space-y-3">
            <div className="flex items-center gap-2 text-electric-cyan text-[11px] sm:text-xs font-bold uppercase tracking-widest">
              <span>01 • ABOUT ACES</span>
            </div>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight">
              More Than <span className="text-gradient">A Committee.</span>
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed">
            A student-driven technical and collaborative community within the Department of Computer Engineering at KBTCOE.
          </p>
        </motion.div>

        {/* Pillars Grid - Compact 2-column on mobile/tablet, 4-column desktop */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          {pillars.map((pillar, index) => {
            const Icon = pillar.icon;
            return (
              <motion.div
                key={pillar.number}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: index * 0.08 }}
                className="glass-card p-3.5 sm:p-6 rounded-xl sm:rounded-2xl flex flex-col justify-between border border-white/10 group"
              >
                <div>
                  <div className="flex items-center justify-between mb-3 sm:mb-5">
                    <span className="text-lg sm:text-2xl font-black text-slate-600 group-hover:text-electric-cyan transition-colors">
                      {pillar.number}
                    </span>
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-electric-cyan group-hover:bg-electric-blue/20 transition-colors">
                      <Icon size={16} />
                    </div>
                  </div>

                  <h3 className="text-base sm:text-xl font-bold text-white mb-0.5 sm:mb-1 group-hover:text-electric-cyan transition-colors">
                    {pillar.title}
                  </h3>
                  <div className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 sm:mb-3">
                    {pillar.tag}
                  </div>

                  <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed sm:mb-4 line-clamp-3 sm:line-clamp-none">
                    {pillar.desc}
                  </p>
                </div>

                <div className="hidden sm:block pt-4 border-t border-white/5 space-y-1.5">
                  {pillar.bullets.map((bullet) => (
                    <div key={bullet} className="flex items-center gap-2 text-[11px] text-slate-300">
                      <div className="w-1.5 h-1.5 rounded-full bg-electric-cyan/60" />
                      <span>{bullet}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Vision Banner */}
        <div className="mt-8 sm:mt-14 p-5 sm:p-8 rounded-2xl bg-gradient-to-r from-navy-850 to-navy-800 border border-slate-700/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <span className="text-[10px] font-bold uppercase tracking-wider text-electric-cyan">
              ACES VISION 2026 - 27
            </span>
            <p className="text-sm sm:text-lg font-medium text-white italic leading-relaxed">
              "Build a community of students who are technically strong, creatively curious, and equipped to lead."
            </p>
          </div>
          <Link
            to="/about"
            className="flex items-center gap-2 px-4 py-2.5 sm:px-5 sm:py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold tracking-wide border border-white/10 transition-colors flex-shrink-0"
          >
            <span>More About ACES</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </section>
  );
};
export default AboutSection;
