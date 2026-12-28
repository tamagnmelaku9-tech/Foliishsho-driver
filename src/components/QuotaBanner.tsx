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
      className={`rounded-3xl p-4 sm:p-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        isLocked ? 'bg-[#FEF3C7]' : 'bg-[#F4F4F5]'
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
            isLocked ? 'bg-[#111111] text-[#FFD400]' : 'bg-[#FFD400] text-[#111111]'
          }`}
        >
          {isLocked ? (
            <Lock className="w-5 h-5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-tight text-[#111111]">
            {isLocked
              ? t("Today's refill completed", 'የዛሬው ሙሌት ተጠናቋል')
              : t('Eligible for 1 refill today', 'ዛሬ 1 ጊዜ መሙላት ይችላሉ')}
          </p>
          <p className="text-xs text-[#5C5F66] mt-0.5 truncate">
            {isLocked
              ? t(
                  `Completed at ${quota?.stationName || 'a station'}`,
                  `በ${quota?.stationName || 'ማደያ'} ተሞልቷል`,
                )
              : t('1 refill per vehicle per day', 'ለአንድ ተሽከርካሪ በቀን 1 ጊዜ ብቻ')}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onManageVehicles}
        className="w-full sm:w-auto min-h-[44px] px-4 rounded-2xl bg-white active:scale-[0.99] transition-transform flex items-center justify-between gap-3 cursor-pointer shadow-[0_1px_3px_rgba(17,17,17,0.06)]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Car className="w-4 h-4 text-[#111111] shrink-0" aria-hidden="true" />
          <span className="font-mono text-sm font-bold text-[#111111] tabular-nums whitespace-nowrap">
            {vehicle ? vehicle.plateNumber : t('Add vehicle', 'ተሽከርካሪ ጨምር')}
          </span>
          {vehicle ? (
            <span className="text-xs text-[#7A7E87] truncate">
              · {getVehicleTypeLabel(vehicle.vehicleType, lang)}
            </span>
          ) : null}
        </div>
        <ChevronRight className="w-4 h-4 text-[#111111] shrink-0" aria-hidden="true" />
      </button>
    </section>
  );
}
