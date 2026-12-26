import type { DailyQuotaRecord, DriverVehicle } from '../types';
import { Lock, ShieldCheck } from 'lucide-react';
import { getVehicleTypeLabel, useLanguage } from '../lib/i18n';

interface QuotaBannerProps {
  vehicle: DriverVehicle | null;
  quota: DailyQuotaRecord | null;
  onManageVehicles?: () => void;
}

export function QuotaBanner({
  vehicle,
  quota,
  onManageVehicles,
}: QuotaBannerProps) {
  const { lang, t } = useLanguage();
  const isLocked = Boolean(quota?.locked || (quota && quota.usedCount >= 1));

  return (
    <section
      aria-label={t('Daily benzine refill quota', 'የቀን ቤንዚን ኮታ')}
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
              ? t('0/1 Remaining Today (Locked)', '0/1 ቀሪ ለዛሬ (ተቆልፏል)')
              : t('1/1 Remaining Today', '1/1 ቀሪ ለዛሬ')}
          </span>
        </div>

        <p className="text-sm text-[#A6BEB4] leading-relaxed">
          {isLocked
            ? t(
                `Completed at ${quota?.stationName || 'a Hawassa station'}. Duplicate same-day queue reservations are blocked until the next day unless a station coordinator overrides the lock.`,
                `በ${quota?.stationName || 'ሀዋሳ ማደያ'} ተሞልቷል። የማደያው አስተባባሪ ካልከፈተው በስተቀር በተመሳሳይ ቀን ድጋሚ ተራ መያዝ አይቻልም።`,
              )
            : t(
                'Strict limit of 1 benzine refill per driver per day. Your selected plate is eligible to reserve a queue token at any open station.',
                'በቀን ለአንድ አሽከርካሪ 1 ጊዜ ቤንዚን ብቻ ይፈቀዳል። የተመረጠው ሰሌዳ በማንኛውም ክፍት ማደያ ተራ መያዝ ይችላል።',
              )}
        </p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#769186] pt-0.5">
          <span className="font-mono text-[#F1F7F4] tabular-nums">
            {vehicle ? vehicle.plateNumber : t('No plate set', 'ሰሌዳ አልተመዘገበም')}
          </span>
          {vehicle ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {vehicle.label} ({getVehicleTypeLabel(vehicle.vehicleType, lang)})
              </span>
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
                {t('Switch vehicle', 'ተሽከርካሪ ቀይር')}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
