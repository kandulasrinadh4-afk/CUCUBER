import React from 'react';
import {
  Home,
  Trophy,
  GraduationCap,
  BellRing,
  Newspaper,
  User,
  Bell,
  Search,
  Moon,
  Sun,
  ShieldAlert,
} from 'lucide-react';
import { UserProfile } from '../types';
import { auth } from '../lib/firebase';
import { updateUserPreferences } from '../services/userService';
import { saveGuestGlobalAlerts } from '../utils/guestGlobalAlerts';
import defaultAvatarImg from '../assets/images/avatar_cricket_fan_1797225722777.jpg';
import cucuberLogo from '../assets/images/cucuber_logo.jpg';

type NavTab = 'home' | 'matches' | 'alerts' | 'news' | 'masterclass' | 'profile';

interface NavbarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  user: UserProfile;
  setUser: React.Dispatch<React.SetStateAction<UserProfile>>;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  unreadCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  user,
  setUser,
  onOpenSearch,
  onOpenNotifications,
  unreadCount,
}) => {
  const isDark = user.theme === 'dark';
  const busyMode = user.preferences.busyMode;

  const toggleTheme = () => {
    setUser((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const toggleBusyMode = async () => {
    const prevBusy = Boolean(user.preferences.busyMode);
    const nextBusy = !prevBusy;

    setUser((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        busyMode: nextBusy,
      },
    }));

    if (auth.currentUser?.uid) {
      try {
        await updateUserPreferences(auth.currentUser.uid, {
          busyModeEnabled: nextBusy,
        });
      } catch (err) {
        console.warn('Could not sync busy mode to Firestore:', err);
        setUser((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            busyMode: prevBusy,
          },
        }));
      }
    } else {
      saveGuestGlobalAlerts({
        ...user.preferences,
        busyMode: nextBusy,
      });
    }
  };

  const navItems: Array<{
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
    { id: 'matches', label: 'Matches', shortLabel: 'Matches', icon: Trophy },
    { id: 'masterclass', label: 'Masterclass', shortLabel: 'Academy', icon: GraduationCap },
    { id: 'alerts', label: 'Alerts', shortLabel: 'Alerts', icon: BellRing },
    { id: 'news', label: 'News', shortLabel: 'News', icon: Newspaper },
    { id: 'profile', label: 'Profile', shortLabel: 'Profile', icon: User },
  ];

  const avatarSrc = user.avatar || defaultAvatarImg;

  return (
    <>
      {/* 1. STICKY TOP BAR — 3-Zone Desktop Layout, Compact Mobile/Tablet Utility Header */}
      <header
        className={`sticky top-0 z-40 w-full border-b backdrop-blur-md transition-colors duration-200 ${
          isDark
            ? 'bg-[#051424]/92 border-slate-800/80 text-white'
            : 'bg-white/92 border-slate-200/90 text-slate-900'
        }`}
      >
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="cricket-tap flex items-center gap-2 sm:gap-2.5 text-left group shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-lg py-1"
            aria-label="CUCUBER Home"
          >
            <img
              src={cucuberLogo}
              alt="CUCUBER"
              className="w-7 h-7 sm:w-9 sm:h-9 object-contain shrink-0 rounded-lg"
            />
            <span
              className={`font-display text-lg sm:text-2xl font-extrabold tracking-wider whitespace-nowrap shrink-0 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              CUCUBER
            </span>
          </button>

          {/* Zone 2: Desktop Primary Navigation (1024px+) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center justify-center gap-1 xl:gap-2 flex-1 min-w-0"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`cricket-tap relative px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                    isActive
                      ? isDark
                        ? 'text-cyan-300 bg-cyan-500/12'
                        : 'text-cyan-800 bg-cyan-50'
                      : isDark
                      ? 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? isDark
                          ? 'text-cyan-400 cricket-nav-pop'
                          : 'text-cyan-700 cricket-nav-pop'
                        : 'opacity-80'
                    }`}
                  />
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      className={`cricket-nav-indicator absolute bottom-0 left-3 right-3 h-0.5 rounded-full ${
                        isDark ? 'bg-cyan-400' : 'bg-cyan-600'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Compact Utility Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Busy Mode Quick Toggle */}
            <button
              type="button"
              onClick={toggleBusyMode}
              title="Busy Mode aggregates notifications into hourly silent digests"
              aria-pressed={busyMode}
              aria-label={busyMode ? 'Busy Mode enabled' : 'Busy Mode disabled'}
              className={`min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-0 px-2 sm:px-3 rounded-lg text-xs font-semibold transition-colors duration-150 border flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                busyMode
                  ? isDark
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                    : 'bg-amber-50 text-amber-900 border-amber-300'
                  : isDark
                  ? 'bg-slate-900/70 text-slate-300 border-slate-700/80 hover:text-white hover:border-slate-600'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:text-slate-950 hover:bg-slate-200/70'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {busyMode ? 'Busy ON' : 'Busy OFF'}
              </span>
            </button>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className={`min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-lg border transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isDark
                  ? 'bg-slate-900/70 border-slate-700/80 text-cyan-400 hover:bg-slate-800'
                  : 'bg-slate-100 border-slate-200 text-amber-700 hover:bg-slate-200/70'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Search */}
            <button
              type="button"
              onClick={onOpenSearch}
              title="Search matches and teams"
              aria-label="Search matches and teams"
              className={`min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-lg border transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isDark
                  ? 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                  : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70 hover:text-slate-950'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Notifications */}
            <button
              type="button"
              onClick={onOpenNotifications}
              title="Notifications"
              aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
              className={`relative min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-lg border transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isDark
                  ? 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                  : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70 hover:text-slate-950'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-cyan-500 text-slate-950 font-mono font-bold text-[10px] flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Profile Avatar */}
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              title="View Profile"
              aria-label="View Profile"
              className={`p-0.5 rounded-full border transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                activeTab === 'profile'
                  ? 'border-cyan-500 ring-2 ring-cyan-500/30'
                  : isDark
                  ? 'border-slate-700 hover:border-slate-500'
                  : 'border-slate-300 hover:border-slate-500'
              }`}
            >
              <img
                src={avatarSrc}
                alt={user.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const target = e.currentTarget;
                  if (target.src !== defaultAvatarImg) {
                    target.src = defaultAvatarImg;
                  }
                }}
                className="w-8 h-8 rounded-full object-cover"
              />
            </button>
          </div>
        </div>
      </header>

      {/* 2. MOBILE & TABLET BOTTOM DOCK (Below 1024px only, safe-area-aware, zero overflow) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none px-2 sm:px-4 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] md:pb-4">
        <nav
          aria-label="Mobile and tablet navigation"
          className={`pointer-events-auto mx-auto w-full max-w-2xl rounded-2xl border backdrop-blur-xl shadow-2xl transition-colors duration-200 ${
            isDark
              ? 'bg-[#091b2e]/95 border-slate-700/80 text-white shadow-black/60'
              : 'bg-white/95 border-slate-200 text-slate-900 shadow-slate-900/10'
          }`}
        >
          <div className="grid grid-cols-6 items-center gap-0.5 p-1 sm:p-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`cricket-tap min-h-[44px] py-1.5 px-0.5 md:px-1 rounded-xl flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                    isActive
                      ? 'bg-cyan-500 text-slate-950 font-bold shadow-xs'
                      : isDark
                      ? 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'cricket-nav-pop' : ''}`} />
                  <span className="text-[10px] md:text-xs font-semibold tracking-tight md:tracking-normal leading-none truncate max-w-full">
                    <span className="md:hidden">{item.shortLabel}</span>
                    <span className="hidden md:inline">{item.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </>
  );
};
