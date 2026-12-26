import type { DriverTab } from '../types';
import { ArrowLeftRight, LogIn, UserCheck } from 'lucide-react';

interface TopBarProps {
  activeTab: DriverTab;
  onSelectTab: (tab: DriverTab) => void;
  onSwitchRole: () => void;
  hasActiveTicket: boolean;
  isSignedIn: boolean;
  userName?: string | null;
  onAuthAction: () => void;
  authBusy: boolean;
}

const NAV_ITEMS: { id: DriverTab; label: string }[] = [
  { id: 'stations', label: 'Stations' },
  { id: 'token', label: 'My Token' },
  { id: 'history', label: 'History' },
  { id: 'profile', label: 'Profile' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onSwitchRole,
  hasActiveTicket,
  isSignedIn,
  userName,
  onAuthAction,
  authBusy,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-[56px] md:h-[64px] bg-[#0B1411]/92 backdrop-blur-md border-b border-[#243E34]">
      <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-6 md:gap-8">
        {/* Zone 1: Single brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('stations')}
          className="text-xl md:text-[22px] font-bold tracking-tight text-[#F1F7F4] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#10B981] transition-colors"
        >
          <span>ፎሊሾ</span>
          <span className="hidden sm:inline text-sm font-medium text-[#769186] ml-1.5">
            Foliishsho
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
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
                {item.id === 'token' && hasActiveTicket ? (
                  <span className="ml-1.5 text-xs font-mono tabular-nums text-[#10B981]">
                    (1)
                  </span>
                ) : null}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-[#10B981]"
                  />
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onSwitchRole}
            className="inline-flex items-center gap-1.5 py-1 text-[#769186] hover:text-[#10B981] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            Switch Role
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSwitchRole}
            aria-label="Switch Role"
            className="md:hidden inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-xl bg-[#172922] border border-[#243E34] text-[#A6BEB4] hover:text-[#10B981] transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {isSignedIn ? (
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#172922] border border-[#243E34] text-sm font-medium text-[#F1F7F4] hover:border-[#10B981]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[160px]"
            >
              <UserCheck className="w-4 h-4 text-[#10B981] shrink-0" aria-hidden="true" />
              <span className="truncate">{userName?.split(' ')[0] || 'Account'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onAuthAction}
              disabled={authBusy}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{authBusy ? 'Signing in...' : 'Sign In'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
