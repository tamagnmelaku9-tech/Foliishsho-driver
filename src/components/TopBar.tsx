import type { DriverTab } from '../types';
import { LogIn, UserCheck } from 'lucide-react';
import { LanguageToggle, useLanguage } from '../lib/i18n';
import { PWAInstallPrompt } from './PWAInstallBanner';

interface TopBarProps {
  activeTab: DriverTab;
  onSelectTab: (tab: DriverTab) => void;
  hasActiveTicket: boolean;
  isSignedIn: boolean;
  userName?: string | null;
  onAuthAction: () => void;
  authBusy: boolean;
}

export function TopBar({
  activeTab,
  onSelectTab,
  hasActiveTicket,
  isSignedIn,
  userName,
  onAuthAction,
  authBusy,
}: TopBarProps) {
  const { t } = useLanguage();

  const navItems: { id: DriverTab; label: string }[] = [
    { id: 'stations', label: t('Stations', 'ማደያዎች') },
    { id: 'token', label: t('My Turn', 'ተራዬ') },
    { id: 'history', label: t('History', 'ታሪክ') },
    { id: 'profile', label: t('Profile', 'መገለጫ') },
  ];

  return (
    <header className="sticky top-0 z-30 h-[58px] md:h-[64px] bg-white/95 backdrop-blur-md border-b border-[#EFEFF2]">
      <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single brand wordmark (Yango-inspired crisp bold display) */}
        <button
          type="button"
          onClick={() => onSelectTab('stations')}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <img
            src="/app-logo.png"
            alt="Foliishsho logo"
            className="w-8 h-8 md:w-9 md:h-9 rounded-xl object-cover shrink-0 shadow-xs"
          />
          <span className="text-[20px] md:text-[22px] font-bold tracking-tight text-[#111111] leading-none">
            ፎሊሾ
          </span>
          <span className="hidden sm:inline text-xs font-bold text-[#111111] bg-[#FFD400] px-1.5 py-0.5 rounded-md leading-none">
            Foliishsho
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links (desktop) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-semibold"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#111111]'
                    : 'text-[#7A7E87] hover:text-[#111111]'
                }`}
              >
                {item.label}
                {item.id === 'token' && hasActiveTicket ? (
                  <span className="ml-1.5 text-xs font-mono tabular-nums text-[#B45309]">
                    (1)
                  </span>
                ) : null}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[19px] h-[3px] rounded-full bg-[#FFD400]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install App + Language + account */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallPrompt variant="button" />
          <LanguageToggle />

          {isSignedIn ? (
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F4F4F5] text-xs md:text-sm font-semibold text-[#111111] hover:bg-[#EBEBEE] transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[120px] md:max-w-[160px]"
            >
              <UserCheck className="w-4 h-4 text-[#111111] shrink-0" aria-hidden="true" />
              <span className="truncate">{userName?.split(' ')[0] || t('Account', 'መለያ')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onAuthAction}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 md:px-4 py-1.5 rounded-xl bg-[#FFD400] text-[#111111] text-xs md:text-sm font-bold hover:bg-[#F5C700] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{authBusy ? '...' : t('Sign In', 'ግባ')}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
