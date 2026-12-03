import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles,
  Shield,
  Award,
  Users,
  Crown,
  ChevronDown,
  GraduationCap,
} from 'lucide-react';
import { FaLinkedin as Linkedin, FaGithub as Github } from 'react-icons/fa';
import { api, resolveMediaUrl } from '../../services/api.js';

export const TeamPage = () => {
  const [team, setTeam] = useState({
    faculty: [],
    president: null,
    presidents: [],
    vicePresident: null,
    vicePresidents: [],
    executives: [],
    committee: [],
    all: [],
  });

  const [groupPhotoUrl, setGroupPhotoUrl] = useState('/assets/aces-team.jpg');
  const [academicYear, setAcademicYear] = useState('2026 - 27');
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('ALL');

  useEffect(() => {
    const fetchTeam = async () => {
      try {
        setLoading(true);
        const [res, brandRes] = await Promise.all([
          api.team.getAll(),
          api.content.get('branding').catch(() => ({ success: false })),
        ]);

        if (res.success && res.team) {
          setTeam({
            faculty: res.team.faculty || [],
            president: res.team.president || null,
            presidents: res.team.presidents?.length
              ? res.team.presidents
              : res.team.president
              ? [res.team.president]
              : [],
            vicePresident: res.team.vicePresident || null,
            vicePresidents: res.team.vicePresidents?.length
              ? res.team.vicePresidents
              : res.team.vicePresident
              ? [res.team.vicePresident]
              : [],
            executives: res.team.executives || [],
            committee: res.team.committee || [],
            all: res.team.all || [],
          });
        } else if (res.success && res.members) {
          const faculty = res.members.filter((m) => m.tier === 'FACULTY');
          const presidents = res.members.filter((m) => m.tier === 'PRESIDENT');
          const vps = res.members.filter((m) => m.tier === 'VICE_PRESIDENT');
          const execs = res.members.filter((m) => m.tier === 'EXECUTIVE');
          const comm = res.members.filter(
            (m) => !['FACULTY', 'PRESIDENT', 'VICE_PRESIDENT', 'EXECUTIVE'].includes(m.tier)
          );
          setTeam({
            faculty,
            president: presidents[0] || null,
            presidents,
            vicePresident: vps[0] || null,
            vicePresidents: vps,
            executives: execs,
            committee: comm,
            all: res.members,
          });
        }

        if (brandRes.success && brandRes.data) {
          if (brandRes.data.groupPhotoUrl) setGroupPhotoUrl(brandRes.data.groupPhotoUrl);
          if (brandRes.data.academicYear) setAcademicYear(brandRes.data.academicYear);
        }
      } catch (err) {
        console.error('Failed to load team data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTeam();
  }, []);

  const faculty = team.faculty || [];
  const presidents = team.presidents.length > 0 ? team.presidents : [defaultPresident];
  const vicePresidents = team.vicePresidents.length > 0 ? team.vicePresidents : [defaultVicePresident];
  const executives = team.executives.length > 0 ? team.executives : defaultExecutives;
  const committee = team.committee.length > 0 ? team.committee : defaultCommitteeMembers;

  return (
    <div className="pt-20 sm:pt-28 pb-14 sm:pb-24 min-h-screen">
      {/* Page Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        <div className="max-w-3xl space-y-3 sm:space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] sm:text-xs text-electric-cyan font-semibold">
            <Sparkles size={13} />
            <span>OFFICIAL COMMITTEE HIERARCHY • {academicYear}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-tight">
            Meet the <span className="text-gradient">Team Behind ACES</span>
          </h1>

          <p className="text-xs sm:text-base lg:text-lg text-slate-300 leading-relaxed font-normal">
            Official departmental student leadership, execution leads, and committee members driving ACES KBTCOE initiatives.
          </p>
        </div>
      </section>

      {/* Prominent Full Committee Photograph */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 sm:pb-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="rounded-2xl sm:rounded-3xl overflow-hidden border border-white/15 bg-navy-850/80 p-2 sm:p-3 shadow-2xl"
        >
          <div className="relative rounded-2xl overflow-hidden aspect-[16/9] sm:aspect-[21/9] bg-navy-900 group">
            <img
              src={resolveMediaUrl(groupPhotoUrl) || '/assets/aces-team.jpg'}
              alt="ACES KBTCOE Official Committee Group Photograph"
              decoding="async"
              fetchPriority="high"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-transparent to-transparent" />

            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs">
              <span className="bg-navy-900/90 backdrop-blur-md px-3.5 py-1.5 rounded-lg border border-white/10 text-white font-medium">
                ACES KBTCOE Committee • {academicYear}
              </span>
              <span className="text-slate-300 font-semibold hidden sm:inline-block">
                MVPS's KBT College of Engineering, Nashik
              </span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Quick Navigation Filter Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8 sm:mb-12">
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto flex-nowrap sm:flex-wrap sm:justify-center scrollbar-none p-1.5 sm:p-2 rounded-2xl bg-navy-900/80 border border-white/10 max-w-3xl mx-auto backdrop-blur-md">
          <button
            onClick={() => setActiveFilter('ALL')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap flex-shrink-0 transition-all ${
              activeFilter === 'ALL'
                ? 'bg-gradient-to-r from-electric-blue to-electric-indigo text-white shadow-lg shadow-electric-blue/20'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            All Hierarchy
          </button>
          {faculty.length > 0 && (
            <button
              onClick={() => setActiveFilter('FACULTY')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeFilter === 'FACULTY'
                  ? 'bg-gradient-to-r from-electric-blue to-electric-indigo text-white shadow-lg shadow-electric-blue/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              Faculty Coordinators ({faculty.length})
            </button>
          )}
          <button
            onClick={() => setActiveFilter('PRESIDENT')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeFilter === 'PRESIDENT'
                ? 'bg-gradient-to-r from-electric-blue to-electric-indigo text-white shadow-lg shadow-electric-blue/20'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            President
          </button>
          <button
            onClick={() => setActiveFilter('VICE_PRESIDENT')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeFilter === 'VICE_PRESIDENT'
                ? 'bg-gradient-to-r from-electric-blue to-electric-indigo text-white shadow-lg shadow-electric-blue/20'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            Vice Presidents ({vicePresidents.length})
          </button>
          <button
            onClick={() => setActiveFilter('EXECUTIVE')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeFilter === 'EXECUTIVE'
                ? 'bg-gradient-to-r from-electric-blue to-electric-indigo text-white shadow-lg shadow-electric-blue/20'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            Execution Team ({executives.length})
          </button>
          <button
            onClick={() => setActiveFilter('COMMITTEE')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeFilter === 'COMMITTEE'
                ? 'bg-gradient-to-r from-electric-blue to-electric-indigo text-white shadow-lg shadow-electric-blue/20'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            Members ({committee.length})
          </button>
        </div>
      </section>

      {loading && (
        <div className="max-w-7xl mx-auto px-4 py-12 text-center text-xs text-slate-400">
          Loading ACES Team Hierarchy...
        </div>
      )}

      {/* OPTIONAL: FACULTY COORDINATORS */}
      {!loading && faculty.length > 0 && (activeFilter === 'ALL' || activeFilter === 'FACULTY') && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center space-y-2 mb-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              <GraduationCap size={14} />
              <span>FACULTY ADVISORY</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Faculty <span className="text-gradient">Coordinators</span>
            </h2>
          </div>

          <div
            className={`grid gap-6 max-w-4xl mx-auto ${
              faculty.length === 1 ? 'grid-cols-1 max-w-md' : 'grid-cols-1 md:grid-cols-2'
            }`}
          >
            {faculty.map((fac) => (
              <div
                key={fac._id || fac.name}
                className="glass-card p-6 rounded-3xl border border-emerald-500/30 flex items-center gap-5"
              >
                <div className="w-24 h-24 rounded-2xl overflow-hidden bg-navy-800 border-2 border-emerald-500/40 flex-shrink-0">
                  <img
                    src={resolveMediaUrl(fac.photoUrl) || '/assets/aces-team.jpg'}
                    alt={fac.name}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300">
                    {fac.designation || fac.role || 'Faculty Coordinator'}
                  </span>
                  <h3 className="text-lg font-bold text-white truncate">{fac.name}</h3>
                  <p className="text-xs text-slate-400">{fac.department || 'Computer Engineering'}</p>
                  {fac.bio && <p className="text-xs text-slate-300 line-clamp-2 pt-1">{fac.bio}</p>}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-center my-6">
            <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-electric-cyan">
              <ChevronDown size={16} />
            </div>
          </div>
        </section>
      )}

      {/* 1. PRESIDENT (TIER 1) */}
      {!loading && (activeFilter === 'ALL' || activeFilter === 'PRESIDENT') && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center space-y-2 mb-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold uppercase tracking-wider">
              <Crown size={14} className="text-amber-400" />
              <span>CLUB PRESIDENT • TIER 1 LEADERSHIP</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Presidential <span className="text-gradient">Leadership</span>
            </h2>
          </div>

          <div className="max-w-3xl mx-auto space-y-6">
            {presidents.map((president) => (
              <motion.div
                key={president._id || president.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5 }}
                className="relative glass-card p-8 sm:p-10 rounded-3xl border border-electric-cyan/30 shadow-2xl shadow-electric-cyan/10"
              >
                <div className="absolute top-0 right-0 w-64 h-64 bg-electric-cyan/10 rounded-full blur-3xl pointer-events-none" />

                <div className="flex flex-col md:flex-row items-center gap-8 relative z-10">
                  {/* Portrait */}
                  <div className="relative flex-shrink-0">
                    <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-2xl overflow-hidden bg-navy-800 border-2 border-electric-cyan/50 shadow-xl shadow-electric-cyan/20">
                      <img
                        src={resolveMediaUrl(president.photoUrl) || '/assets/members/President.jpeg'}
                        alt={`${president.name} - President`}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-navy-950 font-black text-[10px] tracking-wider uppercase flex items-center gap-1 shadow-md whitespace-nowrap">
                      <Crown size={11} />
                      <span>{president.designation || president.role || 'PRESIDENT'}</span>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="space-y-3 text-center md:text-left flex-1 min-w-0">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-electric-blue/20 text-electric-cyan border border-electric-blue/30">
                      <Shield size={12} />
                      <span>ACES KBTCOE</span>
                    </div>

                    <h3 className="text-2xl sm:text-3xl font-black text-white truncate">
                      {president.name}
                    </h3>

                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs text-slate-400">
                      <span className="font-semibold text-slate-200">
                        {president.academicYear || 'BE'} {president.department || 'Computer Engineering'}
                      </span>
                    </div>

                    {president.bio && (
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed pt-1 font-normal">
                        {president.bio}
                      </p>
                    )}

                    {(president.linkedinUrl || president.githubUrl) && (
                      <div className="pt-2 flex items-center justify-center md:justify-start gap-2">
                        {president.linkedinUrl && (
                          <a
                            href={president.linkedinUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-300 hover:bg-blue-600 hover:text-white text-xs font-semibold transition-colors"
                          >
                            <Linkedin size={13} />
                            <span>LinkedIn</span>
                          </a>
                        )}
                        {president.githubUrl && (
                          <a
                            href={president.githubUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 text-xs font-semibold transition-colors"
                          >
                            <Github size={13} />
                            <span>GitHub</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="flex justify-center my-6">
            <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-electric-cyan">
              <ChevronDown size={16} />
            </div>
          </div>
        </section>
      )}

      {/* 2. VICE PRESIDENTS (TIER 2) */}
      {!loading && (activeFilter === 'ALL' || activeFilter === 'VICE_PRESIDENT') && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center space-y-2 mb-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-xs font-bold uppercase tracking-wider">
              <Award size={14} className="text-indigo-400" />
              <span>VICE PRESIDENTS • TIER 2 COUNCIL</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Vice Presidential <span className="text-gradient">Leadership</span>
            </h2>
          </div>

          <div
            className={`grid gap-6 max-w-5xl mx-auto ${
              vicePresidents.length === 1
                ? 'grid-cols-1 max-w-md'
                : vicePresidents.length === 2
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1 md:grid-cols-3'
            }`}
          >
            {vicePresidents.map((vp) => (
              <motion.div
                key={vp._id || vp.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5 }}
                className="glass-card p-6 rounded-3xl border border-indigo-500/30 shadow-xl shadow-indigo-500/10 flex flex-col items-center text-center"
              >
                <div className="relative mb-4">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden bg-navy-800 border-2 border-indigo-500/40 shadow-lg shadow-indigo-500/10">
                    <img
                      src={resolveMediaUrl(vp.photoUrl) || '/assets/members/VicePresident.png'}
                      alt={`${vp.name} - Vice President`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white font-extrabold text-[9px] tracking-wider uppercase shadow whitespace-nowrap">
                    {vp.designation || vp.role || 'VICE PRESIDENT'}
                  </div>
                </div>

                <div className="space-y-1.5 w-full">
                  <h3 className="text-lg font-bold text-white truncate">{vp.name}</h3>
                  <p className="text-xs text-slate-400">
                    {vp.academicYear || 'BE'} • {vp.department || 'Computer Engineering'}
                  </p>
                  {vp.bio && (
                    <p className="text-xs text-slate-300 leading-relaxed font-normal line-clamp-3 pt-1">
                      {vp.bio}
                    </p>
                  )}

                  {(vp.linkedinUrl || vp.githubUrl) && (
                    <div className="pt-2 flex items-center justify-center gap-2">
                      {vp.linkedinUrl && (
                        <a
                          href={vp.linkedinUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="w-7 h-7 rounded-lg flex items-center justify-center bg-blue-600/20 text-blue-300 hover:bg-blue-600 hover:text-white transition-colors"
                          title="LinkedIn"
                        >
                          <Linkedin size={13} />
                        </a>
                      )}
                      {vp.githubUrl && (
                        <a
                          href={vp.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
                          title="GitHub"
                        >
                          <Github size={13} />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </div>

          <div className="flex justify-center my-6">
            <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-electric-cyan">
              <ChevronDown size={16} />
            </div>
          </div>
        </section>
      )}

      {/* 3. EXECUTION TEAM (TIER 3) */}
      {!loading && (activeFilter === 'ALL' || activeFilter === 'EXECUTIVE') && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="space-y-2 mb-8 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-electric-blue/10 border border-electric-blue/30 text-electric-cyan text-xs font-bold uppercase tracking-wider">
              <Users size={14} className="text-electric-cyan" />
              <span>EXECUTION TEAM • TIER 3 LEADS</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Execution Team <span className="text-gradient">& Officers</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {executives.map((member, idx) => (
              <motion.div
                key={member._id || member.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: idx * 0.04 }}
                className="glass-card p-6 rounded-2xl border border-white/10 flex flex-col justify-between group hover:border-electric-blue/40 transition-all"
              >
                <div>
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-16 h-16 rounded-2xl overflow-hidden bg-navy-800 border-2 border-white/10 flex-shrink-0">
                      <img
                        src={resolveMediaUrl(member.photoUrl) || '/assets/aces-team.jpg'}
                        alt={member.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-electric-blue/15 text-electric-cyan border border-electric-blue/30 inline-block mb-1">
                        {member.designation || member.role || 'EXECUTION LEAD'}
                      </span>
                      <h4 className="text-base font-bold text-white truncate">
                        {member.name}
                      </h4>
                      <p className="text-xs text-slate-400">
                        {member.academicYear || 'TE'} • {member.department || 'Computer Engineering'}
                      </p>
                    </div>
                  </div>

                  {member.bio && (
                    <p className="text-xs text-slate-300 leading-relaxed font-normal mb-4 line-clamp-3">
                      {member.bio}
                    </p>
                  )}
                </div>

                {(member.linkedinUrl || member.githubUrl) && (
                  <div className="pt-3 border-t border-white/5 flex items-center justify-end gap-2">
                    {member.linkedinUrl && (
                      <a
                        href={member.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/5 text-slate-400 hover:text-white hover:bg-electric-blue/30 transition-colors"
                      >
                        <Linkedin size={13} />
                      </a>
                    )}
                    {member.githubUrl && (
                      <a
                        href={member.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/5 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
                      >
                        <Github size={13} />
                      </a>
                    )}
                  </div>
                )}
              </motion.div>
            ))}
          </div>

          <div className="flex justify-center my-6">
            <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-electric-cyan">
              <ChevronDown size={16} />
            </div>
          </div>
        </section>
      )}

      {/* 4. COMMITTEE MEMBERS (TIER 4) */}
      {!loading && (activeFilter === 'ALL' || activeFilter === 'COMMITTEE') && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="space-y-2 mb-8 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-slate-300 text-xs font-bold uppercase tracking-wider">
              <Users size={14} className="text-slate-400" />
              <span>COMMITTEE MEMBERS • TIER 4</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Committee <span className="text-gradient">Members</span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {committee.map((member, i) => (
              <motion.div
                key={member._id || i}
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35, delay: (i % 6) * 0.03 }}
                className="glass-card p-3.5 rounded-2xl border border-white/10 text-center space-y-2.5 flex flex-col justify-between"
              >
                <div>
                  <div className="w-20 h-20 mx-auto rounded-xl overflow-hidden bg-navy-800 border border-white/10">
                    <img
                      src={member.photoUrl || '/assets/aces-team.jpg'}
                      alt={member.name}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>

                  <div className="min-w-0 pt-2">
                    <h5 className="text-xs font-bold text-white truncate">
                      {member.name}
                    </h5>
                    <span className="text-[10px] text-electric-cyan block truncate">
                      {member.designation || member.role || 'Committee Member'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-white/5 pt-1.5 text-[9px] font-semibold text-slate-500 uppercase">
                  <span>{member.academicYear || 'SE'} • Computer</span>
                  <div className="flex items-center gap-1">
                    {member.linkedinUrl && (
                      <a href={member.linkedinUrl} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-blue-400">
                        <Linkedin size={10} />
                      </a>
                    )}
                    {member.githubUrl && (
                      <a href={member.githubUrl} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-white">
                        <Github size={10} />
                      </a>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

// Fallback data if database connection is cold
const defaultPresident = {
  name: 'Aditya Dhikale',
  role: 'PRESIDENT',
  designation: 'President',
  tier: 'PRESIDENT',
  department: 'Computer Engineering',
  academicYear: 'BE',
  bio: 'Leading ACES 2026-27 to build a vibrant culture of learning, building, and innovation within the department.',
  photoUrl: '/assets/members/President.jpeg',
};

const defaultVicePresident = {
  name: 'Sammpana Kasar',
  role: 'VICE PRESIDENT',
  designation: 'Vice President',
  tier: 'VICE_PRESIDENT',
  department: 'Computer Engineering',
  academicYear: 'BE',
  bio: 'Spearheading departmental initiatives, student mentorship, and strategic community outreach.',
  photoUrl: '/assets/members/VicePresident.png',
};

const defaultExecutives = [
  {
    name: 'Ayush Talekar',
    role: 'TREASURER',
    designation: 'Treasurer',
    tier: 'EXECUTIVE',
    department: 'Computer Engineering',
    academicYear: 'TE',
    bio: 'Managing club finances, budgeting for flagship events, and resource management.',
    photoUrl: '/assets/members/AyushTalekar(Treasurer).jpg',
  },
  {
    name: 'Khushi Mansuri',
    role: 'EVENT COORDINATOR',
    designation: 'Event Coordinator',
    tier: 'EXECUTIVE',
    department: 'Computer Engineering',
    academicYear: 'TE',
    bio: 'Coordinating workshops, competitions, and technical logistics across the academic year.',
    photoUrl: '/assets/members/KhushiMansuri(Event Coordinator).png',
  },
  {
    name: 'Yash Patil',
    role: 'EVENT COORDINATOR',
    designation: 'Event Coordinator',
    tier: 'EXECUTIVE',
    department: 'Computer Engineering',
    academicYear: 'TE',
    bio: 'Organizing seamless technical sessions, scheduling, and on-ground execution.',
    photoUrl: '/assets/members/yash_Patil(Event Coordinator).jpg',
  },
];

const defaultCommitteeMembers = [
  { name: 'Arjun Patil', photoUrl: '/assets/members/arjun_patil.jpg', academicYear: 'TE' },
  { name: 'Atharva Vispute', photoUrl: '/assets/members/Atharva_vispute.png', academicYear: 'SE' },
];

export default TeamPage;
