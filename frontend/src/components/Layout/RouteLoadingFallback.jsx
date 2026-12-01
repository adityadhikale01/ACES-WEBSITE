import React from 'react';

export function RouteLoadingFallback({ label = 'Loading ACES KBTCOE...' }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-navy-950 text-slate-200 px-4">
      <div className="text-center space-y-3">
        <div className="w-9 h-9 border-4 border-electric-blue border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-medium text-slate-400 tracking-wide">{label}</p>
      </div>
    </div>
  );
}

export default RouteLoadingFallback;
