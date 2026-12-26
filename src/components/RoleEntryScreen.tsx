import {
  ClipboardList,
  Fuel,
  ArrowRight,
  Lock,
  Radio,
} from 'lucide-react';
import type { AppRole } from '../types';

interface RoleEntryScreenProps {
  openStationsCount: number;
  benzineReadyCount: number;
  totalActiveQueue: number;
  eatClock: string;
  onSelectRole: (role: Exclude<AppRole, 'entry'>) => void;
}

export function RoleEntryScreen({
  openStationsCount,
  benzineReadyCount,
  totalActiveQueue,
  eatClock,
  onSelectRole,
}: RoleEntryScreenProps) {
  return (
    <div className="min-h-dvh bg-[#0B1411] text-[#F1F7F4] flex flex-col">
      {/* Clean single-row header */}
      <header className="h-[64px] border-b border-[#243E34] bg-[#0B1411]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-5 md:px-8 flex items-center justify-between gap-6">
          <span className="text-2xl font-bold tracking-tight text-[#F1F7F4] whitespace-nowrap">
            <span>ፎሊሾ</span>
            <span className="text-base font-medium text-[#769186] ml-2">Foliishsho</span>
          </span>
          <span className="text-xs font-mono text-[#769186] tabular-nums whitespace-nowrap">
            Hawassa · {eatClock} EAT
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 md:px-8 py-10 md:py-16 flex flex-col justify-center gap-10">
        {/* Hero strip with photography */}
        <section className="relative rounded-2xl overflow-hidden border border-[#243E34] bg-[#111E19]">
          <img
            src="/src/assets/images/hero_hawassa_station_1798283117573.jpg"
            alt="Fuel station in Hawassa, Ethiopia at twilight"
            referrerPolicy="no-referrer"
            className="w-full h-[200px] md:h-[240px] object-cover object-center opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1411]/95 via-[#0B1411]/75 to-[#0B1411]/30" />
          <div className="absolute inset-0 p-6 md:p-10 flex flex-col justify-end md:justify-center max-w-2xl space-y-3">
            <p className="text-xs font-medium text-[#10B981]">
              ፎሊሾ · Foliishsho · Hawassa Fuel Queue System
            </p>
            <h1 className="text-3xl md:text-[42px] font-bold text-[#F1F7F4] leading-tight tracking-tight">
              Choose your portal to continue.
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:text-sm text-[#A6BEB4]">
              <span className="tabular-nums">{openStationsCount}/15 stations open</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{benzineReadyCount} benzine ready</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{totalActiveQueue} drivers waiting</span>
            </div>
          </div>
        </section>

        {/* Two strictly separated role portal cards */}
        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          <button
            type="button"
            onClick={() => onSelectRole('driver')}
            className="group text-left bg-[#172922] border border-[#243E34] hover:border-[#10B981] rounded-2xl p-7 md:p-8 flex flex-col justify-between gap-6 transition-colors cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#111E19] border border-[#243E34] group-hover:border-[#10B981]/60 flex items-center justify-center text-[#10B981] transition-colors">
                <Fuel className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold text-[#F1F7F4] group-hover:text-[#10B981] transition-colors">
                  Driver App View
                </h2>
                <p className="text-sm text-[#A6BEB4] leading-relaxed">
                  Browse all 15 active Hawassa stations, check live benzine availability and
                  corridor queues, reserve a digital token, and track your daily 1-refill quota.
                </p>
              </div>
              <ul className="space-y-1.5 text-xs text-[#769186] pt-1">
                <li>Live queue wait times &amp; Plus Codes</li>
                <li>Scannable digital token &amp; check-in</li>
                <li>Strict 1/1 daily quota countdown (EAT)</li>
              </ul>
            </div>

            <div className="pt-4 border-t border-[#243E34] flex items-center justify-between text-sm font-semibold text-[#10B981]">
              <span>Open Driver Portal</span>
              <ArrowRight
                className="w-4 h-4 group-hover:translate-x-1 transition-transform"
                aria-hidden="true"
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectRole('coordinator')}
            className="group text-left bg-[#172922] border border-[#243E34] hover:border-[#10B981] rounded-2xl p-7 md:p-8 flex flex-col justify-between gap-6 transition-colors cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#111E19] border border-[#243E34] group-hover:border-[#10B981]/60 flex items-center justify-center text-[#10B981] transition-colors">
                <ClipboardList className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold text-[#F1F7F4] group-hover:text-[#10B981] transition-colors">
                  Coordinator Dashboard
                </h2>
                <p className="text-sm text-[#A6BEB4] leading-relaxed">
                  Manage active station queues, call the next driver, mark arrival or refueling,
                  complete refills to lock daily quotas, update fuel stock, and override locks.
                </p>
              </div>
              <ul className="space-y-1.5 text-xs text-[#769186] pt-1">
                <li>Call next, arrival &amp; complete refill controls</li>
                <li>Instant open/closed &amp; benzine stock toggles</li>
                <li>Plate/phone search &amp; quota override audit</li>
              </ul>
            </div>

            <div className="pt-4 border-t border-[#243E34] flex items-center justify-between text-sm font-semibold text-[#10B981]">
              <span>Open Coordinator Console</span>
              <ArrowRight
                className="w-4 h-4 group-hover:translate-x-1 transition-transform"
                aria-hidden="true"
              />
            </div>
          </button>
        </div>

        {/* Quiet sync explanation footer */}
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#769186]">
          <span className="inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
            Changes sync immediately between both views
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#769186]" aria-hidden="true" />
            1 refill per driver per day · Resets 00:00 EAT
          </span>
        </div>
      </main>
    </div>
  );
}
