import React from 'react';
import { getGreetingByLocalTime } from './matchFormatters';

interface GreetingSectionProps {
  userName?: string;
  isDark: boolean;
}

export const GreetingSection: React.FC<GreetingSectionProps> = ({
  userName,
  isDark,
}) => {
  const greeting = getGreetingByLocalTime();
  const cleanName = userName?.trim();
  const hasPersonalName = Boolean(cleanName && cleanName !== 'Cricket Fan');

  const todayLabel = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(new Date());

  return (
    <section
      aria-label="Personalised Greeting"
      className={`pb-4 border-b flex flex-col sm:flex-row sm:items-end justify-between gap-2 ${
        isDark ? 'border-slate-800/80' : 'border-slate-200/90'
      }`}
    >
      <div className="space-y-1">
        <h1
          className={`font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-none text-balance ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
        >
          {greeting}
          {hasPersonalName ? `, ${cleanName}` : ''}
        </h1>
        <p
          className={`text-xs sm:text-sm ${
            isDark ? 'text-slate-400' : 'text-slate-600'
          }`}
        >
          Live matchdesk, latest headline result, and what is next in world cricket.
        </p>
      </div>

      <p
        className={`text-xs font-mono tabular-nums shrink-0 ${
          isDark ? 'text-slate-500' : 'text-slate-500'
        }`}
      >
        {todayLabel}
      </p>
    </section>
  );
};
