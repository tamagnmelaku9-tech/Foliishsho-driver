import type { DailyQuotaRecord, DriverVehicle } from '../types';
import { Car, CheckCircle2, ChevronRight, Lock } from 'lucide-react';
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
      className={`rounded-3xl p-4 sm:p-5 border transition-colors ${
        isLocked
          ? 'bg-[#2A2213] border-[#F59E0B]/40'
          : 'bg-[#14261E] border-[#243E34]'
      }`}
    >
      <div className="flex items-center gap-3.5">
        <div
          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
            isLocked
              ? 'bg-[#F59E0B]/20 text-[#F59E0B]'
              : 'bg-[#10B981]/20 text-[#10B981]'
          }`}
        >
          {isLocked ? (
            <Lock className="w-6 h-6" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-base font-bold leading-tight ${
              isLocked ? 'text-[#FCD34D]' : 'text-[#F1F7F4]'
            }`}
          >
            {isLocked
              ? t('Refill done today', 'ዛሬ ሞልተዋል')
              : t('Ready for 1 refill today', 'ዛሬ 1 ጊዜ መሙላት ይችላሉ')}
          </p>
          <p className="text-xs text-[#A6BEB4] mt-0.5 truncate">
            {isLocked
              ? t(
                  `Done at ${quota?.stationName || 'a station'}`,
                  `በ${quota?.stationName || 'ማደያ'} ተሞልቷል`,
                )
              : t('1 refill per day for this car', 'በቀን 1 ጊዜ ብቻ ለዚህ መኪና')}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onManageVehicles}
        className="mt-3.5 w-full min-h-[48px] px-4 rounded-2xl bg-[#0B1411]/70 border border-[#243E34] active:scale-[0.99] transition-transform flex items-center justify-between gap-3 cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Car className="w-4 h-4 text-[#10B981] shrink-0" aria-hidden="true" />
          <span className="font-mono text-sm font-semibold text-[#F1F7F4] tabular-nums whitespace-nowrap">
            {vehicle ? vehicle.plateNumber : t('Add car', 'መኪና ጨምር')}
          </span>
          {vehicle ? (
            <span className="text-xs text-[#769186] truncate">
              · {getVehicleTypeLabel(vehicle.vehicleType, lang)}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1 text-xs font-medium text-[#10B981] shrink-0">
          <span>{t('Change', 'ቀይር')}</span>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </div>
      </button>
    </section>
  );
}
