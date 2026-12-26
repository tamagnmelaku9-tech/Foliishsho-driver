import { useMemo, useState } from 'react';
import type { DailyQuotaRecord, FuelStation, QueueTicket } from '../types';
import { buildTokenMatrix } from '../lib/qrMatrix';
import { useLanguage } from '../lib/i18n';
import {
  Bell,
  BellRing,
  CheckCircle2,
  MapPin,
  Ticket,
  Trash2,
} from 'lucide-react';

interface TokenPassViewProps {
  activeTicket: QueueTicket | null;
  remainingMinutes: number | null;
  stations: FuelStation[];
  quota: DailyQuotaRecord | null;
  notifPermission: 'default' | 'granted' | 'denied' | 'unsupported';
  onEnableNotifications: () => Promise<void>;
  onCheckIn: (ticket: QueueTicket) => Promise<void>;
  onCancelTicket: (ticket: QueueTicket) => Promise<void>;
  onBrowseStations: () => void;
}

export function TokenPassView({
  activeTicket,
  remainingMinutes,
  stations,
  quota,
  notifPermission,
  onEnableNotifications,
  onCheckIn,
  onCancelTicket,
  onBrowseStations,
}: TokenPassViewProps) {
  const { t } = useLanguage();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);

  const timelineSteps: { key: QueueTicket['status']; label: string; desc: string }[] = [
    {
      key: 'queued',
      label: t('Queued', 'በተራ ላይ'),
      desc: t(
        'Your place is reserved in today’s Hawassa queue.',
        'በዛሬው የሀዋሳ ተራ ቦታዎ ተይዟል።',
      ),
    },
    {
      key: 'called',
      label: t('Called', 'ተጠርቷል'),
      desc: t(
        'Proceed to the station forecourt entrance.',
        'ወደ ማደያው መግቢያ ይቅረቡ።',
      ),
    },
    {
      key: 'checked_in',
      label: t('Checked In', 'ደርሷል'),
      desc: t(
        'Confirmed present and waiting for pump bay.',
        'መገኘትዎ ተረጋግጧል፣ ፓምፕ ይጠብቁ።',
      ),
    },
    {
      key: 'refueling',
      label: t('Refueling', 'በመሙላት ላይ'),
      desc: t(
        'Station coordinator dispenses benzine.',
        'የማደያው አስተባባሪ ቤንዚን እየሞላ ነው።',
      ),
    },
    {
      key: 'completed',
      label: t('Completed', 'ተጠናቋል'),
      desc: t(
        'Completing refill locks today’s 1/1 quota until next day.',
        'ሙሌቱ ሲጠናቀቅ የዛሬው 1/1 ኮታ ይቆለፋል።',
      ),
    },
  ];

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
          <h1 className="text-2xl font-semibold text-[#F1F7F4]">
            {t('No active queue token', 'ንቁ የተራ ቶከን የለም')}
          </h1>
          <p className="text-sm text-[#A6BEB4] leading-relaxed max-w-sm mx-auto">
            {isLocked
              ? t(
                  "Today's benzine refill quota is completed and locked for today.",
                  'የዛሬው የቤንዚን ኮታ ተጠናቋል እና ተቆልፏል።',
                )
              : t(
                  'Pick an open Hawassa station with benzine available to reserve your digital queue token.',
                  'ቤንዚን ያለበት ክፍት የሀዋሳ ማደያ መርጠው የዲጂታል ቶከንዎን ይያዙ።',
                )}
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseStations}
          className="inline-flex items-center justify-center min-h-[46px] px-6 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] transition-colors cursor-pointer"
        >
          {t('Browse Hawassa stations', 'የሀዋሳ ማደያዎችን ይመልከቱ')}
        </button>
      </div>
    );
  }

  const station = stations.find((s) => s.id === activeTicket.stationId);
  const currentStepIdx = timelineSteps.findIndex((s) => s.key === activeTicket.status);
  const canCheckIn = activeTicket.status === 'queued' || activeTicket.status === 'called';
  const displayWait =
    remainingMinutes !== null ? remainingMinutes : activeTicket.estimatedWaitMinutes;
  const isWithin10Min =
    (activeTicket.status === 'queued' && displayWait <= 10) ||
    activeTicket.status === 'called';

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
    <div className="space-y-5">
      {/* Prominent 10-minute alert banner when turn is near */}
      {isWithin10Min ? (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/60 text-[#FCD34D]"
        >
          <BellRing className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold">
              {activeTicket.status === 'called'
                ? t('Your turn has been called!', 'ተራዎ ተጠርቷል!')
                : t(
                    `About ${displayWait} min left — head to the station now`,
                    `ወደ ${displayWait} ደቂቃ ገደማ ቀርቷል — ወደ ማደያው ይቅረቡ`,
                  )}
            </p>
            <p className="text-xs text-[#FDE68A]/90">
              {t(
                `Show token #${activeTicket.tokenCode} to the coordinator at ${activeTicket.stationName}.`,
                `ቶከን #${activeTicket.tokenCode}ን በ${activeTicket.stationName} ለአስተባባሪው ያሳዩ።`,
              )}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Primary Digital Pass */}
        <div className="lg:col-span-7 bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden">
          <div className="p-6 md:p-7 border-b border-[#243E34] flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs text-[#10B981] font-medium">
                {activeTicket.status === 'checked_in'
                  ? t('Checked In at Station', 'በማደያው ደርሰዋል')
                  : activeTicket.status === 'called'
                    ? t('Called to Pump Bay', 'ወደ ፓምፕ ተጠርተዋል')
                    : t('Active Queue Pass', 'ንቁ የተራ ፓስ')}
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
              <p className="text-xs text-[#769186]">{t('Plate', 'ሰሌዳ')}</p>
              <p className="text-sm font-mono font-semibold text-[#F1F7F4] mt-1 tabular-nums">
                {activeTicket.plateNumber}
              </p>
            </div>
            <div className="p-4 md:p-5">
              <p className="text-xs text-[#769186]">{t('Position', 'ቦታ')}</p>
              <p className="text-sm font-mono font-semibold text-[#F1F7F4] mt-1 tabular-nums">
                #{activeTicket.position}
              </p>
            </div>
            <div className="p-4 md:p-5">
              <p className="text-xs text-[#769186]">{t('Est. Wait', 'ግምታዊ ቆይታ')}</p>
              <p
                className={`text-sm font-mono font-semibold mt-1 tabular-nums ${
                  isWithin10Min ? 'text-[#F59E0B]' : 'text-[#F1F7F4]'
                }`}
              >
                {displayWait} {t('min', 'ደቂቃ')}
              </p>
            </div>
            <div className="p-4 md:p-5">
              <p className="text-xs text-[#769186]">{t('Requested', 'የተጠየቀው')}</p>
              <p className="text-sm font-mono font-semibold text-[#F1F7F4] mt-1 tabular-nums">
                {activeTicket.requestedLiters} L
              </p>
            </div>
          </div>

          {/* Driver Actions */}
          <div className="p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#769186]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {activeTicket.stationPlusCode ? (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    {activeTicket.stationPlusCode}
                  </span>
                ) : null}
                {station ? (
                  <span>
                    {t('Now serving', 'አሁን የሚስተናገድ')} {station.nowServingToken}
                  </span>
                ) : null}
              </div>

              {notifPermission === 'granted' ? (
                <span className="inline-flex items-center gap-1 text-[#10B981]">
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('10-min alert enabled', 'የ10 ደቂቃ ማሳወቂያ ነቅቷል')}
                </span>
              ) : notifPermission !== 'unsupported' ? (
                <button
                  type="button"
                  onClick={onEnableNotifications}
                  className="inline-flex items-center gap-1.5 text-[#10B981] hover:underline font-medium cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('Enable 10-min alert', 'የ10 ደቂቃ ማሳወቂያ አብራ')}
                </button>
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
                  {busy
                    ? t('Updating...', 'በማዘመን ላይ...')
                    : t('Check In at Station', 'በማደያው ደርሻለሁ')}
                </button>
              ) : (
                <div className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#10B981]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {t('Checked in at station', 'በማደያው ተረጋግጧል')}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmCancel(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#A6BEB4] hover:text-[#F43F5E] hover:border-[#F43F5E]/50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                {t('Cancel Turn', 'ተራ ሰርዝ')}
              </button>
            </div>
          </div>
        </div>

        {/* Progress Timeline */}
        <aside className="lg:col-span-5 bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#F1F7F4]">
              {t('Queue Progress', 'የተራ ሂደት')}
            </h2>
            <p className="text-xs text-[#769186] mt-1">
              {t(
                'Show this token code to the station coordinator when called.',
                'ሲጠሩ ይህን የቶከን ኮድ ለማደያው አስተባባሪ ያሳዩ።',
              )}
            </p>
          </div>

          <ol className="space-y-4">
            {timelineSteps.map((step, idx) => {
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
                      {step.desc}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>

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
              {t('Cancel queue turn?', 'ተራዎን ይሰርዙ?')}
            </h3>
            <p className="text-sm text-[#A6BEB4] leading-relaxed">
              {t(
                `Token #${activeTicket.tokenCode} will be released immediately. Your daily 1/1 quota remains eligible if you have not refueled today.`,
                `ቶከን #${activeTicket.tokenCode} ወዲያውኑ ይሰረዛል። ዛሬ ቤንዚን ካልሞሉ የቀኑ 1/1 ኮታዎ አይጠፋም።`,
              )}
            </p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#F1F7F4] cursor-pointer"
              >
                {t('Keep turn', 'ተራውን አቆይ')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCancel}
                className="flex-1 min-h-[44px] rounded-xl bg-[#F43F5E] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busy ? t('Cancelling...', 'በመሰረዝ ላይ...') : t('Yes, cancel', 'አዎ፣ ሰርዝ')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
