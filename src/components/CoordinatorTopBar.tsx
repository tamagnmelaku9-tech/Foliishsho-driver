import type { CoordinatorTab } from '../types';
import { LogOut } from 'lucide-react';
import { LanguageToggle, useLanguage } from '../lib/i18n';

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
    <header className="sticky top-0 z-30 h-[56px] md:h-[64px] bg-[#0B1411]/92 backdrop-blur-md border-b border-[#243E34]">
      <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('queue')}
          className="text-xl md:text-[22px] font-bold tracking-tight text-[#F1F7F4] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#10B981] transition-colors"
        >
          <span>ፎሊሾ</span>
          <span className="hidden sm:inline text-sm font-medium text-[#769186] ml-1.5">
            Foliishsho
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Coordinator navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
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
                    ? 'text-[#F1F7F4]'
                    : 'text-[#A6BEB4] hover:text-[#F1F7F4]'
                }`}
              >
                {item.label}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-[#10B981]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language + sign out */}
        <div className="flex items-center gap-2 shrink-0">
          <LanguageToggle />

          <button
            type="button"
            onClick={onSignOut}
            aria-label={t('Sign out', 'ውጣ')}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#172922] border border-[#243E34] text-xs md:text-sm font-medium text-[#A6BEB4] hover:text-[#F1F7F4] hover:border-[#325447] transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[140px]"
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
