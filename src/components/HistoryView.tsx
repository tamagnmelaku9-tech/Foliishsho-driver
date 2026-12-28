import { useMemo, useState } from 'react';
import type { QueueTicket, RefillLogEntry } from '../types';
import { useLanguage } from '../lib/i18n';
import { Search } from 'lucide-react';

interface HistoryViewProps {
  refillLogs: RefillLogEntry[];
  tickets: QueueTicket[];
}

export function HistoryView({ refillLogs, tickets }: HistoryViewProps) {
  const { t } = useLanguage();
  const [section, setSection] = useState<'refills' | 'tickets'>('refills');
  const [search, setSearch] = useState('');

  const q = search.trim().toLowerCase();

  const filteredRefills = useMemo(
    () =>
      refillLogs.filter(
        (log) =>
          !q ||
          log.stationName.toLowerCase().includes(q) ||
          log.plateNumber.toLowerCase().includes(q) ||
          log.tokenCode.toLowerCase().includes(q),
      ),
    [refillLogs, q],
  );

  const filteredTickets = useMemo(
    () =>
      tickets.filter(
        (ticket) =>
          !q ||
          ticket.stationName.toLowerCase().includes(q) ||
          ticket.plateNumber.toLowerCase().includes(q) ||
          ticket.tokenCode.toLowerCase().includes(q),
      ),
    [tickets, q],
  );

  const totalLiters = useMemo(
    () => refillLogs.reduce((acc, log) => acc + log.liters, 0),
    [refillLogs],
  );

  const statusLabel = (status: QueueTicket['status']) => {
    switch (status) {
      case 'queued':
        return t('Queued', 'በተራ ላይ');
      case 'called':
        return t('Called', 'ተጠርቷል');
      case 'checked_in':
        return t('Checked In', 'ደርሷል');
      case 'completed':
        return t('Completed', 'ተጠናቋል');
      case 'cancelled':
        return t('Cancelled', 'ተሰርዟል');
      case 'no_show':
        return t('No Show', 'አልተገኘም');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-3xl font-bold text-[#111111]">
            {t('Refill History', 'የመሙላት ታሪክ')}
          </h1>
          <p className="text-sm text-[#5C5F66]">
            {t(
              `${refillLogs.length} ${refillLogs.length === 1 ? 'completed refill' : 'completed refills'} · `,
              `${refillLogs.length} የተጠናቀቁ ሙሌቶች · `,
            )}
            <span className="font-mono font-bold text-[#111111] tabular-nums">{totalLiters} L</span>{' '}
            {t('recorded', 'ተመዝግቧል')}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="inline-flex p-1 bg-[#F4F4F5] rounded-2xl">
            <button
              type="button"
              onClick={() => setSection('refills')}
              className={`min-h-[40px] px-4 text-xs font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                section === 'refills'
                  ? 'bg-[#FFD400] text-[#111111]'
                  : 'text-[#5C5F66] hover:text-[#111111]'
              }`}
            >
              {t('Completed Refills', 'የተጠናቀቁ ሙሌቶች')}
            </button>
            <button
              type="button"
              onClick={() => setSection('tickets')}
              className={`min-h-[40px] px-4 text-xs font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                section === 'tickets'
                  ? 'bg-[#FFD400] text-[#111111]'
                  : 'text-[#5C5F66] hover:text-[#111111]'
              }`}
            >
              {t('All Queue Tokens', 'ሁሉም የተራ ቶከኖች')}
            </button>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#7A7E87] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search plate or station...', 'ታርጋ ወይም ማደያ ፈልግ...')}
              className="w-full sm:w-56 min-h-[46px] pl-10 pr-3.5 rounded-2xl bg-[#F4F4F5] text-sm text-[#111111] placeholder:text-[#7A7E87] focus:bg-white focus:ring-2 focus:ring-[#FFD400] outline-none"
            />
          </div>
        </div>
      </div>

      <div className="bg-[#F4F4F5] rounded-[28px] overflow-hidden">
        {section === 'refills' ? (
          filteredRefills.length === 0 ? (
            <p className="p-10 text-sm text-[#5C5F66] text-center">
              {t('No completed refills match your search.', 'ከፍለጋዎ ጋር የሚዛመድ የተጠናቀቀ ሙሌት የለም።')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E6EA] text-xs font-bold text-[#7A7E87]">
                    <th className="py-3.5 px-5">{t('Token', 'ቶከን')}</th>
                    <th className="py-3.5 px-5">{t('Station', 'ማደያ')}</th>
                    <th className="py-3.5 px-5">{t('Plate', 'ታርጋ')}</th>
                    <th className="py-3.5 px-5 text-right">{t('Liters', 'ሊትር')}</th>
                    <th className="py-3.5 px-5 text-right">{t('Date', 'ቀን')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E6EA] text-sm bg-white">
                  {filteredRefills.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAFAFB] transition-colors">
                      <td className="py-4 px-5 font-mono font-bold text-[#111111] tabular-nums whitespace-nowrap">
                        #{log.tokenCode}
                      </td>
                      <td className="py-4 px-5 font-medium text-[#111111] min-w-[220px]">
                        {log.stationName}
                      </td>
                      <td className="py-4 px-5 font-mono text-[#5C5F66] tabular-nums whitespace-nowrap">
                        {log.plateNumber}
                      </td>
                      <td className="py-4 px-5 font-mono font-bold text-[#111111] tabular-nums text-right whitespace-nowrap">
                        {log.liters} L
                      </td>
                      <td className="py-4 px-5 text-[#7A7E87] text-right whitespace-nowrap tabular-nums">
                        {log.dateKey}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredTickets.length === 0 ? (
          <p className="p-10 text-sm text-[#5C5F66] text-center">
            {t('No queue tokens found.', 'ምንም የተራ ቶከን አልተገኘም።')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E6EA] text-xs font-bold text-[#7A7E87]">
                  <th className="py-3.5 px-5">{t('Token', 'ቶከን')}</th>
                  <th className="py-3.5 px-5">{t('Station', 'ማደያ')}</th>
                  <th className="py-3.5 px-5">{t('Plate', 'ታርጋ')}</th>
                  <th className="py-3.5 px-5">{t('Status', 'ሁኔታ')}</th>
                  <th className="py-3.5 px-5 text-right">{t('Date', 'ቀን')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E6EA] text-sm bg-white">
                {filteredTickets.map((ticket) => (
                  <tr key={ticket.id} className="hover:bg-[#FAFAFB] transition-colors">
                    <td className="py-4 px-5 font-mono font-bold text-[#111111] tabular-nums whitespace-nowrap">
                      #{ticket.tokenCode}
                    </td>
                    <td className="py-4 px-5 font-medium text-[#111111] min-w-[220px]">
                      {ticket.stationName}
                    </td>
                    <td className="py-4 px-5 font-mono text-[#5C5F66] tabular-nums whitespace-nowrap">
                      {ticket.plateNumber}
                    </td>
                    <td className="py-4 px-5 whitespace-nowrap font-semibold">
                      <span
                        className={
                          ticket.status === 'completed'
                            ? 'text-[#16A34A]'
                            : ticket.status === 'cancelled' || ticket.status === 'no_show'
                              ? 'text-[#DC2626]'
                              : 'text-[#B45309]'
                        }
                      >
                        {statusLabel(ticket.status)}
                      </span>
                    </td>
                    <td className="py-4 px-5 text-[#7A7E87] text-right whitespace-nowrap tabular-nums">
                      {ticket.dateKey}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
