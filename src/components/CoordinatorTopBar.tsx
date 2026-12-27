import type { CoordinatorTab } from '../types';
import { LogOut } from 'lucide-react';
import { LanguageToggle, useLanguage } from '../lib/i18n';
import { PWAInstallPrompt } from './PWAInstallBanner';

interface CoordinatorTopBarProps {
  activeTab: CoordinatorTab;
  onSelectTab: (tab: CoordinatorTab) => void;
  userName?: string | null;
  onSignOut: () => void;
}

export function CoordinatorTopBar({
  activeTab,
  onSelectTab,
  userName,
  onSignOut,
}: CoordinatorTopBarProps) {
  const { t } = useLanguage();

  const navItems: { id: CoordinatorTab; label: string }[] = [
    { id: 'queue', label: t('Live Queue', 'ቀጥታ ተራ') },
    { id: 'stations', label: t('All Stations', 'ሁሉም ማደያዎች') },
    { id: 'locks', label: t('Daily Locks', 'የቀን መዝጊያዎች') },
  ];

  return (
    <header className="sticky top-0 z-30 h-[58px] md:h-[64px] bg-white/95 backdrop-blur-md border-b border-[#EFEFF2]">
      <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('queue')}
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

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Coordinator navigation"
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

        {/* Zone 3: Install App + Language + sign out */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallPrompt variant="button" />
          <LanguageToggle />

          <button
            type="button"
            onClick={onSignOut}
            aria-label={t('Sign out', 'ውጣ')}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F4F4F5] text-xs md:text-sm font-semibold text-[#111111] hover:bg-[#EBEBEE] transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[140px]"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate hidden sm:inline">
              {userName?.split(' ')[0] || t('Sign out', 'ውጣ')}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
