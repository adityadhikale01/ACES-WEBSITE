import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, GraduationCap, Shield } from 'lucide-react';
import { api, resolveMediaUrl } from '../../services/api.js';

export const TeamPreview = () => {
  const [groupPhotoUrl, setGroupPhotoUrl] = useState('/assets/aces-team.jpg');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [staffCoordinators, setStaffCoordinators] = useState([]);
  const [president, setPresident] = useState({
    name: 'Aditya Dhikale',
    designation: 'President',
    academicYear: 'BE',
    department: 'Computer Engineering',
    photoUrl: '/assets/members/President.jpeg',
  });

  useEffect(() => {
    Promise.all([
      api.content.get('branding').catch(() => ({ success: false })),
      api.team.getAll().catch(() => ({ success: false })),
    ]).then(([brandRes, teamRes]) => {
      if (brandRes.success && brandRes.data) {
        if (brandRes.data.groupPhotoUrl) setGroupPhotoUrl(brandRes.data.groupPhotoUrl);
        if (brandRes.data.academicYear) setAcademicYear(brandRes.data.academicYear);
      }
      if (teamRes.success && teamRes.team) {
        if (Array.isArray(teamRes.team.faculty)) {
          setStaffCoordinators(teamRes.team.faculty);
        }
        if (teamRes.team.president) {
          setPresident(teamRes.team.president);
        } else if (Array.isArray(teamRes.team.presidents) && teamRes.team.presidents.length > 0) {
          setPresident(teamRes.team.presidents[0]);
        }
      } else if (teamRes.success && Array.isArray(teamRes.members)) {
        setStaffCoordinators(teamRes.members.filter((m) => m.tier === 'FACULTY'));
        const pres = teamRes.members.find((m) => m.tier === 'PRESIDENT');
        if (pres) setPresident(pres);
      }
    });
  }, []);

  const displayedCoordinators =
    staffCoordinators.length > 0
      ? staffCoordinators
      : [
          {
            name: 'Prof. Staff Coordinator',
            designation: 'Faculty / Staff Coordinator',
            department: 'Computer Engineering',
            academicYear: 'FACULTY',
            photoUrl: '/assets/aces-team.jpg',
          },
        ];

  return (
    <section className="py-12 sm:py-20 bg-navy-900/90 relative border-t border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 sm:mb-14 gap-4 sm:gap-6">
          <div className="space-y-2 sm:space-y-3">
            <div className="flex items-center gap-2 text-electric-cyan text-[11px] sm:text-xs font-bold uppercase tracking-widest">
              <span>03 • THE PEOPLE BEHIND ACES</span>
            </div>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight">
              Committee <span className="text-gradient">Leadership {academicYear}</span>
            </h2>
          </div>
          <Link
            to="/team"
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-electric-cyan hover:text-white transition-colors"
          >
            <span>View Full Hierarchy Directory</span>
            <ArrowUpRight size={15} />
          </Link>
        </div>

        {/* Group Photo (Desktop only — already featured in Hero on mobile) + Staff Coordinator & President */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center mb-6 sm:mb-12">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="hidden lg:block lg:col-span-7 rounded-3xl overflow-hidden border border-white/10 bg-navy-850/80 p-3 shadow-2xl"
          >
            <div className="relative rounded-2xl overflow-hidden aspect-[16/9] bg-navy-900 group">
              <img
                src={resolveMediaUrl(groupPhotoUrl) || '/assets/aces-team.jpg'}
                alt="ACES KBTCOE Full Committee"
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.src = '/assets/aces-team.jpg';
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs">
                <span className="bg-navy-900/90 backdrop-blur-md px-3.5 py-1.5 rounded-lg border border-white/10 text-white font-medium">
                  Official ACES Group Photograph
                </span>
                <span className="text-[11px] text-slate-300 font-semibold hidden sm:inline-block">
                  KBTCOE Campus • Department of Computer Engineering
                </span>
              </div>
            </div>
          </motion.div>

          {/* Staff Coordinator & President Highlight (Dynamically Managed) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Staff / Faculty Coordinator Card(s) */}
            {displayedCoordinators.map((coord, idx) => (
              <motion.div
                key={coord._id || `coord-${idx}`}
                initial={{ opacity: 0, x: 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
                className="glass-card p-5 rounded-2xl border border-emerald-500/25 flex items-center gap-4"
              >
                <div className="w-20 h-20 rounded-2xl overflow-hidden bg-navy-800 border-2 border-emerald-500/40 flex-shrink-0">
                  <img
                    src={resolveMediaUrl(coord.photoUrl) || '/assets/aces-team.jpg'}
                    alt={`${coord.name} - ${coord.designation || 'Staff Coordinator'}`}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.src = '/assets/aces-team.jpg';
                    }}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400 mb-0.5">
                    <GraduationCap size={12} />
                    <span>{coord.designation || 'Staff Coordinator'}</span>
                  </div>
                  <h4 className="text-base font-bold text-white truncate">{coord.name}</h4>
                  <p className="text-xs text-slate-400 truncate">
                    {coord.department || 'Department of Computer Engineering'}
                  </p>
                </div>
              </motion.div>
            ))}

            {/* President Card */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.12 }}
              className="glass-card p-5 rounded-2xl border border-electric-blue/30 flex items-center gap-4"
            >
              <div className="w-20 h-20 rounded-2xl overflow-hidden bg-navy-800 border-2 border-electric-blue/40 flex-shrink-0">
                <img
                  src={resolveMediaUrl(president.photoUrl) || '/assets/members/President.jpeg'}
                  alt={`${president.name} - President`}
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.src = '/assets/members/President.jpeg';
                  }}
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-electric-cyan mb-0.5">
                  <Shield size={12} />
                  <span>{president.designation || 'ACES President'}</span>
                </div>
                <h4 className="text-base font-bold text-white truncate">{president.name}</h4>
                <p className="text-xs text-slate-400 truncate">
                  {president.academicYear || 'BE'} • {president.department || 'Computer Engineering'}
                </p>
              </div>
            </motion.div>

            {/* Meet Full Committee CTA */}
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 text-center space-y-2">
              <p className="text-xs text-slate-300">
                Explore the complete committee hierarchy — Vice Presidents, Execution Leads, Treasurers, and Members.
              </p>
              <Link
                to="/team"
                className="inline-flex items-center gap-1 text-xs font-bold text-electric-cyan hover:text-white transition-colors"
              >
                <span>Explore Full Committee Directory</span>
                <ArrowUpRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
export default TeamPreview;
