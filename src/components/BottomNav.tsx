import type { DriverTab } from '../types';
import { Clock, Fuel, Ticket, User } from 'lucide-react';
import { useLanguage } from '../lib/i18n';

interface BottomNavProps {
  activeTab: DriverTab;
  onSelectTab: (tab: DriverTab) => void;
  hasActiveTicket: boolean;
}

export function BottomNav({ activeTab, onSelectTab, hasActiveTicket }: BottomNavProps) {
  const { t } = useLanguage();

  const mobileTabs: {
    id: DriverTab;
    label: string;
    Icon: typeof Fuel;
  }[] = [
    { id: 'stations', label: t('Fuel', 'ነዳጅ'), Icon: Fuel },
    { id: 'token', label: t('My Turn', 'ተራዬ'), Icon: Ticket },
    { id: 'history', label: t('History', 'ታሪክ'), Icon: Clock },
    { id: 'profile', label: t('Profile', 'መገለጫ'), Icon: User },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/96 backdrop-blur-md border-t border-[#ECECEE] pb-safe"
    >
      <div className="grid grid-cols-4 h-[64px] items-center px-2">
        {mobileTabs.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className="flex flex-col items-center justify-center min-h-[48px] gap-1 active:scale-95 transition-transform cursor-pointer"
            >
              <span
                className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                  isActive ? 'bg-[#FFD400] text-[#111111]' : 'text-[#7A7E87]'
                }`}
              >
                <Icon
                  className="w-[20px] h-[20px]"
                  strokeWidth={isActive ? 2.4 : 1.9}
                  aria-hidden="true"
                />
                {id === 'token' && hasActiveTicket && !isActive ? (
                  <span
                    aria-label={t('Active turn', 'ያለ ተራ')}
                    className="absolute top-0.5 right-2.5 w-2 h-2 rounded-full bg-[#FFD400] ring-2 ring-white"
                  />
                ) : null}
              </span>
              <span
                className={`text-[11px] whitespace-nowrap leading-none ${
                  isActive ? 'font-bold text-[#111111]' : 'font-medium text-[#7A7E87]'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
