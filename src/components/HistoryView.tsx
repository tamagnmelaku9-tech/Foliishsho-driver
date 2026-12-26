import { useMemo, useState } from 'react';
import type { QueueTicket, RefillLogEntry } from '../types';
import { formatEatDateTime } from '../lib/eatTime';
import { Search } from 'lucide-react';

interface HistoryViewProps {
  refillLogs: RefillLogEntry[];
  tickets: QueueTicket[];
}

export function HistoryView({ refillLogs, tickets }: HistoryViewProps) {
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
        (t) =>
          !q ||
          t.stationName.toLowerCase().includes(q) ||
          t.plateNumber.toLowerCase().includes(q) ||
          t.tokenCode.toLowerCase().includes(q),
      ),
    [tickets, q],
  );

  const totalLiters = useMemo(
    () => refillLogs.reduce((acc, log) => acc + log.liters, 0),
    [refillLogs],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-3xl font-semibold text-[#F1F7F4]">
            Refill History
          </h1>
          <p className="text-sm text-[#A6BEB4]">
            {refillLogs.length} completed refills ·{' '}
            <span className="font-mono text-[#F1F7F4] tabular-nums">{totalLiters} L</span> recorded
            (EAT timestamps)
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="inline-flex p-1 bg-[#111E19] border border-[#243E34] rounded-xl">
            <button
              type="button"
              onClick={() => setSection('refills')}
              className={`min-h-[38px] px-4 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                section === 'refills'
                  ? 'bg-[#172922] text-[#10B981]'
                  : 'text-[#769186] hover:text-[#F1F7F4]'
              }`}
            >
              Completed Refills
            </button>
            <button
              type="button"
              onClick={() => setSection('tickets')}
              className={`min-h-[38px] px-4 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                section === 'tickets'
                  ? 'bg-[#172922] text-[#10B981]'
                  : 'text-[#769186] hover:text-[#F1F7F4]'
              }`}
            >
              All Queue Tokens
            </button>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#769186] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plate or station..."
              className="w-full sm:w-56 min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] placeholder:text-[#769186] focus:border-[#10B981] outline-none"
            />
          </div>
        </div>
      </div>

      <div className="bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden">
        {section === 'refills' ? (
          filteredRefills.length === 0 ? (
            <p className="p-8 text-sm text-[#769186] text-center">
              No completed refills match your search.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#243E34] text-xs font-medium text-[#769186]">
                    <th className="py-3.5 px-5">Token</th>
                    <th className="py-3.5 px-5">Station</th>
                    <th className="py-3.5 px-5">Plate</th>
                    <th className="py-3.5 px-5 text-right">Liters</th>
                    <th className="py-3.5 px-5 text-right">Completed (EAT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#243E34] text-sm">
                  {filteredRefills.map((log) => (
                    <tr key={log.id} className="hover:bg-[#1C3229]/60 transition-colors">
                      <td className="py-4 px-5 font-mono text-[#10B981] tabular-nums whitespace-nowrap">
                        #{log.tokenCode}
                      </td>
                      <td className="py-4 px-5 text-[#F1F7F4] min-w-[220px]">
                        {log.stationName}
                      </td>
                      <td className="py-4 px-5 font-mono text-[#A6BEB4] tabular-nums whitespace-nowrap">
                        {log.plateNumber}
                      </td>
                      <td className="py-4 px-5 font-mono text-[#F1F7F4] tabular-nums text-right whitespace-nowrap">
                        {log.liters} L
                      </td>
                      <td className="py-4 px-5 text-[#769186] text-right whitespace-nowrap tabular-nums">
                        {formatEatDateTime(log.completedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredTickets.length === 0 ? (
          <p className="p-8 text-sm text-[#769186] text-center">
            No queue tokens found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#243E34] text-xs font-medium text-[#769186]">
                  <th className="py-3.5 px-5">Token</th>
                  <th className="py-3.5 px-5">Station</th>
                  <th className="py-3.5 px-5">Plate</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5 text-right">Created (EAT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#243E34] text-sm">
                {filteredTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-[#1C3229]/60 transition-colors">
                    <td className="py-4 px-5 font-mono text-[#F1F7F4] tabular-nums whitespace-nowrap">
                      #{t.tokenCode}
                    </td>
                    <td className="py-4 px-5 text-[#F1F7F4] min-w-[220px]">
                      {t.stationName}
                    </td>
                    <td className="py-4 px-5 font-mono text-[#A6BEB4] tabular-nums whitespace-nowrap">
                      {t.plateNumber}
                    </td>
                    <td className="py-4 px-5 whitespace-nowrap">
                      <span
                        className={
                          t.status === 'completed'
                            ? 'text-[#10B981]'
                            : t.status === 'cancelled' || t.status === 'no_show'
                              ? 'text-[#F43F5E]'
                              : 'text-[#F59E0B]'
                        }
                      >
                        {t.status.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </span>
                    </td>
                    <td className="py-4 px-5 text-[#769186] text-right whitespace-nowrap tabular-nums">
                      {formatEatDateTime(t.createdAt)}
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
