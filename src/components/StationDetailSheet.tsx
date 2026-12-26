import { useState } from 'react';
import type { DailyQuotaRecord, DriverVehicle, FuelStation, QueueTicket } from '../types';
import { formatRelativeMinutes } from '../lib/eatTime';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Lock,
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
  onClose,
  onJoinQueue,
  onOpenMyToken,
  onOpenProfile,
}: StationDetailSheetProps) {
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

  let blockReason: string | null = null;
  if (!selectedVehicle) {
    blockReason = 'Add a vehicle plate in Profile before joining a queue.';
  } else if (isClosed) {
    blockReason = 'This station is currently closed.';
  } else if (isOutOfFuel) {
    blockReason = 'Benzine is currently out of stock at this station.';
  } else if (isQuotaLocked) {
    blockReason = `Daily refill quota locked for ${selectedVehicle.plateNumber} until midnight EAT.`;
  } else if (hasActiveTicket) {
    blockReason = `You already hold active token ${activeTicket?.tokenCode} at ${activeTicket?.stationName}.`;
  }

  const canJoin = !blockReason && !joining;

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
    if (!canJoin || !selectedVehicle) return;
    setError(null);
    setJoining(true);
    try {
      await onJoinQueue(station, selectedVehicle, liters);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join queue.');
    } finally {
      setJoining(false);
    }
  };

  const stockLabel = isClosed
    ? 'Closed'
    : station.benzineStatus === 'available'
      ? 'Benzine Available'
      : station.benzineStatus === 'low'
        ? 'Low Stock'
        : 'Out of Stock';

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
            aria-label="Close station details"
            className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#0B1411]/80 border border-[#243E34] text-[#F1F7F4] hover:border-[#10B981] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="absolute bottom-3 left-5 right-5 flex items-center gap-2 text-xs font-medium">
            <span className={stockColor}>{stockLabel}</span>
            <span className="text-[#769186]" aria-hidden="true">·</span>
            <span className="text-[#A6BEB4]">{station.hours}</span>
          </div>
        </div>

        <div className="p-5 md:p-6 space-y-5">
          {/* Title & address */}
          <div className="space-y-1.5">
            <h2
              id="station-sheet-title"
              className="text-xl font-semibold text-[#F1F7F4] leading-snug"
            >
              {station.name}
            </h2>
            {station.amharicName ? (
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

          {/* Live queue snapshot strip */}
          <div className="grid grid-cols-3 gap-4 py-4 border-y border-[#243E34]">
            <div>
              <p className="text-xs text-[#769186]">Waiting</p>
              <p className="text-xl font-semibold text-[#F1F7F4] tabular-nums mt-0.5">
                {station.waitingCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#769186]">Est. Wait</p>
              <p className="text-xl font-semibold text-[#F1F7F4] tabular-nums mt-0.5">
                {isClosed ? '—' : estWait === 0 ? '<5 min' : `${estWait} min`}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#769186]">Now Serving</p>
              <p className="text-lg font-mono font-semibold text-[#10B981] tabular-nums mt-1">
                {station.nowServingToken}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-[#769186]">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Updated {formatRelativeMinutes(station.updatedAt)}</span>
          </div>

          {/* Vehicle & Liter Request */}
          {vehicles.length > 0 ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="sheet-vehicle-select"
                  className="block text-xs font-medium text-[#A6BEB4]"
                >
                  Select vehicle plate
                </label>
                <select
                  id="sheet-vehicle-select"
                  value={selectedVehicle?.id || ''}
                  onChange={(e) => onSelectVehicleId(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] font-mono focus:border-[#10B981] outline-none"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} — {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#A6BEB4]">Requested benzine</span>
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
              Add your vehicle plate in Profile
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
                    View active token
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
          <button
            type="button"
            disabled={!canJoin}
            onClick={handleSubmit}
            className="w-full min-h-[48px] rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {joining
              ? 'Issuing digital token...'
              : canJoin
                ? `Join Queue · Position #${station.waitingCount + 1}`
                : isQuotaLocked
                  ? 'Daily Quota Locked (0/1 Remaining)'
                  : 'Queue Unavailable'}
          </button>
        </div>
      </div>
    </div>
  );
}
