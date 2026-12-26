import type { DailyQuotaRecord, DriverVehicle } from '../types';
import { formatEatTime } from '../lib/eatTime';
import { Lock, ShieldCheck } from 'lucide-react';

interface QuotaBannerProps {
  vehicle: DriverVehicle | null;
  quota: DailyQuotaRecord | null;
  eatClock: string;
  countdownFormatted: string;
  onManageVehicles?: () => void;
}

export function QuotaBanner({
  vehicle,
  quota,
  eatClock,
  countdownFormatted,
  onManageVehicles,
}: QuotaBannerProps) {
  const isLocked = Boolean(quota?.locked || (quota && quota.usedCount >= 1));

  return (
    <section
      aria-label="Daily benzine refill quota"
      className="bg-[#172922] border border-[#243E34] rounded-2xl p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
    >
      <div className="space-y-2 min-w-0">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          {isLocked ? (
            <Lock className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" aria-hidden="true" />
          )}
          <span className={isLocked ? 'text-[#F59E0B]' : 'text-[#10B981]'}>
            {isLocked
              ? '0/1 Remaining Today (Locked until midnight EAT)'
              : '1/1 Remaining Today'}
          </span>
        </div>

        <p className="text-sm text-[#A6BEB4] leading-relaxed">
          {isLocked ? (
            <>
              Completed at{' '}
              <span className="text-[#F1F7F4] font-medium">
                {quota?.stationName || 'a Hawassa station'}
              </span>
              {quota?.completedAt ? ` · ${formatEatTime(quota.completedAt)} EAT` : ''}. Duplicate
              same-day queue reservations are blocked until midnight EAT unless a station
              coordinator overrides the lock.
            </>
          ) : (
            <>
              Strict limit of 1 benzine refill per driver per day (EAT). Your selected plate is
              eligible to reserve a queue token at any open station.
            </>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#769186] pt-0.5">
          <span className="font-mono text-[#F1F7F4] tabular-nums">
            {vehicle ? vehicle.plateNumber : 'No plate set'}
          </span>
          {vehicle ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{vehicle.label}</span>
            </>
          ) : null}
          {onManageVehicles ? (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onManageVehicles}
                className="text-[#10B981] hover:text-[#22C55E] underline-offset-4 hover:underline cursor-pointer"
              >
                Switch vehicle
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div className="sm:text-right shrink-0 flex sm:flex-col justify-between sm:justify-center gap-1 border-t sm:border-t-0 pt-4 sm:pt-0 border-[#243E34]">
        <span className="text-xs text-[#769186]">Resets at 00:00 EAT</span>
        <span className="text-2xl md:text-[26px] font-mono font-semibold text-[#F1F7F4] tabular-nums tracking-tight leading-none">
          {countdownFormatted}
        </span>
        <span className="hidden sm:block text-xs font-mono text-[#769186] tabular-nums mt-1">
          Now {eatClock} EAT
        </span>
      </div>
    </section>
  );
}
