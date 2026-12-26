import { useState } from 'react';
import type { DailyQuotaRecord, DriverVehicle, FuelStation, QueueTicket } from '../types';
import { formatRelativeMinutes } from '../lib/eatTime';
import {
  ALL_VEHICLE_TYPES,
  formatAllowedVehiclesText,
  getVehicleTypeLabel,
  useLanguage,
} from '../lib/i18n';
import {
  AlertCircle,
  Car,
  Check,
  Clock,
  Copy,
  Lock,
  LogIn,
  MapPin,
  X,
} from 'lucide-react';

interface StationDetailSheetProps {
  station: FuelStation | null;
  vehicles: DriverVehicle[];
  selectedVehicleId: string;
  onSelectVehicleId: (id: string) => void;
  quotaForVehicle: DailyQuotaRecord | null;
  activeTicket: QueueTicket | null;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onClose: () => void;
  onJoinQueue: (station: FuelStation, vehicle: DriverVehicle, liters: number) => Promise<void>;
  onOpenMyToken: () => void;
  onOpenProfile: () => void;
}

const LITER_PRESETS = [15, 25, 35, 45];

export function StationDetailSheet({
  station,
  vehicles,
  selectedVehicleId,
  onSelectVehicleId,
  quotaForVehicle,
  activeTicket,
  isSignedIn,
  onRequireSignIn,
  onClose,
  onJoinQueue,
  onOpenMyToken,
  onOpenProfile,
}: StationDetailSheetProps) {
  const { lang, t } = useLanguage();
  const [liters, setLiters] = useState<number>(25);
  const [copied, setCopied] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!station) return null;

  const selectedVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || null;
  const estWait = station.waitingCount * station.avgServiceMinutes;
  const isQuotaLocked = Boolean(
    quotaForVehicle?.locked || (quotaForVehicle && quotaForVehicle.usedCount >= 1),
  );
  const hasActiveTicket = Boolean(activeTicket);
  const isClosed = !station.isOpen;
  const isOutOfFuel = station.benzineStatus === 'out';

  const allowedTypes = station.allowedVehicleTypes;
  const isRestricted =
    Array.isArray(allowedTypes) &&
    allowedTypes.length > 0 &&
    allowedTypes.length < ALL_VEHICLE_TYPES.length;
  const vehicleAllowed =
    !isRestricted || !selectedVehicle || allowedTypes.includes(selectedVehicle.vehicleType);
  const allowedText = formatAllowedVehiclesText(allowedTypes, lang);

  let blockReason: string | null = null;
  if (!isSignedIn) {
    blockReason = t(
      'Sign in or create an account first to join this station queue.',
      'በዚህ ማደያ ተራ ለመያዝ በመጀመሪያ ይግቡ ወይም መለያ ይፍጠሩ።',
    );
  } else if (!selectedVehicle) {
    blockReason = t(
      'Add a vehicle plate in Profile before joining a queue.',
      'ተራ ከመያዝዎ በፊት በመገለጫ ውስጥ የተሽከርካሪ ሰሌዳ ያስገቡ።',
    );
  } else if (isClosed) {
    blockReason = t('This station is currently closed.', 'ይህ ማደያ በአሁኑ ጊዜ ዝግ ነው።');
  } else if (isOutOfFuel) {
    blockReason = t(
      'Benzine is currently out of stock at this station.',
      'በዚህ ማደያ ቤንዚን በአሁኑ ጊዜ አልቋል።',
    );
  } else if (!vehicleAllowed) {
    blockReason = t(
      `This station is currently accepting: ${allowedText}. Your selected vehicle is ${getVehicleTypeLabel(selectedVehicle.vehicleType, lang)}.`,
      `ይህ ማደያ አሁን የሚቀበለው፡ ${allowedText} ብቻ ነው። የመረጡት ተሽከርካሪ ${getVehicleTypeLabel(selectedVehicle.vehicleType, lang)} ነው።`,
    );
  } else if (isQuotaLocked) {
    blockReason = t(
      `Daily refill quota locked for ${selectedVehicle.plateNumber}.`,
      `ለሰሌዳ ${selectedVehicle.plateNumber} የቀኑ ኮታ ተቆልፏል።`,
    );
  } else if (hasActiveTicket) {
    blockReason = t(
      `You already hold active token #${activeTicket?.tokenCode} at ${activeTicket?.stationName}.`,
      `ቀድሞውኑ ንቁ ቶከን #${activeTicket?.tokenCode} በ${activeTicket?.stationName} አለዎት።`,
    );
  }

  const canJoin = isSignedIn && !blockReason && !joining;

  const handleCopyCode = async () => {
    if (!station.plusCode) return;
    try {
      await navigator.clipboard.writeText(`${station.plusCode}, Hawassa, Ethiopia`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  };

  const handleSubmit = async () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (!canJoin || !selectedVehicle) return;
    setError(null);
    setJoining(true);
    try {
      await onJoinQueue(station, selectedVehicle, liters);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Unable to join queue.', 'ወደ ተራ መግባት አልተቻለም።'),
      );
    } finally {
      setJoining(false);
    }
  };

  const stockLabel = isClosed
    ? t('Closed', 'ዝግ')
    : station.benzineStatus === 'available'
      ? t('Benzine Available', 'ቤንዚን አለ')
      : station.benzineStatus === 'low'
        ? t('Low Stock', 'ዝቅተኛ ክምችት')
        : t('Out of Stock', 'አልቋል');

  const stockColor = isClosed || isOutOfFuel
    ? 'text-[#F43F5E]'
    : station.benzineStatus === 'low'
      ? 'text-[#F59E0B]'
      : 'text-[#10B981]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="station-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-lg max-h-[90dvh] overflow-y-auto bg-[#172922] border-t md:border border-[#243E34] rounded-t-3xl md:rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#325447]" aria-hidden="true" />
        </div>

        {/* Photographic banner header */}
        <div className="relative h-32 w-full overflow-hidden md:rounded-t-2xl bg-[#111E19]">
          <img
            src="/src/assets/images/station_bay_evening_1798283118219.jpg"
            alt={station.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#172922] via-[#172922]/55 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close station details', 'የማደያ ዝርዝር ዝጋ')}
            className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#0B1411]/80 border border-[#243E34] text-[#F1F7F4] hover:border-[#10B981] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="absolute bottom-3 left-5 right-5 flex items-center gap-2 text-xs font-medium">
            <span className={stockColor}>{stockLabel}</span>
            <span className="text-[#769186]" aria-hidden="true">·</span>
            <span className="text-[#A6BEB4]">
              {station.is24h ? t('24h Open', '24 ሰዓት ክፍት') : station.hours}
            </span>
          </div>
        </div>

        <div className="p-5 md:p-6 space-y-5">
          {/* Title & address */}
          <div className="space-y-1.5">
            <h2
              id="station-sheet-title"
              className="text-xl font-semibold text-[#F1F7F4] leading-snug"
            >
              {lang === 'am' && station.amharicName ? station.amharicName : station.name}
            </h2>
            {lang === 'am' && station.amharicName ? (
              <p className="text-sm text-[#A6BEB4]">{station.name}</p>
            ) : station.amharicName ? (
              <p className="text-sm text-[#A6BEB4]">{station.amharicName}</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#769186] pt-1">
              <span className="inline-flex items-center gap-1 text-[#A6BEB4]">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                {station.area}
              </span>
              {station.addressNote ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{station.addressNote}</span>
                </>
              ) : null}
              {station.plusCode ? (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 font-mono text-[#10B981] hover:text-[#22C55E] cursor-pointer"
                  >
                    {station.plusCode}
                    {copied ? (
                      <Check className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {/* Coordinator vehicle type announcement */}
          <div
            className={`rounded-xl p-3.5 border space-y-1 ${
              isRestricted
                ? 'bg-[#F59E0B]/10 border-[#F59E0B]/40'
                : 'bg-[#111E19] border-[#243E34]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Car
                className={`w-4 h-4 shrink-0 ${
                  isRestricted ? 'text-[#F59E0B]' : 'text-[#10B981]'
                }`}
                aria-hidden="true"
              />
              <span className={isRestricted ? 'text-[#FCD34D]' : 'text-[#10B981]'}>
                {t('Wanted vehicle types:', 'የሚፈለጉ ተሽከርካሪዎች፡')} {allowedText}
              </span>
            </div>
            {station.vehicleAnnouncement ? (
              <p className="text-xs text-[#F1F7F4] leading-relaxed pl-6">
                {station.vehicleAnnouncement}
              </p>
            ) : null}
          </div>

          {/* Live queue snapshot strip */}
          <div className="grid grid-cols-3 gap-4 py-4 border-y border-[#243E34]">
            <div>
              <p className="text-xs text-[#769186]">{t('Waiting', 'በተራ')}</p>
              <p className="text-xl font-semibold text-[#F1F7F4] tabular-nums mt-0.5">
                {station.waitingCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#769186]">{t('Est. Wait', 'ግምታዊ ቆይታ')}</p>
              <p className="text-xl font-semibold text-[#F1F7F4] tabular-nums mt-0.5">
                {isClosed
                  ? '—'
                  : estWait === 0
                    ? t('<5 min', '<5 ደቂቃ')
                    : `${estWait} ${t('min', 'ደቂቃ')}`}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#769186]">{t('Now Serving', 'አሁን የሚስተናገድ')}</p>
              <p className="text-lg font-mono font-semibold text-[#10B981] tabular-nums mt-1">
                {station.nowServingToken}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-[#769186]">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {t('Updated', 'የተዘመነው')} {formatRelativeMinutes(station.updatedAt)}
            </span>
          </div>

          {/* Vehicle & Liter Request */}
          {vehicles.length > 0 ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="sheet-vehicle-select"
                  className="block text-xs font-medium text-[#A6BEB4]"
                >
                  {t('Select vehicle plate', 'የተሽከርካሪ ሰሌዳ ይምረጡ')}
                </label>
                <select
                  id="sheet-vehicle-select"
                  value={selectedVehicle?.id || ''}
                  onChange={(e) => onSelectVehicleId(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] font-mono focus:border-[#10B981] outline-none"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} — {v.label} ({getVehicleTypeLabel(v.vehicleType, lang)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#A6BEB4]">
                    {t('Requested benzine', 'የሚፈለግ ቤንዚን')}
                  </span>
                  <span className="font-mono text-[#F1F7F4] tabular-nums">{liters} L</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {LITER_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setLiters(preset)}
                      className={`min-h-[44px] rounded-xl text-sm font-mono font-medium tabular-nums border transition-colors cursor-pointer ${
                        liters === preset
                          ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                          : 'bg-[#111E19] border-[#243E34] text-[#A6BEB4] hover:text-[#F1F7F4]'
                      }`}
                    >
                      {preset} L
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile();
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#10B981] font-medium hover:border-[#10B981] transition-colors cursor-pointer"
            >
              {t('Add your vehicle plate in Profile', 'በመገለጫ ውስጥ ሰሌዳ ያስገቡ')}
            </button>
          )}

          {/* Block reason / error message */}
          {blockReason ? (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-xs text-[#A6BEB4] leading-relaxed">
              {isQuotaLocked ? (
                <Lock className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="space-y-1.5">
                <p>{blockReason}</p>
                {hasActiveTicket ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMyToken();
                    }}
                    className="text-[#10B981] font-medium hover:underline cursor-pointer"
                  >
                    {t('View active token', 'ንቁ ቶከን ይመልከቱ')}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {error ? (
            <p className="text-xs text-[#F43F5E]" role="alert">
              {error}
            </p>
          ) : null}

          {/* Primary action */}
          {!isSignedIn ? (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#10B981] text-[#041A12] text-sm font-bold hover:bg-[#22C55E] transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {t('Sign In / Sign Up to Join Queue', 'ተራ ለመያዝ ይግቡ / ይመዝገቡ')}
            </button>
          ) : (
            <button
              type="button"
              disabled={!canJoin}
              onClick={handleSubmit}
              className="w-full min-h-[48px] rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {joining
                ? t('Issuing digital token...', 'ዲጂታል ቶከን እየወጣ ነው...')
                : canJoin
                  ? t(
                      `Join Queue · Position #${station.waitingCount + 1}`,
                      `ተራ ይያዙ · ቦታ #${station.waitingCount + 1}`,
                    )
                  : isQuotaLocked
                    ? t('Daily Quota Locked (0/1 Remaining)', 'የቀን ኮታ ተቆልፏል (0/1)')
                    : !vehicleAllowed
                      ? t('Vehicle Type Not Accepted', 'ይህ ተሽከርካሪ አይፈቀድም')
                      : t('Queue Unavailable', 'ተራ አይገኝም')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
