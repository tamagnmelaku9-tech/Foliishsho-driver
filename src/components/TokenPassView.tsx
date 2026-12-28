import { useMemo, useState } from 'react';
import type { DailyQuotaRecord, FuelStation, QueueTicket } from '../types';
import { buildTokenMatrix } from '../lib/qrMatrix';
import { useLanguage } from '../lib/i18n';
import {
  Bell,
  BellRing,
  Car,
  CheckCircle2,
  Fuel,
  MapPin,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';

interface TokenPassViewProps {
  activeTicket: QueueTicket | null;
  remainingMinutes: number | null;
  carsAhead: number | null;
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
  carsAhead,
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
        "Your place is reserved in today's Hawassa queue.",
        'በዛሬው የሀዋሳ ተራ ቦታዎ ተይዟል።',
      ),
    },
    {
      key: 'called',
      label: t('Called', 'ተጠርቷል'),
      desc: t(
        'Please proceed to the station entrance.',
        'እባክዎ ወደ ማደያው መግቢያ ይቅረቡ።',
      ),
    },
    {
      key: 'checked_in',
      label: t('Checked In', 'ደርሷል'),
      desc: t(
        'Confirmed present and waiting for the pump.',
        'መገኘትዎ ተረጋግጧል፤ ፓምፕ እየጠበቁ ነው።',
      ),
    },
    {
      key: 'refueling',
      label: t('Refueling', 'በመሙላት ላይ'),
      desc: t(
        'The coordinator is dispensing your benzine.',
        'አስተባባሪው ቤንዚን እየሞላልዎት ነው።',
      ),
    },
    {
      key: 'completed',
      label: t('Completed', 'ተጠናቋል'),
      desc: t(
        "Completing your refill locks today's 1/1 quota until midnight.",
        'ሙሌቱ ሲጠናቀቅ የዛሬው 1/1 ኮታ እስከ እኩለ ሌሊት ይቆለፋል።',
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
      <div className="max-w-xl mx-auto bg-[#F4F4F5] rounded-[28px] p-8 md:p-10 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#FFD400] mx-auto flex items-center justify-center text-[#111111]">
          <Ticket className="w-7 h-7" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[#111111]">
            {t('No active queue token', 'ንቁ የተራ ቶከን የለም')}
          </h1>
          <p className="text-sm text-[#5C5F66] leading-relaxed max-w-sm mx-auto">
            {isLocked
              ? t(
                  "Today's benzine refill quota has been used and is locked until midnight.",
                  'የዛሬው የቤንዚን ኮታ ተጠናቋል፤ እስከ እኩለ ሌሊት ድረስ ተቆልፏል።',
                )
              : t(
                  'Choose an open Hawassa station with benzine available to reserve your digital queue token.',
                  'ቤንዚን ያለበት ክፍት የሀዋሳ ማደያ መርጠው የዲጂታል ተራ ቶከንዎን ይያዙ።',
                )}
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseStations}
          className="inline-flex items-center justify-center min-h-[50px] px-7 rounded-2xl bg-[#FFD400] text-[#111111] text-sm font-bold hover:bg-[#F5C700] transition-colors cursor-pointer"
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
  const aheadCount =
    carsAhead !== null
      ? Math.max(0, carsAhead)
      : Math.max(0, activeTicket.position - 1);
  const isNext = aheadCount === 0 || activeTicket.status === 'called';
  const isWithin10Min =
    (activeTicket.status === 'queued' && displayWait <= 10) ||
    activeTicket.status === 'called' ||
    isNext;

  const aheadHeadline =
    activeTicket.status === 'refueling'
      ? t('You are refueling now', 'አሁን እየሞሉ ነው')
      : isNext
        ? t('You are next!', 'ቀጣዩ እርስዎ ነዎት!')
        : aheadCount === 1
          ? t('1 vehicle ahead of you', 'ከእርስዎ ፊት 1 ተሽከርካሪ አለ')
          : t(
              `${aheadCount} vehicles ahead of you`,
              `ከእርስዎ ፊት ${aheadCount} ተሽከርካሪዎች አሉ`,
            );

  // Show up to 6 waiting car icons visually ahead of the driver so anyone can understand instantly
  const visualAheadIcons = Math.min(aheadCount, 6);
  const extraAhead = Math.max(0, aheadCount - visualAheadIcons);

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
      {/* Prominent alert banner when turn is near */}
      {isWithin10Min ? (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-2xl bg-[#FFD400] text-[#111111]"
        >
          <BellRing className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="text-sm font-bold">
              {activeTicket.status === 'called'
                ? t('Your turn has been called!', 'ተራዎ ተጠርቷል!')
                : aheadCount === 0
                  ? t(
                      'You are next in line — head to the pump now!',
                      'ቀጣዩ እርስዎ ነዎት — አሁኑኑ ወደ ማደያው ይቅረቡ!',
                    )
                  : t(
                      `${aheadCount} ${aheadCount === 1 ? 'vehicle' : 'vehicles'} ahead · ~${displayWait} min left`,
                      `ከእርስዎ ፊት ${aheadCount} ${aheadCount === 1 ? 'ተሽከርካሪ' : 'ተሽከርካሪዎች'} · ወደ ${displayWait} ደቂቃ ቀርቷል`,
                    )}
            </p>
            <p className="text-xs text-[#111111]/80">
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
        <div className="lg:col-span-7 bg-[#F4F4F5] rounded-[28px] overflow-hidden">
          <div className="bg-[#FFD400] p-6 md:p-7 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs text-[#111111] font-bold uppercase tracking-wide">
                {activeTicket.status === 'checked_in'
                  ? t('Checked In at Station', 'በማደያው ደርሰዋል')
                  : activeTicket.status === 'called'
                    ? t('Called to Pump Bay', 'ወደ ፓምፕ ተጠርተዋል')
                    : t('Active Queue Pass', 'ንቁ የተራ ፓስ')}
              </p>
              <h1 className="text-4xl md:text-5xl font-mono font-bold text-[#111111] tabular-nums tracking-tight">
                #{activeTicket.tokenCode}
              </h1>
              <p className="text-sm font-semibold text-[#111111]/85">
                {activeTicket.stationName}
              </p>
            </div>

            <div className="bg-white p-2.5 rounded-2xl shrink-0 shadow-xs">
              <svg
                viewBox="0 0 21 21"
                className="w-24 h-24 md:w-28 md:h-28 block"
                role="img"
                aria-label={`Verification QR matrix for token ${activeTicket.tokenCode}`}
              >
                <rect width="21" height="21" fill="#FFFFFF" />
                {matrix.map((row, r) =>
                  row.map((cell, c) =>
                    cell ? (
                      <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#111111" />
                    ) : null,
                  ),
                )}
              </svg>
            </div>
          </div>

          {/* Live Visual "Vehicles Ahead of You" Tracker */}
          <div className="bg-[#111111] text-white px-5 md:px-6 py-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#FFD400] text-[#111111] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" strokeWidth={2.4} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-white/65">
                    {t('Live queue position', 'አሁን ያለው የተራ ሁኔታ')}
                  </p>
                  <p className="text-base md:text-lg font-bold text-white leading-tight truncate">
                    {aheadHeadline}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-2xl font-mono font-bold text-[#FFD400] tabular-nums leading-none">
                  {aheadCount}
                </p>
                <p className="text-[11px] text-white/65 mt-0.5">
                  {t('ahead', 'ከፊትዎ')}
                </p>
              </div>
            </div>

            {/* Visual line from Pump -> Cars ahead -> You */}
            <div className="flex items-center gap-2 pt-1 overflow-x-auto">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/12 text-white text-[11px] font-bold shrink-0">
                <Fuel className="w-3.5 h-3.5 text-[#FFD400]" aria-hidden="true" />
                {t('Pump', 'ፓምፕ')}
              </span>
              <span className="h-0.5 flex-1 min-w-[12px] bg-white/20" aria-hidden="true" />
              {Array.from({ length: visualAheadIcons }).map((_, idx) => (
                <span
                  key={idx}
                  title={t('Vehicle ahead of you', 'ከእርስዎ ፊት ያለ ተሽከርካሪ')}
                  className="w-7 h-7 rounded-lg bg-white/14 text-white/85 flex items-center justify-center shrink-0"
                >
                  <Car className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              ))}
              {extraAhead > 0 ? (
                <span className="px-2 py-1 rounded-lg bg-white/14 text-[11px] font-mono font-bold text-white/90 shrink-0 tabular-nums">
                  +{extraAhead}
                </span>
              ) : null}
              <span className="h-0.5 flex-1 min-w-[12px] bg-[#FFD400]/60" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFD400] text-[#111111] text-[11px] font-bold shrink-0">
                <Car className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
                {t('You', 'እርስዎ')}
              </span>
            </div>
          </div>

          {/* Key token figures */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E4E8] border-b border-[#E4E4E8] bg-white">
            <div className="p-4 md:p-5">
              <p className="text-xs text-[#7A7E87]">{t('Plate', 'ታርጋ')}</p>
              <p className="text-sm font-mono font-bold text-[#111111] mt-1 tabular-nums">
                {activeTicket.plateNumber}
              </p>
            </div>
            <div className="p-4 md:p-5">
              <p className="text-xs text-[#7A7E87]">{t('Ahead of You', 'ከፊትዎ ያሉ')}</p>
              <p className="text-sm font-mono font-bold text-[#111111] mt-1 tabular-nums">
                {aheadCount === 0
                  ? t('Next', 'ቀጣይ')
                  : `${aheadCount} ${t('cars', 'መኪና')}`}
              </p>
            </div>
            <div className="p-4 md:p-5">
              <p className="text-xs text-[#7A7E87]">{t('Est. Wait', 'ግምታዊ ቆይታ')}</p>
              <p
                className={`text-sm font-mono font-bold mt-1 tabular-nums ${
                  isWithin10Min ? 'text-[#B45309]' : 'text-[#111111]'
                }`}
              >
                ~{displayWait} {t('min', 'ደቂቃ')}
              </p>
            </div>
            <div className="p-4 md:p-5">
              <p className="text-xs text-[#7A7E87]">{t('Requested', 'የተጠየቀው')}</p>
              <p className="text-sm font-mono font-bold text-[#111111] mt-1 tabular-nums">
                {activeTicket.requestedLiters} L
              </p>
            </div>
          </div>

          {/* Driver Actions */}
          <div className="p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C5F66]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {activeTicket.stationPlusCode ? (
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#111111]">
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
                <span className="inline-flex items-center gap-1 text-[#16A34A] font-semibold">
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('10-min alert enabled', 'የ10 ደቂቃ ማሳወቂያ ነቅቷል')}
                </span>
              ) : notifPermission !== 'unsupported' ? (
                <button
                  type="button"
                  onClick={onEnableNotifications}
                  className="inline-flex items-center gap-1.5 text-[#111111] font-bold underline cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('Enable 10-min alert', 'የ10 ደቂቃ ማሳወቂያ ያብሩ')}
                </button>
              ) : null}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              {canCheckIn ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckIn}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[52px] px-5 rounded-2xl bg-[#FFD400] text-[#111111] text-sm font-bold hover:bg-[#F5C700] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {busy
                    ? t('Updating...', 'በማዘመን ላይ...')
                    : t('I Have Arrived', 'በማደያው ደርሻለሁ')}
                </button>
              ) : (
                <div className="flex-1 inline-flex items-center justify-center gap-2 min-h-[52px] px-5 rounded-2xl bg-white text-sm font-bold text-[#16A34A]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {t('Checked in at station', 'በማደያው መገኘትዎ ተረጋግጧል')}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmCancel(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[52px] px-5 rounded-2xl bg-white text-sm font-semibold text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                {t('Cancel Turn', 'ተራ ሰርዝ')}
              </button>
            </div>
          </div>
        </div>

        {/* Progress Timeline */}
        <aside className="lg:col-span-5 bg-[#F4F4F5] rounded-[28px] p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#111111]">
              {t('Queue Progress', 'የተራ ሂደት')}
            </h2>
            <p className="text-xs text-[#5C5F66] mt-1">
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
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 ${
                      current
                        ? 'bg-[#FFD400] text-[#111111]'
                        : done
                          ? 'bg-[#111111] text-white'
                          : 'bg-white text-[#7A7E87]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold ${
                        done || current ? 'text-[#111111]' : 'text-[#7A7E87]'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="text-xs text-[#5C5F66] mt-0.5 leading-relaxed">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-token-title"
          onClick={() => setConfirmCancel(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-[28px] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="cancel-token-title" className="text-lg font-bold text-[#111111]">
              {t('Cancel your turn?', 'ተራዎን ይሰርዙ?')}
            </h3>
            <p className="text-sm text-[#5C5F66] leading-relaxed">
              {t(
                `Token #${activeTicket.tokenCode} will be released immediately. Your daily 1/1 quota stays available if you have not refueled today.`,
                `ቶከን #${activeTicket.tokenCode} ወዲያውኑ ይሰረዛል። ዛሬ ቤንዚን ካልሞሉ የቀኑ 1/1 ኮታዎ አይጠፋም።`,
              )}
            </p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="flex-1 min-h-[48px] rounded-2xl bg-[#F4F4F5] text-sm font-bold text-[#111111] cursor-pointer"
              >
                {t('Keep turn', 'ተራውን አቆይ')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCancel}
                className="flex-1 min-h-[48px] rounded-2xl bg-[#DC2626] text-white text-sm font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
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
