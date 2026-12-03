import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, ShieldCheck } from 'lucide-react';
import { api, resolveMediaUrl } from '../../services/api.js';

export function Footer() {
  const [siteInfo, setSiteInfo] = useState({
    clubName: 'ACES KBTCOE',
    fullName: "Computer Engineering Students' Association",
    tagline: 'Where Ideas Meet Innovation.',
    academicYear: '2026 - 27',
    logoUrl: '/assets/aces-logo.jpeg',
    email: 'aces.kbtcoe@gmail.com',
    phone: '+91 253 2571439',
    address: "Dept. of Computer Engineering, MVPS's KBTCOE, Gangapur Road, Nashik - 422013",
  });

  useEffect(() => {
    Promise.all([
      api.content.get('branding').catch(() => ({ success: false })),
      api.content.get('contact_details').catch(() => ({ success: false })),
    ]).then(([brandRes, contactRes]) => {
      const b = brandRes?.data || {};
      const c = contactRes?.data || {};
      setSiteInfo((prev) => ({
        ...prev,
        clubName: b.clubName || prev.clubName,
        fullName: b.fullName || prev.fullName,
        tagline: b.tagline || prev.tagline,
        academicYear: b.academicYear || prev.academicYear,
        logoUrl: b.logoUrl || prev.logoUrl,
        email: c.email || b.contactEmail || prev.email,
        phone: c.phone || b.contactPhone || prev.phone,
        address: c.address || b.officeAddress || prev.address,
      }));
    });
  }, []);

  return (
    <footer className="border-t border-slate-800/80 bg-navy-950/80 backdrop-blur-md pt-10 pb-8 sm:pt-16 sm:pb-12 text-slate-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 sm:gap-10 pb-8 sm:pb-12 border-b border-slate-800/60">
          {/* Brand Info */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl overflow-hidden bg-white/5 border border-white/10 p-0.5">
                <img
                  src={resolveMediaUrl(siteInfo.logoUrl, { variant: 'logo' }) || '/assets/aces-logo.jpeg'}
                  alt={`${siteInfo.clubName} Logo`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <span className="font-heading font-extrabold text-lg text-white tracking-tight">
                  {siteInfo.clubName}
                </span>
                <p className="text-[10px] uppercase tracking-wider text-electric-cyan font-semibold">
                  {siteInfo.fullName}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              The official departmental student club of Computer Engineering at MVPS's KBT College of Engineering,
              Nashik. Empowering students through technical workshops, competitive hackathons, and leadership.
            </p>

            <div className="flex items-center gap-2 pt-2">
              <span className="px-2.5 py-1 text-[10px] font-bold rounded-full bg-slate-800/80 text-slate-300 border border-slate-700/60">
                Term {siteInfo.academicYear}
              </span>
              <span className="text-xs text-slate-500">•</span>
              <span className="text-xs text-slate-400">Learn. Build. Connect. Lead.</span>
            </div>
          </div>

          {/* Quick Navigation */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
              Navigation
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link to="/" className="hover:text-electric-cyan transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-electric-cyan transition-colors">
                  About ACES
                </Link>
              </li>
              <li>
                <Link to="/events" className="hover:text-electric-cyan transition-colors">
                  Departmental Events
                </Link>
              </li>
              <li>
                <Link to="/team" className="hover:text-electric-cyan transition-colors">
                  Committee Team {siteInfo.academicYear}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-electric-cyan transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Events & Gallery */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
              Events & Archive
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link to="/events" className="hover:text-electric-cyan transition-colors">
                  Upcoming & Past Events
                </Link>
              </li>
              <li>
                <Link to="/gallery" className="hover:text-electric-cyan transition-colors">
                  Past Events Gallery
                </Link>
              </li>
              <li>
                <Link
                  to="/login"
                  className="hover:text-amber-300 text-slate-400 transition-colors inline-flex items-center gap-1"
                >
                  <ShieldCheck size={12} />
                  <span>Admin Portal</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact & Institution */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
              Campus Contact
            </h4>
            <div className="space-y-2.5 text-xs text-slate-400">
              <div className="flex items-start gap-2">
                <MapPin size={14} className="text-electric-cyan flex-shrink-0 mt-0.5" />
                <span>{siteInfo.address}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail size={14} className="text-electric-cyan flex-shrink-0" />
                <a href={`mailto:${siteInfo.email}`} className="hover:text-white transition-colors">
                  {siteInfo.email}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Phone size={14} className="text-electric-cyan flex-shrink-0" />
                <span>{siteInfo.phone}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            © 2026-2027 <span className="text-slate-300 font-semibold">{siteInfo.clubName}</span>. All rights reserved.
          </div>
          <div className="flex items-center gap-6">
            <span className="text-slate-500">{siteInfo.tagline}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
