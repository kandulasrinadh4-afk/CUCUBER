import React from 'react';

export const HomeSkeletons: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const cardBg = isDark
    ? 'bg-[#091b2e] border-slate-800'
    : 'bg-white border-slate-200';
  const blockBg = isDark ? 'bg-slate-800' : 'bg-slate-200';
  const subBlockBg = isDark ? 'bg-slate-800/60' : 'bg-slate-100';

  return (
    <div
      className="space-y-6 sm:space-y-8 animate-pulse"
      aria-busy="true"
      aria-label="Loading Home Dashboard"
    >
      {/* Section 1: Greeting Skeleton */}
      <div className="space-y-2 pb-4 border-b border-slate-800/40">
        <div className={`h-9 w-64 rounded ${blockBg}`} />
        <div className={`h-4 w-80 max-w-full rounded ${subBlockBg}`} />
      </div>

      {/* Section 2: Featured Live Match Skeleton */}
      <div className={`rounded-2xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12 ${cardBg}`}>
        <div className="lg:col-span-8 p-5 sm:p-6 space-y-5">
          <div className="flex justify-between">
            <div className={`h-4 w-44 rounded ${blockBg}`} />
            <div className={`h-3.5 w-28 rounded ${subBlockBg}`} />
          </div>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl ${blockBg}`} />
                <div className={`h-5 w-40 rounded ${blockBg}`} />
              </div>
              <div className={`h-7 w-24 rounded ${blockBg}`} />
            </div>
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl ${blockBg}`} />
                <div className={`h-5 w-36 rounded ${blockBg}`} />
              </div>
              <div className={`h-7 w-24 rounded ${blockBg}`} />
            </div>
          </div>
          <div className={`h-11 w-full rounded-xl ${subBlockBg}`} />
        </div>
        <div className={`lg:col-span-4 min-h-[160px] ${subBlockBg}`} />
      </div>

      {/* Sections 3 & 4: 1 Recent + 1 Upcoming Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {[0, 1].map((idx) => (
          <div key={idx} className={`rounded-2xl border p-5 space-y-4 ${cardBg}`}>
            <div className={`h-3.5 w-40 rounded ${subBlockBg}`} />
            <div className={`h-5 w-48 rounded ${blockBg}`} />
            <div className={`h-5 w-44 rounded ${blockBg}`} />
            <div className={`h-10 w-full rounded-xl ${subBlockBg}`} />
          </div>
        ))}
      </div>

      {/* Section 5: 1 News Highlight Skeleton */}
      <div className={`rounded-2xl border overflow-hidden grid grid-cols-1 md:grid-cols-12 ${cardBg}`}>
        <div className={`md:col-span-5 min-h-[200px] ${subBlockBg}`} />
        <div className="md:col-span-7 p-6 space-y-4">
          <div className={`h-3.5 w-36 rounded ${subBlockBg}`} />
          <div className={`h-7 w-full rounded ${blockBg}`} />
          <div className={`h-4 w-5/6 rounded ${subBlockBg}`} />
          <div className={`h-10 w-36 rounded-xl ${blockBg}`} />
        </div>
      </div>
    </div>
  );
};
