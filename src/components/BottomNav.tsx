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
    { id: 'profile', label: t('My Car', 'መኪናዬ'), Icon: User },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#101C17]/96 backdrop-blur-md border-t border-[#243E34] pb-safe"
    >
      <div className="grid grid-cols-4 h-[68px] items-center px-2">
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
                className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                  isActive
                    ? 'bg-[#10B981]/22 text-[#10B981]'
                    : 'text-[#8FA89E]'
                }`}
              >
                <Icon
                  className="w-[21px] h-[21px]"
                  strokeWidth={isActive ? 2.4 : 1.9}
                  aria-hidden="true"
                />
                {id === 'token' && hasActiveTicket ? (
                  <span
                    aria-label={t('Active turn', 'ያለ ተራ')}
                    className="absolute top-1 right-3.5 w-2 h-2 rounded-full bg-[#10B981]"
                  />
                ) : null}
              </span>
              <span
                className={`text-[11px] whitespace-nowrap leading-none ${
                  isActive ? 'font-bold text-[#F1F7F4]' : 'font-medium text-[#8FA89E]'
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
