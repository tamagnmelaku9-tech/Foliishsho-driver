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
    { id: 'stations', label: t('Stations', 'ማደያዎች'), Icon: Fuel },
    { id: 'token', label: t('My Token', 'ቶከኔ'), Icon: Ticket },
    { id: 'history', label: t('History', 'ታሪክ'), Icon: Clock },
    { id: 'profile', label: t('Profile', 'መገለጫ'), Icon: User },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B1411]/95 backdrop-blur-md border-t border-[#243E34] pb-safe"
    >
      <div className="grid grid-cols-4 h-[60px] items-center">
        {mobileTabs.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`relative flex flex-col items-center justify-center min-h-[48px] gap-1 transition-colors cursor-pointer ${
                isActive ? 'text-[#10B981]' : 'text-[#769186] hover:text-[#A6BEB4]'
              }`}
            >
              <Icon className="w-[20px] h-[20px]" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
              <span className="text-[11px] font-medium whitespace-nowrap leading-none">
                {label}
                {id === 'token' && hasActiveTicket ? ' · 1' : ''}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
