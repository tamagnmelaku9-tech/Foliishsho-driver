import { useEffect, useMemo, useState } from 'react';
import type {
  BenzineStatus,
  CoordinatorTab,
  DailyQuotaRecord,
  FuelStation,
  QueueTicket,
  RefillLogEntry,
  VehicleType,
} from '../types';
import { getEatDateKey } from '../lib/eatTime';
import {
  ALL_VEHICLE_TYPES,
  formatAllowedVehiclesText,
  getVehicleTypeLabel,
  useLanguage,
} from '../lib/i18n';
import {
  Car,
  CheckCircle2,
  Fuel,
  Lock,
  Megaphone,
  Power,
  Search,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';

interface CoordinatorViewProps {
  activeTab: CoordinatorTab;
  onSelectTab: (tab: CoordinatorTab) => void;
  stations: FuelStation[];
  tickets: QueueTicket[];
  quotas: DailyQuotaRecord[];
  refillLogs: RefillLogEntry[];
  phoneLookup: Record<string, string>;
  onToggleStationOpen: (station: FuelStation) => Promise<void>;
  onChangeBenzineStatus: (station: FuelStation, status: BenzineStatus) => Promise<void>;
  onUpdateStationVehicles: (
    station: FuelStation,
    allowedVehicleTypes: VehicleType[],
    announcement: string,
  ) => Promise<void>;
  onCallNextDriver: (station: FuelStation) => Promise<void>;
  onUpdateTicketStatus: (
    ticket: QueueTicket,
    status: 'called' | 'checked_in' | 'refueling' | 'no_show',
  ) => Promise<void>;
  onCancelTicket: (ticket: QueueTicket) => Promise<void>;
  onCompleteRefill: (ticket: QueueTicket) => Promise<void>;
  onOverrideQuota: (quota: DailyQuotaRecord, note: string) => Promise<void>;
}

export function CoordinatorView({
  activeTab,
  onSelectTab,
  stations,
  tickets,
  quotas,
  refillLogs,
  phoneLookup,
  onToggleStationOpen,
  onChangeBenzineStatus,
  onUpdateStationVehicles,
  onCallNextDriver,
  onUpdateTicketStatus,
  onCancelTicket,
  onCompleteRefill,
  onOverrideQuota,
}: CoordinatorViewProps) {
  const { lang, t } = useLanguage();
  const [selectedStationId, setSelectedStationId] = useState<string>(
    stations[0]?.id || 'total-menaheria',
  );
  const [queueSearch, setQueueSearch] = useState('');
  const [lockSearch, setLockSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [overrideTarget, setOverrideTarget] = useState<DailyQuotaRecord | null>(null);
  const [overrideNote, setOverrideNote] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<QueueTicket | null>(null);

  const todayEat = getEatDateKey();
  const selectedStation =
    stations.find((s) => s.id === selectedStationId) || stations[0] || null;

  const [selectedVehicleDraft, setSelectedVehicleDraft] = useState<VehicleType[]>(
    selectedStation?.allowedVehicleTypes ?? [],
  );
  const [announcementDraft, setAnnouncementDraft] = useState(
    selectedStation?.vehicleAnnouncement ?? '',
  );

  useEffect(() => {
    setSelectedVehicleDraft(selectedStation?.allowedVehicleTypes ?? []);
    setAnnouncementDraft(selectedStation?.vehicleAnnouncement ?? '');
  }, [
    selectedStation?.id,
    selectedStation?.allowedVehicleTypes,
    selectedStation?.vehicleAnnouncement,
  ]);

  const benzineOptions: { value: BenzineStatus; label: string }[] = [
    { value: 'available', label: t('Available', 'አለ') },
    { value: 'low', label: t('Low Stock', 'ዝቅተኛ') },
    { value: 'out', label: t('Out of Stock', 'አልቋል') },
  ];

  const toggleDraftVehicle = (vt: VehicleType) => {
    setSelectedVehicleDraft((prev) =>
      prev.includes(vt) ? prev.filter((item) => item !== vt) : [...prev, vt],
    );
  };

  const handleSaveVehicleAnnouncement = async () => {
    if (!selectedStation) return;
    await runAction(`vehicles-${selectedStation.id}`, () =>
      onUpdateStationVehicles(
        selectedStation,
        selectedVehicleDraft,
        announcementDraft.trim().slice(0, 160),
      ),
    );
  };

  const handleConfirmCancelTicket = async () => {
    if (!cancelTarget) return;
    await runAction(`cancel-${cancelTarget.id}`, async () => {
      await onCancelTicket(cancelTarget);
      setCancelTarget(null);
    });
  };

  const activeQueueForStation = useMemo(() => {
    if (!selectedStation) return [];
    const q = queueSearch.trim().toLowerCase();
    return tickets
      .filter((t) => {
        if (t.stationId !== selectedStation.id) return false;
        if (t.dateKey !== todayEat) return false;
        if (
          t.status !== 'queued' &&
          t.status !== 'called' &&
          t.status !== 'checked_in' &&
          t.status !== 'refueling'
        ) {
          return false;
        }
        if (!q) return true;
        const phone = (phoneLookup[t.driverUid] || '').toLowerCase();
        return (
          t.tokenCode.toLowerCase().includes(q) ||
          t.plateNumber.toLowerCase().includes(q) ||
          t.driverName.toLowerCase().includes(q) ||
          phone.includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (status: QueueTicket['status']) => {
          if (status === 'refueling') return 0;
          if (status === 'checked_in') return 1;
          if (status === 'called') return 2;
          return 3;
        };
        const r = rank(a.status) - rank(b.status);
        return r !== 0 ? r : a.position - b.position;
      });
  }, [tickets, selectedStation, todayEat, queueSearch, phoneLookup]);

  const hasWaitingToCall = activeQueueForStation.some((t) => t.status === 'queued');
  const calledOrCheckedCount = activeQueueForStation.filter(
    (t) => t.status === 'called' || t.status === 'checked_in' || t.status === 'refueling',
  ).length;
  const completedTodayCount = refillLogs.filter(
    (l) => l.dateKey === todayEat && (!selectedStation || l.stationId === selectedStation.id),
  ).length;

  const filteredQuotas = useMemo(() => {
    const q = lockSearch.trim().toLowerCase();
    return quotas
      .filter((item) => item.dateKey === todayEat)
      .filter((item) => {
        if (!q) return true;
        const phone = (phoneLookup[item.driverUid] || '').toLowerCase();
        return (
          item.plateNumber.toLowerCase().includes(q) ||
          (item.stationName || '').toLowerCase().includes(q) ||
          phone.includes(q)
        );
      })
      .sort((a, b) => Number(b.locked) - Number(a.locked));
  }, [quotas, todayEat, lockSearch, phoneLookup]);

  const filteredLogs = useMemo(() => {
    const q = lockSearch.trim().toLowerCase();
    return refillLogs.filter((log) => {
      if (!q) return true;
      const phone = (phoneLookup[log.driverUid] || '').toLowerCase();
      return (
        log.plateNumber.toLowerCase().includes(q) ||
        log.tokenCode.toLowerCase().includes(q) ||
        log.stationName.toLowerCase().includes(q) ||
        phone.includes(q)
      );
    });
  }, [refillLogs, lockSearch, phoneLookup]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyId(key);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmOverride = async () => {
    if (!overrideTarget) return;
    const trimmed = overrideNote.trim();
    if (trimmed.length < 4) {
      setOverrideError('Enter a short reason for unlocking this daily quota.');
      return;
    }
    setOverrideError(null);
    await runAction(`override-${overrideTarget.id}`, async () => {
      await onOverrideQuota(overrideTarget, trimmed);
      setOverrideTarget(null);
      setOverrideNote('');
    });
  };

  return (
    <div className="space-y-6">
      {/* Mobile secondary tab switcher */}
      <div className="md:hidden grid grid-cols-3 gap-1 p-1 bg-[#111E19] border border-[#243E34] rounded-xl">
        {(
          [
            { id: 'queue', label: t('Live Queue', 'ቀጥታ ተራ') },
            { id: 'stations', label: t('Stations', 'ማደያዎች') },
            { id: 'locks', label: t('Daily Locks', 'መዝጊያዎች') },
          ] as { id: CoordinatorTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectTab(tab.id)}
            className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#172922] text-[#10B981]'
                : 'text-[#769186] hover:text-[#F1F7F4]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Live Queue Control */}
      {activeTab === 'queue' && selectedStation ? (
        <div className="space-y-6">
          {/* Header & Station Selector */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#10B981]">
                {t('Coordinator Console', 'የአስተባባሪ መቆጣጠሪያ')}
              </p>
              <h1 className="text-2xl md:text-3xl font-bold text-[#F1F7F4] tracking-tight">
                {lang === 'am' && selectedStation.amharicName
                  ? selectedStation.amharicName
                  : selectedStation.name}
              </h1>
              <p className="text-xs text-[#769186]">
                {selectedStation.area}
                {selectedStation.plusCode ? ` · ${selectedStation.plusCode}` : ''} ·{' '}
                {selectedStation.is24h ? t('24h Open', '24 ሰዓት ክፍት') : selectedStation.hours}
              </p>
            </div>

            <div className="w-full lg:w-[340px] shrink-0">
              <label
                htmlFor="coord-station-select"
                className="block text-xs font-medium text-[#A6BEB4] mb-1.5"
              >
                {t('Switch managed station', 'ማደያ ቀይር')}
              </label>
              <select
                id="coord-station-select"
                value={selectedStation.id}
                onChange={(e) => setSelectedStationId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] focus:border-[#10B981] outline-none"
              >
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {lang === 'am' && s.amharicName ? s.amharicName : s.name} ({s.waitingCount}{' '}
                    {t('waiting', 'በተራ')})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Station Live Controls Bar */}
          <section className="bg-[#172922] border border-[#243E34] rounded-2xl p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled={busyId === `open-${selectedStation.id}`}
                onClick={() =>
                  runAction(`open-${selectedStation.id}`, () =>
                    onToggleStationOpen(selectedStation),
                  )
                }
                className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  selectedStation.isOpen
                    ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981] hover:bg-[#10B981]/25'
                    : 'bg-[#F43F5E]/15 border-[#F43F5E] text-[#F43F5E] hover:bg-[#F43F5E]/25'
                }`}
              >
                <Power className="w-4 h-4" aria-hidden="true" />
                {selectedStation.isOpen
                  ? t('Station Open', 'ማደያው ክፍት ነው')
                  : t('Station Closed', 'ማደያው ዝግ ነው')}
              </button>

              <div className="inline-flex p-1 bg-[#111E19] border border-[#243E34] rounded-xl">
                {benzineOptions.map((opt) => {
                  const active = selectedStation.benzineStatus === opt.value;
                  const activeStyle =
                    opt.value === 'available'
                      ? 'bg-[#172922] text-[#10B981]'
                      : opt.value === 'low'
                        ? 'bg-[#172922] text-[#F59E0B]'
                        : 'bg-[#172922] text-[#F43F5E]';
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={busyId === `fuel-${selectedStation.id}`}
                      onClick={() =>
                        runAction(`fuel-${selectedStation.id}`, () =>
                          onChangeBenzineStatus(selectedStation, opt.value),
                        )
                      }
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active ? activeStyle : 'text-[#769186] hover:text-[#F1F7F4]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={
                !selectedStation.isOpen ||
                selectedStation.benzineStatus === 'out' ||
                !hasWaitingToCall ||
                busyId === `call-next-${selectedStation.id}`
              }
              onClick={() =>
                runAction(`call-next-${selectedStation.id}`, () =>
                  onCallNextDriver(selectedStation),
                )
              }
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Megaphone className="w-4 h-4" aria-hidden="true" />
              {t('Call Next Driver', 'ቀጣዩን አሽከርካሪ ጥራ')}
            </button>
          </section>

          {/* Vehicle-Type Announcement Panel */}
          <section className="bg-[#172922] border border-[#243E34] rounded-2xl p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-[#F1F7F4] inline-flex items-center gap-2">
                  <Car className="w-4 h-4 text-[#10B981]" aria-hidden="true" />
                  {t('Announce Wanted Vehicle Types', 'የሚፈለጉ ተሽከርካሪዎችን ቀድመው ያሳውቁ')}
                </h2>
                <p className="text-xs text-[#769186]">
                  {t(
                    'Select which vehicle types are accepted right now. Leave all unselected to accept every vehicle.',
                    'አሁን የሚስተናገዱ ተሽከርካሪዎችን ይምረጡ። ሁሉንም ለመፍቀድ ባዶ ይተዉት።',
                  )}
                </p>
              </div>
              <span className="text-xs font-medium text-[#10B981]">
                {formatAllowedVehiclesText(selectedVehicleDraft, lang)}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedVehicleDraft([])}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  selectedVehicleDraft.length === 0
                    ? 'bg-[#10B981] border-[#10B981] text-[#041A12]'
                    : 'bg-[#111E19] border-[#243E34] text-[#A6BEB4] hover:text-[#F1F7F4]'
                }`}
              >
                {t('All Vehicles', 'ሁሉም ተሽከርካሪዎች')}
              </button>
              {ALL_VEHICLE_TYPES.map((vt) => {
                const active = selectedVehicleDraft.includes(vt);
                return (
                  <button
                    key={vt}
                    type="button"
                    onClick={() => toggleDraftVehicle(vt)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FCD34D] font-semibold'
                        : 'bg-[#111E19] border-[#243E34] text-[#A6BEB4] hover:text-[#F1F7F4]'
                    }`}
                  >
                    {getVehicleTypeLabel(vt, lang)}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                maxLength={160}
                value={announcementDraft}
                onChange={(e) => setAnnouncementDraft(e.target.value)}
                placeholder={t(
                  'Optional announcement note (e.g. Bajaj only until noon)',
                  'ተጨማሪ ማስታወቂያ (ምሳሌ፡ ዛሬ ባጃጅ ብቻ)',
                )}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] placeholder:text-[#769186] focus:border-[#10B981] outline-none"
              />
              <button
                type="button"
                disabled={busyId === `vehicles-${selectedStation.id}`}
                onClick={handleSaveVehicleAnnouncement}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                <Megaphone className="w-4 h-4" aria-hidden="true" />
                {t('Broadcast to Drivers', 'ለአሽከርካሪዎች አሳውቅ')}
              </button>
            </div>
          </section>

          {/* Metrics strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-4 md:p-5">
              <p className="text-xs text-[#769186]">Queue Count</p>
              <p className="text-2xl md:text-3xl font-semibold text-[#F1F7F4] tabular-nums mt-1">
                {selectedStation.waitingCount}
              </p>
            </div>
            <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-4 md:p-5">
              <p className="text-xs text-[#769186]">Called / Active Bay</p>
              <p className="text-2xl md:text-3xl font-semibold text-[#F59E0B] tabular-nums mt-1">
                {calledOrCheckedCount}
              </p>
            </div>
            <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-4 md:p-5">
              <p className="text-xs text-[#769186]">Now Serving</p>
              <p className="text-2xl md:text-3xl font-mono font-semibold text-[#10B981] tabular-nums mt-1">
                {selectedStation.nowServingToken}
              </p>
            </div>
            <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-4 md:p-5">
              <p className="text-xs text-[#769186]">Completed Today</p>
              <p className="text-2xl md:text-3xl font-semibold text-[#F1F7F4] tabular-nums mt-1">
                {completedTodayCount}
              </p>
            </div>
          </div>

          {/* Active Station Queue Table */}
          <section className="bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#243E34] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F1F7F4]">
                  {t('Active Queue', 'ንቁ ተራ')} ({activeQueueForStation.length})
                </h2>
                <p className="text-xs text-[#769186] mt-0.5">
                  {t(
                    "Completing a refill locks the driver's daily quota to 0/1. You can also cancel any turn.",
                    'ሙሌት ሲጠናቀቅ የአሽከርካሪው የቀን ኮታ ይቆለፋል። ማንኛውንም ተራ መሰረዝ ይችላሉ።',
                  )}
                </p>
              </div>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#769186] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder={t('Search plate, phone, token...', 'ሰሌዳ፣ ስልክ፣ ቶከን ፈልግ...')}
                  className="w-full sm:w-64 min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] placeholder:text-[#769186] focus:border-[#10B981] outline-none"
                />
              </div>
            </div>

            {activeQueueForStation.length === 0 ? (
              <div className="p-10 text-center space-y-1.5">
                <p className="text-sm font-medium text-[#F1F7F4]">
                  {t('No active queue tickets at this station', 'በዚህ ማደያ ንቁ ተራ የለም')}
                </p>
                <p className="text-xs text-[#769186]">
                  {t(
                    'Drivers who join from the Driver App View appear here immediately.',
                    'ከአሽከርካሪ ገጽ የሚገቡ ወዲያውኑ እዚህ ይታያሉ።',
                  )}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#243E34] text-xs font-medium text-[#769186]">
                      <th className="py-3.5 px-5">{t('Token', 'ቶከን')}</th>
                      <th className="py-3.5 px-5">{t('Driver', 'አሽከርካሪ')}</th>
                      <th className="py-3.5 px-5">{t('Plate', 'ሰሌዳ')}</th>
                      <th className="py-3.5 px-5">{t('Liters', 'ሊትር')}</th>
                      <th className="py-3.5 px-5">{t('Status', 'ሁኔታ')}</th>
                      <th className="py-3.5 px-5 text-right">{t('Actions', 'ድርጊቶች')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#243E34] text-sm">
                    {activeQueueForStation.map((ticket) => {
                      const phone = phoneLookup[ticket.driverUid];
                      const isRowBusy =
                        busyId === `tkt-${ticket.id}` || busyId === `cancel-${ticket.id}`;
                      return (
                        <tr key={ticket.id} className="hover:bg-[#1C3229]/50 transition-colors">
                          <td className="py-4 px-5 font-mono font-semibold text-[#F1F7F4] tabular-nums whitespace-nowrap">
                            #{ticket.tokenCode}
                          </td>
                          <td className="py-4 px-5 min-w-[180px]">
                            <p className="text-[#F1F7F4] font-medium">{ticket.driverName}</p>
                            {phone ? (
                              <p className="text-xs font-mono text-[#769186]">{phone}</p>
                            ) : null}
                          </td>
                          <td className="py-4 px-5 font-mono text-[#A6BEB4] tabular-nums whitespace-nowrap">
                            {ticket.plateNumber}
                          </td>
                          <td className="py-4 px-5 font-mono text-[#F1F7F4] tabular-nums whitespace-nowrap">
                            {ticket.requestedLiters} L
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            <span
                              className={
                                ticket.status === 'refueling' || ticket.status === 'checked_in'
                                  ? 'text-[#10B981] font-medium'
                                  : ticket.status === 'called'
                                    ? 'text-[#F59E0B] font-medium'
                                    : 'text-[#A6BEB4]'
                              }
                            >
                              {ticket.status.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {ticket.status === 'queued' ? (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() =>
                                    runAction(`tkt-${ticket.id}`, () =>
                                      onUpdateTicketStatus(ticket, 'called'),
                                    )
                                  }
                                  className="min-h-[36px] px-3 rounded-lg bg-[#111E19] border border-[#243E34] text-xs font-medium text-[#F59E0B] hover:border-[#F59E0B] cursor-pointer"
                                >
                                  Call
                                </button>
                              ) : null}
                              {ticket.status === 'called' ? (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() =>
                                    runAction(`tkt-${ticket.id}`, () =>
                                      onUpdateTicketStatus(ticket, 'checked_in'),
                                    )
                                  }
                                  className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#111E19] border border-[#243E34] text-xs font-medium text-[#10B981] hover:border-[#10B981] cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                  Arrived
                                </button>
                              ) : null}
                              {ticket.status === 'checked_in' ? (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() =>
                                    runAction(`tkt-${ticket.id}`, () =>
                                      onUpdateTicketStatus(ticket, 'refueling'),
                                    )
                                  }
                                  className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#111E19] border border-[#243E34] text-xs font-medium text-[#F1F7F4] hover:border-[#10B981] cursor-pointer"
                                >
                                  <Fuel className="w-3.5 h-3.5" aria-hidden="true" />
                                  Start Refuel
                                </button>
                              ) : null}
                              {ticket.status === 'checked_in' || ticket.status === 'refueling' || ticket.status === 'called' ? (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() =>
                                    runAction(`tkt-${ticket.id}`, () => onCompleteRefill(ticket))
                                  }
                                  className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#10B981] text-[#041A12] text-xs font-semibold hover:bg-[#22C55E] cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  {t('Complete', 'አጠናቅቅ')}
                                </button>
                              ) : null}
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => setCancelTarget(ticket)}
                                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-[#111E19] border border-[#243E34] text-xs font-medium text-[#A6BEB4] hover:text-[#F43F5E] hover:border-[#F43F5E]/50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                {t('Cancel', 'ሰርዝ')}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* All 15 Stations Quick Controls */}
      {activeTab === 'stations' ? (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-[#F1F7F4]">
              All 15 Hawassa Stations
            </h1>
            <p className="text-sm text-[#A6BEB4] mt-1">
              Toggle open/closed status or benzine availability. Updates reflect immediately in the Driver App View.
            </p>
          </div>

          <div className="bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#243E34] text-xs font-medium text-[#769186]">
                    <th className="py-3.5 px-5">{t('Station', 'ማደያ')}</th>
                    <th className="py-3.5 px-5">{t('Wanted Vehicles', 'የሚፈለጉ ተሽከርካሪዎች')}</th>
                    <th className="py-3.5 px-5">{t('Queue', 'ተራ')}</th>
                    <th className="py-3.5 px-5">{t('Serving', 'አሁን')}</th>
                    <th className="py-3.5 px-5">{t('Status', 'ሁኔታ')}</th>
                    <th className="py-3.5 px-5">{t('Benzine Stock', 'ቤንዚን')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#243E34] text-sm">
                  {stations.map((st) => (
                    <tr key={st.id} className="hover:bg-[#1C3229]/50 transition-colors">
                      <td className="py-4 px-5 min-w-[220px]">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStationId(st.id);
                            onSelectTab('queue');
                          }}
                          className="text-left font-medium text-[#F1F7F4] hover:text-[#10B981] transition-colors cursor-pointer"
                        >
                          {lang === 'am' && st.amharicName ? st.amharicName : st.name}
                        </button>
                        <p className="text-xs text-[#769186] mt-0.5">
                          {st.area}
                          {st.plusCode ? ` · ${st.plusCode}` : ''}
                        </p>
                      </td>
                      <td className="py-4 px-5 text-xs text-[#FCD34D] min-w-[160px]">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStationId(st.id);
                            onSelectTab('queue');
                          }}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <span className="text-[#A6BEB4]">
                            {formatAllowedVehiclesText(st.allowedVehicleTypes, lang)}
                          </span>
                          {st.vehicleAnnouncement ? (
                            <span className="block text-[11px] text-[#FCD34D] mt-0.5 truncate max-w-[200px]">
                              {st.vehicleAnnouncement}
                            </span>
                          ) : null}
                        </button>
                      </td>
                      <td className="py-4 px-5 font-mono tabular-nums text-[#F1F7F4] whitespace-nowrap">
                        {st.waitingCount}
                      </td>
                      <td className="py-4 px-5 font-mono tabular-nums text-[#10B981] whitespace-nowrap">
                        {st.nowServingToken}
                      </td>
                      <td className="py-4 px-5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(`open-all-${st.id}`, () => onToggleStationOpen(st))
                          }
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            st.isOpen
                              ? 'bg-[#10B981]/15 border-[#10B981]/60 text-[#10B981]'
                              : 'bg-[#F43F5E]/15 border-[#F43F5E]/60 text-[#F43F5E]'
                          }`}
                        >
                          {st.isOpen ? t('Open', 'ክፍት') : t('Closed', 'ዝግ')}
                        </button>
                      </td>
                      <td className="py-4 px-5 whitespace-nowrap">
                        <div className="inline-flex p-0.5 bg-[#111E19] border border-[#243E34] rounded-lg">
                          {benzineOptions.map((opt) => {
                            const active = st.benzineStatus === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  runAction(`fuel-all-${st.id}`, () =>
                                    onChangeBenzineStatus(st, opt.value),
                                  )
                                }
                                className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                                  active
                                    ? opt.value === 'available'
                                      ? 'bg-[#172922] text-[#10B981]'
                                      : opt.value === 'low'
                                        ? 'bg-[#172922] text-[#F59E0B]'
                                        : 'bg-[#172922] text-[#F43F5E]'
                                    : 'text-[#769186] hover:text-[#F1F7F4]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* Daily Locks & Refill Logs */}
      {activeTab === 'locks' ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-[#F1F7F4]">
                Daily Quota Locks &amp; Refill Logs
              </h1>
              <p className="text-sm text-[#A6BEB4] mt-1">
                Search by plate number, phone, or station to inspect or override a daily lock.
              </p>
            </div>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#769186] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={lockSearch}
                onChange={(e) => setLockSearch(e.target.value)}
                placeholder="Search plate or phone..."
                className="w-full sm:w-64 min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] placeholder:text-[#769186] focus:border-[#10B981] outline-none"
              />
            </div>
          </div>

          {/* Today's Quota Lock Ledger */}
          <section className="bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#243E34]">
              <h2 className="text-base font-semibold text-[#F1F7F4]">
                Today&apos;s Daily Locks ({todayEat} EAT)
              </h2>
            </div>

            {filteredQuotas.length === 0 ? (
              <p className="p-8 text-sm text-[#769186] text-center">
                No daily quota records match that search.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#243E34] text-xs font-medium text-[#769186]">
                      <th className="py-3.5 px-5">Plate</th>
                      <th className="py-3.5 px-5">Quota Status</th>
                      <th className="py-3.5 px-5">Station / Note</th>
                      <th className="py-3.5 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#243E34] text-sm">
                    {filteredQuotas.map((q) => {
                      const isLocked = q.locked || q.usedCount >= 1;
                      const phone = phoneLookup[q.driverUid];
                      return (
                        <tr key={q.id} className="hover:bg-[#1C3229]/50 transition-colors">
                          <td className="py-4 px-5 whitespace-nowrap">
                            <p className="font-mono font-semibold text-[#F1F7F4] tabular-nums">
                              {q.plateNumber}
                            </p>
                            {phone ? (
                              <p className="text-xs font-mono text-[#769186]">{phone}</p>
                            ) : null}
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium ${
                                isLocked ? 'text-[#F59E0B]' : 'text-[#10B981]'
                              }`}
                            >
                              {isLocked ? (
                                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              {isLocked ? '0/1 Locked' : '1/1 Eligible'}
                            </span>
                          </td>
                          <td className="py-4 px-5 min-w-[220px]">
                            <p className="text-[#F1F7F4]">{q.stationName || 'Not yet refilled'}</p>
                            {q.overrideNote ? (
                              <p className="text-xs text-[#10B981] mt-0.5">
                                {t('Override note:', 'የመክፈቻ ምክንያት፡')} {q.overrideNote}
                              </p>
                            ) : q.completedAt ? (
                              <p className="text-xs text-[#769186] mt-0.5">
                                {t('Completed today', 'ዛሬ ተጠናቋል')}
                              </p>
                            ) : null}
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            {isLocked ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setOverrideTarget(q);
                                  setOverrideNote('');
                                  setOverrideError(null);
                                }}
                                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-[#111E19] border border-[#F59E0B]/60 text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/10 transition-colors cursor-pointer"
                              >
                                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                                Override Lock
                              </button>
                            ) : (
                              <span className="text-xs text-[#769186]">Eligible</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Completed Refill Audit Log */}
          <section className="bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#243E34]">
              <h2 className="text-base font-semibold text-[#F1F7F4]">
                Completed Refill Logs ({filteredLogs.length})
              </h2>
            </div>

            {filteredLogs.length === 0 ? (
              <p className="p-8 text-sm text-[#769186] text-center">No refill logs found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#243E34] text-xs font-medium text-[#769186]">
                      <th className="py-3.5 px-5">Token</th>
                      <th className="py-3.5 px-5">Plate</th>
                      <th className="py-3.5 px-5">Station</th>
                      <th className="py-3.5 px-5 text-right">{t('Liters', 'ሊትር')}</th>
                      <th className="py-3.5 px-5 text-right">{t('Date', 'ቀን')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#243E34] text-sm">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#1C3229]/50 transition-colors">
                        <td className="py-4 px-5 font-mono text-[#10B981] tabular-nums whitespace-nowrap">
                          #{log.tokenCode}
                        </td>
                        <td className="py-4 px-5 font-mono text-[#F1F7F4] tabular-nums whitespace-nowrap">
                          {log.plateNumber}
                        </td>
                        <td className="py-4 px-5 text-[#A6BEB4] min-w-[220px]">
                          {log.stationName}
                        </td>
                        <td className="py-4 px-5 font-mono text-[#F1F7F4] tabular-nums text-right whitespace-nowrap">
                          {log.liters} L
                        </td>
                        <td className="py-4 px-5 text-[#769186] text-right whitespace-nowrap tabular-nums">
                          {log.dateKey}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* Mandatory-note Override Lock Modal */}
      {overrideTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="override-modal-title"
          onClick={() => setOverrideTarget(null)}
        >
          <div
            className="w-full max-w-md bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="override-modal-title" className="text-lg font-semibold text-[#F1F7F4]">
                  Override Daily Lock
                </h3>
                <p className="text-xs text-[#A6BEB4] mt-1">
                  Unlock plate{' '}
                  <span className="font-mono text-[#F1F7F4]">{overrideTarget.plateNumber}</span>{' '}
                  back to 1/1 Remaining Today.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                aria-label="Close override dialog"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#769186] hover:text-[#F1F7F4] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="override-note" className="text-xs font-medium text-[#A6BEB4]">
                Coordinator override reason (required)
              </label>
              <textarea
                id="override-note"
                rows={3}
                maxLength={240}
                value={overrideNote}
                onChange={(e) => setOverrideNote(e.target.value)}
                placeholder="e.g. Authorized emergency medical transport refill"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] placeholder:text-[#769186] focus:border-[#10B981] outline-none resize-none"
              />
            </div>

            {overrideError ? (
              <p className="text-xs text-[#F43F5E]" role="alert">
                {overrideError}
              </p>
            ) : null}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#F1F7F4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmOverride}
                className="flex-1 min-h-[44px] rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] cursor-pointer"
              >
                Unlock to 1/1
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Coordinator Cancel Turn Confirmation Modal */}
      {cancelTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="coord-cancel-title"
          onClick={() => setCancelTarget(null)}
        >
          <div
            className="w-full max-w-sm bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="coord-cancel-title" className="text-lg font-semibold text-[#F1F7F4]">
              {t('Cancel driver turn?', 'የአሽከርካሪውን ተራ ይሰርዙ?')}
            </h3>
            <p className="text-sm text-[#A6BEB4] leading-relaxed">
              {t(
                `Token #${cancelTarget.tokenCode} (${cancelTarget.plateNumber}) will be removed from the active queue immediately. The driver will keep their 1/1 quota.`,
                `ቶከን #${cancelTarget.tokenCode} (${cancelTarget.plateNumber}) ወዲያውኑ ከተራ ይሰረዛል። የአሽከርካሪው 1/1 ኮታ አይጠፋም።`,
              )}
            </p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#F1F7F4] cursor-pointer"
              >
                {t('Keep turn', 'ተራውን አቆይ')}
              </button>
              <button
                type="button"
                disabled={busyId === `cancel-${cancelTarget.id}`}
                onClick={handleConfirmCancelTicket}
                className="flex-1 min-h-[44px] rounded-xl bg-[#F43F5E] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busyId === `cancel-${cancelTarget.id}`
                  ? t('Cancelling...', 'በመሰረዝ ላይ...')
                  : t('Yes, cancel', 'አዎ፣ ሰርዝ')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
