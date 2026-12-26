import { useMemo, useState } from 'react';
import type { DailyQuotaRecord, FuelStation, QueueTicket } from '../types';
import { buildTokenMatrix } from '../lib/qrMatrix';
import { formatEatTime } from '../lib/eatTime';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Ticket,
  Trash2,
} from 'lucide-react';

interface TokenPassViewProps {
  activeTicket: QueueTicket | null;
  stations: FuelStation[];
  quota: DailyQuotaRecord | null;
  countdownFormatted: string;
  onCheckIn: (ticket: QueueTicket) => Promise<void>;
  onCancelTicket: (ticket: QueueTicket) => Promise<void>;
  onBrowseStations: () => void;
}

const TIMELINE_STEPS: { key: QueueTicket['status']; label: string }[] = [
  { key: 'queued', label: 'Queued' },
  { key: 'called', label: 'Called' },
  { key: 'checked_in', label: 'Checked In' },
  { key: 'refueling', label: 'Refueling' },
  { key: 'completed', label: 'Completed' },
];

export function TokenPassView({
  activeTicket,
  stations,
  quota,
  countdownFormatted,
  onCheckIn,
  onCancelTicket,
  onBrowseStations,
}: TokenPassViewProps) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);

  const matrix = useMemo(() => {
    if (!activeTicket) return [];
    return buildTokenMatrix(
      `${activeTicket.tokenCode}|${activeTicket.plateNumber}|${activeTicket.stationId}|${activeTicket.dateKey}`,
      21,
    );
  }, [activeTicket]);

  if (!activeTicket) {
    const isLocked = Boolean(quota?.locked || (quota && quota.usedCount >= 1));
    return (
      <div className="max-w-xl mx-auto bg-[#172922] border border-[#243E34] rounded-2xl p-8 md:p-10 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#111E19] border border-[#243E34] mx-auto flex items-center justify-center text-[#10B981]">
          <Ticket className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-[#F1F7F4]">No active queue token</h1>
          <p className="text-sm text-[#A6BEB4] leading-relaxed max-w-sm mx-auto">
            {isLocked
              ? `Today's benzine refill quota is completed and locked until midnight EAT (${countdownFormatted}).`
              : 'Pick an open Hawassa station with benzine available to reserve your digital queue token.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseStations}
          className="inline-flex items-center justify-center min-h-[46px] px-6 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] transition-colors cursor-pointer"
        >
          Browse Hawassa stations
        </button>
      </div>
    );
  }

  const station = stations.find((s) => s.id === activeTicket.stationId);
  const currentStepIdx = TIMELINE_STEPS.findIndex((s) => s.key === activeTicket.status);
  const canCheckIn = activeTicket.status === 'queued' || activeTicket.status === 'called';

  const handleCheckIn = async () => {
    setBusy(true);
    try {
      await onCheckIn(activeTicket);
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      await onCancelTicket(activeTicket);
      setConfirmCancel(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Primary Digital Pass */}
      <div className="lg:col-span-7 bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden">
        <div className="p-6 md:p-7 border-b border-[#243E34] flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs text-[#10B981] font-medium">
              {activeTicket.status === 'checked_in'
                ? 'Checked In at Station'
                : activeTicket.status === 'called'
                  ? 'Called to Pump Bay'
                  : 'Active Queue Pass'}
            </p>
            <h1 className="text-4xl md:text-5xl font-mono font-bold text-[#F1F7F4] tabular-nums tracking-tight">
              #{activeTicket.tokenCode}
            </h1>
            <p className="text-sm text-[#A6BEB4]">{activeTicket.stationName}</p>
          </div>

          <div className="bg-[#F1F7F4] p-2.5 rounded-xl shrink-0">
            <svg
              viewBox="0 0 21 21"
              className="w-24 h-24 md:w-28 md:h-28 block"
              role="img"
              aria-label={`Verification matrix for token ${activeTicket.tokenCode}`}
            >
              <rect width="21" height="21" fill="#F1F7F4" />
              {matrix.map((row, r) =>
                row.map((cell, c) =>
                  cell ? (
                    <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0B1411" />
                  ) : null,
                ),
              )}
            </svg>
          </div>
        </div>

        {/* Key token figures */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#243E34] border-b border-[#243E34]">
          <div className="p-4 md:p-5">
            <p className="text-xs text-[#769186]">Plate</p>
            <p className="text-sm font-mono font-semibold text-[#F1F7F4] mt-1 tabular-nums">
              {activeTicket.plateNumber}
            </p>
          </div>
          <div className="p-4 md:p-5">
            <p className="text-xs text-[#769186]">Position</p>
            <p className="text-sm font-mono font-semibold text-[#F1F7F4] mt-1 tabular-nums">
              #{activeTicket.position}
            </p>
          </div>
          <div className="p-4 md:p-5">
            <p className="text-xs text-[#769186]">Est. Wait</p>
            <p className="text-sm font-mono font-semibold text-[#F1F7F4] mt-1 tabular-nums">
              {activeTicket.estimatedWaitMinutes} min
            </p>
          </div>
          <div className="p-4 md:p-5">
            <p className="text-xs text-[#769186]">Requested</p>
            <p className="text-sm font-mono font-semibold text-[#F1F7F4] mt-1 tabular-nums">
              {activeTicket.requestedLiters} L
            </p>
          </div>
        </div>

        {/* Driver Actions */}
        <div className="p-5 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#769186]">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Joined {formatEatTime(activeTicket.createdAt)} EAT
            </span>
            {activeTicket.stationPlusCode ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  {activeTicket.stationPlusCode}
                </span>
              </>
            ) : null}
            {station ? (
              <>
                <span aria-hidden="true">·</span>
                <span>Now serving {station.nowServingToken}</span>
              </>
            ) : null}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            {canCheckIn ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleCheckIn}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                {busy ? 'Updating...' : 'Check In at Station'}
              </button>
            ) : (
              <div className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#10B981]">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Checked in at {formatEatTime(activeTicket.checkedInAt)} EAT
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmCancel(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#A6BEB4] hover:text-[#F43F5E] hover:border-[#F43F5E]/50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Cancel Token
            </button>
          </div>
        </div>
      </div>

      {/* Progress Timeline */}
      <aside className="lg:col-span-5 bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#F1F7F4]">Queue Progress</h2>
          <p className="text-xs text-[#769186] mt-1">
            Show this token code to the station coordinator when called.
          </p>
        </div>

        <ol className="space-y-4">
          {TIMELINE_STEPS.map((step, idx) => {
            const done = idx < currentStepIdx;
            const current = idx === currentStepIdx;
            return (
              <li key={step.key} className="flex items-start gap-3.5">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono shrink-0 mt-0.5 border ${
                    done || current
                      ? 'bg-[#10B981] border-[#10B981] text-[#041A12] font-semibold'
                      : 'bg-[#111E19] border-[#243E34] text-[#769186]'
                  }`}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium ${
                      current ? 'text-[#10B981]' : done ? 'text-[#F1F7F4]' : 'text-[#769186]'
                    }`}
                  >
                    {step.label}
                  </p>
                  <p className="text-xs text-[#769186] mt-0.5 leading-relaxed">
                    {step.key === 'queued'
                      ? 'Your place is reserved in today’s Hawassa queue.'
                      : step.key === 'called'
                        ? 'Proceed to the station forecourt entrance.'
                        : step.key === 'checked_in'
                          ? 'Confirmed present and waiting for pump bay.'
                          : step.key === 'refueling'
                            ? 'Station coordinator dispenses benzine.'
                            : 'Completing refill locks today’s 1/1 quota until midnight EAT.'}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </aside>

      {/* Cancel confirmation dialog */}
      {confirmCancel ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-token-title"
          onClick={() => setConfirmCancel(false)}
        >
          <div
            className="w-full max-w-sm bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="cancel-token-title" className="text-lg font-semibold text-[#F1F7F4]">
              Cancel queue token?
            </h3>
            <p className="text-sm text-[#A6BEB4] leading-relaxed">
              Token <span className="font-mono text-[#F1F7F4]">#{activeTicket.tokenCode}</span> will
              be released immediately. Your daily 1/1 quota remains eligible if you have not
              refueled today.
            </p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#F1F7F4] cursor-pointer"
              >
                Keep token
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCancel}
                className="flex-1 min-h-[44px] rounded-xl bg-[#F43F5E] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Cancelling...' : 'Yes, cancel'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
