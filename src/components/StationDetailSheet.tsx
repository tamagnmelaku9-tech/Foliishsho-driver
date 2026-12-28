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
      const raw = err instanceof Error ? err.message : '';
      let display = raw || t('Unable to join queue.', 'ወደ ተራ መግባት አልተቻለም።');
      if (raw.trim().startsWith('{') || raw.includes('PERMISSION_DENIED') || raw.includes('Missing or insufficient')) {
        display = t(
          'Could not issue token right now. Please sign out, sign in again, and retry.',
          'ቶከን ማውጣት አልተቻለም። እባክዎ ወጥተው እንደገና ይግቡና ይሞክሩ።',
        );
      }
      setError(display);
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
    ? 'text-[#DC2626]'
    : station.benzineStatus === 'low'
      ? 'text-[#B45309]'
      : 'text-[#16A34A]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="station-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-t-[28px] md:rounded-[28px] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#D4D4DA]" aria-hidden="true" />
        </div>

        {/* Yango-style sheet top header */}
        <div className="px-5 md:px-6 pt-3 pb-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-xs font-bold ${stockColor}`}>
              {stockLabel} · {station.is24h ? t('24h Open', '24 ሰዓት ክፍት') : station.hours}
            </p>
            <h2
              id="station-sheet-title"
              className="text-xl md:text-2xl font-bold text-[#111111] leading-snug tracking-tight mt-0.5"
            >
              {lang === 'am' && station.amharicName ? station.amharicName : station.name}
            </h2>
            {station.amharicName ? (
              <p className="text-xs text-[#5C5F66] mt-0.5">
                {lang === 'am' ? station.name : station.amharicName}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close station details', 'የማደያ ዝርዝር ዝጋ')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#F4F4F5] text-[#111111] hover:bg-[#EBEBEE] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 md:px-6 pb-6 space-y-5">
          {/* Yango-style clean light map pin card */}
          <div className="relative h-28 w-full rounded-2xl overflow-hidden bg-[#F5F5F2] border border-[#ECECEE]">
            <svg viewBox="0 0 100 32" className="w-full h-full block" aria-hidden="true">
              <path d="M 0 20 L 35 16 L 62 19 L 100 10" fill="none" stroke="#FFFFFF" strokeWidth="3.5" />
              <path d="M 28 0 L 42 32" fill="none" stroke="#FFFFFF" strokeWidth="2.8" />
              <path d="M 65 0 L 58 32" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
              <path d="M 0 8 L 100 26" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
              <path d="M 0 0 L 14 0 C 16 12, 10 22, 14 32 L 0 32 Z" fill="#DDEEF5" />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="flex flex-col items-center">
                <span className="w-10 h-10 rounded-xl bg-[#FFD400] text-[#111111] shadow-md flex items-center justify-center">
                  <MapPin className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                </span>
                <span className="w-0.5 h-3 bg-[#111111]" aria-hidden="true" />
              </div>
            </div>
            <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-[#111111]">
              <span className="bg-white/95 px-2.5 py-1 rounded-lg shadow-xs truncate">
                {station.area}
                {station.addressNote ? ` · ${station.addressNote}` : ''}
              </span>
              {station.plusCode ? (
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 bg-white/95 px-2.5 py-1 rounded-lg shadow-xs font-mono text-[#111111] pointer-events-auto cursor-pointer shrink-0"
                >
                  {station.plusCode}
                  {copied ? (
                    <Check className="w-3 h-3 text-[#16A34A]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3 h-3" aria-hidden="true" />
                  )}
                </button>
              ) : null}
            </div>
          </div>

          {/* Coordinator vehicle type announcement */}
          <div
            className={`rounded-2xl p-3.5 space-y-1 ${
              isRestricted ? 'bg-[#FEF3C7]' : 'bg-[#F4F4F5]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#111111]">
              <Car className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t('Accepted vehicle types:', 'የሚፈቀዱ ተሽከርካሪዎች፡')} {allowedText}
              </span>
            </div>
            {station.vehicleAnnouncement ? (
              <p className="text-xs text-[#3F4248] leading-relaxed pl-6">
                {station.vehicleAnnouncement}
              </p>
            ) : null}
          </div>

          {/* Live queue snapshot strip */}
          <div className="grid grid-cols-3 gap-3 py-3.5 border-y border-[#ECECEE]">
            <div>
              <p className="text-xs text-[#7A7E87]">{t('Ahead of You', 'ከፊትዎ ያሉ')}</p>
              <p className="text-xl font-bold text-[#111111] tabular-nums mt-0.5">
                {station.waitingCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#7A7E87]">{t('Est. Wait', 'ግምታዊ ቆይታ')}</p>
              <p className="text-xl font-bold text-[#111111] tabular-nums mt-0.5">
                {isClosed
                  ? '—'
                  : estWait === 0
                    ? t('<5 min', '<5 ደ')
                    : `${estWait} ${t('min', 'ደ')}`}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#7A7E87]">{t('Now Serving', 'አሁን')}</p>
              <p className="text-lg font-mono font-bold text-[#111111] tabular-nums mt-1">
                {station.nowServingToken}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-[#7A7E87]">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {t('Updated', 'የተዘመነው')} {formatRelativeMinutes(station.updatedAt)}
            </span>
          </div>

          {/* Vehicle & Liter Request */}
          {vehicles.length > 0 ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="sheet-vehicle-select"
                  className="block text-xs font-semibold text-[#5C5F66]"
                >
                  {t('Select vehicle plate', 'የተሽከርካሪ ታርጋ ይምረጡ')}
                </label>
                <select
                  id="sheet-vehicle-select"
                  value={selectedVehicle?.id || ''}
                  onChange={(e) => onSelectVehicleId(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F4F4F5] text-sm text-[#111111] font-mono font-semibold focus:bg-white focus:ring-2 focus:ring-[#FFD400] outline-none"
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
                  <span className="font-semibold text-[#5C5F66]">
                    {t('Requested benzine', 'የሚፈለግ ቤንዚን')}
                  </span>
                  <span className="font-mono font-bold text-[#111111] tabular-nums">{liters} L</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {LITER_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setLiters(preset)}
                      className={`min-h-[46px] rounded-2xl text-sm font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                        liters === preset
                          ? 'bg-[#FFD400] text-[#111111]'
                          : 'bg-[#F4F4F5] text-[#5C5F66] hover:text-[#111111]'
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
              className="w-full min-h-[48px] rounded-2xl bg-[#F4F4F5] text-sm text-[#111111] font-bold hover:bg-[#EBEBEE] transition-colors cursor-pointer"
            >
              {t('Add your vehicle plate in Profile', 'በመገለጫ ውስጥ ሰሌዳ ያስገቡ')}
            </button>
          )}

          {/* Block reason / error message */}
          {blockReason ? (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#F4F4F5] text-xs text-[#5C5F66] leading-relaxed">
              {isQuotaLocked ? (
                <Lock className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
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
                    className="text-[#111111] font-bold underline cursor-pointer"
                  >
                    {t('View active token', 'ንቁ ቶከን ይመልከቱ')}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {error ? (
            <p className="text-xs font-medium text-[#DC2626]" role="alert">
              {error}
            </p>
          ) : null}

          {/* Primary Yango-Yellow CTA */}
          {!isSignedIn ? (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFD400] text-[#111111] text-[15px] font-bold hover:bg-[#F5C700] transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {t('Sign In / Sign Up to Join Queue', 'ተራ ለመያዝ ይግቡ / ይመዝገቡ')}
            </button>
          ) : (
            <button
              type="button"
              disabled={!canJoin}
              onClick={handleSubmit}
              className="w-full min-h-[54px] rounded-2xl bg-[#FFD400] text-[#111111] text-[15px] font-bold hover:bg-[#F5C700] active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {joining
                ? t('Issuing digital token...', 'ዲጂታል ቶከን እየወጣ ነው...')
                : canJoin
                  ? t(
                      `Join Queue · ${station.waitingCount} ahead (~${estWait === 0 ? '<5' : estWait} min)`,
                      `ተራ ይያዙ · ከፊትዎ ${station.waitingCount} መኪና (~${estWait === 0 ? '<5' : estWait} ደቂቃ)`,
                    )
                  : isQuotaLocked
                    ? t('Daily Quota Locked (0/1 Remaining)', 'የቀን ኮታ ተቆልፏል (0/1 ቀሪ)')
                    : !vehicleAllowed
                      ? t('Vehicle Type Not Accepted', 'ይህ የተሽከርካሪ አይነት አይፈቀድም')
                      : t('Queue Unavailable', 'ተራ አይገኝም')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
