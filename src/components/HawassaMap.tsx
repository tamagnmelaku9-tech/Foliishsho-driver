import type { FuelStation, StationCorridor } from '../types';
import { useLanguage } from '../lib/i18n';

interface HawassaMapProps {
  stations: FuelStation[];
  selectedCorridor: StationCorridor | 'all';
  onSelectCorridor: (corridor: StationCorridor | 'all') => void;
  onSelectStation: (station: FuelStation) => void;
}

const CORRIDORS: { id: StationCorridor | 'all'; en: string; am: string }[] = [
  { id: 'all', en: 'All areas', am: 'ሁሉም አካባቢ' },
  { id: 'north', en: 'Tikurwuha', am: 'ጥቁር ውሃ' },
  { id: 'central', en: 'Piassa & Menaheria', am: 'ፒያሳ እና መናኸሪያ' },
  { id: 'university', en: 'University Rd', am: 'ዩኒቨርሲቲ መንገድ' },
  { id: 'south', en: 'Dilla Rd', am: 'ዲላ መንገድ' },
];

export function HawassaMap({
  stations,
  selectedCorridor,
  onSelectCorridor,
  onSelectStation,
}: HawassaMapProps) {
  const { t } = useLanguage();
  return (
    <div className="bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden flex flex-col">
      <div className="px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#243E34]">
        <div>
          <h2 className="text-base font-semibold text-[#F1F7F4]">
            {t('Hawassa Corridor Map', 'የሀዋሳ አካባቢ ካርታ')}
          </h2>
          <p className="text-xs text-[#769186] mt-0.5">
            {t(
              'Select a pin to check live queue or filter by corridor',
              'የቀጥታ ተራውን ለማየት ምልክት ይምረጡ ወይም በአካባቢ ያጣሩ',
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 bg-[#111E19] p-1 rounded-xl">
          {CORRIDORS.map((c) => {
            const active = selectedCorridor === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCorridor(c.id)}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#172922] text-[#10B981]'
                    : 'text-[#769186] hover:text-[#F1F7F4]'
                }`}
              >
                {t(c.en, c.am)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Zero-API-Key Schematic SVG Map of Hawassa & Lake Hawassa */}
      <div className="relative w-full aspect-[16/9] md:aspect-[16/8] bg-[#0F1B17]">
        <svg
          viewBox="0 0 100 62"
          className="w-full h-full block"
          role="img"
          aria-label="Schematic map of 15 active fuel stations across Hawassa corridors"
        >
          {/* Subtle grid */}
          <defs>
            <pattern id="hawassa-grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#182C24" strokeWidth="0.25" />
            </pattern>
          </defs>
          <rect width="100" height="62" fill="url(#hawassa-grid)" />

          {/* Lake Hawassa shoreline (west side) */}
          <path
            d="M 0 0 L 24 0 C 26 8, 22 15, 25 22 C 28 30, 22 39, 25 48 C 27 54, 21 58, 19 62 L 0 62 Z"
            fill="#0D2621"
            stroke="#1D4A3F"
            strokeWidth="0.4"
          />
          <text
            x="11"
            y="31"
            fill="#4B8071"
            fontSize="2.7"
            fontFamily="Plus Jakarta Sans, sans-serif"
            textAnchor="middle"
            fontWeight="500"
          >
            Lake Hawassa
          </text>

          {/* Primary Hawassa roads (A8 / Addis-Hawassa-Dilla / University Rd / Ring Rd) */}
          <path
            d="M 52 0 L 54 14 L 58 22 L 50 30 L 46 38 L 49 48 L 54 62"
            fill="none"
            stroke="#274338"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M 27 24 L 46 25 L 70 25 L 88 30"
            fill="none"
            stroke="#223B31"
            strokeWidth="0.8"
          />
          <path
            d="M 48 31 L 67 31 L 84 36 L 78 52 L 52 50"
            fill="none"
            stroke="#223B31"
            strokeWidth="0.7"
            strokeDasharray="1.5 1"
          />
          <path
            d="M 26 42 L 48 44 L 74 44"
            fill="none"
            stroke="#223B31"
            strokeWidth="0.7"
          />

          {/* Corridor area labels */}
          <text x="53" y="4.5" fill="#5E7B70" fontSize="2.1" textAnchor="middle">
            Tikurwuha (A8 North)
          </text>
          <text x="34" y="21.5" fill="#5E7B70" fontSize="2.0" textAnchor="middle">
            Piassa
          </text>
          <text x="72" y="22.5" fill="#5E7B70" fontSize="2.0" textAnchor="middle">
            University Rd
          </text>
          <text x="55" y="59.5" fill="#5E7B70" fontSize="2.1" textAnchor="middle">
            Dilla Rd South
          </text>

          {/* Active Station Pins */}
          {stations.map((station) => {
            const x = station.mapX;
            // Compress 0-100 Y into 0-62 viewBox cleanly
            const y = 4 + (station.mapY / 100) * 52;
            const inSelected =
              selectedCorridor === 'all' || station.corridor === selectedCorridor;

            let fill = '#10B981'; // Available
            if (!station.isOpen || station.benzineStatus === 'out') {
              fill = '#64748B'; // Closed / out
            } else if (station.benzineStatus === 'low') {
              fill = '#F59E0B'; // Low stock
            }

            return (
              <g
                key={station.id}
                role="button"
                tabIndex={0}
                aria-label={`${station.name}, ${station.isOpen ? station.benzineStatus : 'closed'}, ${station.waitingCount} waiting`}
                onClick={() => onSelectStation(station)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectStation(station);
                  }
                }}
                className="cursor-pointer transition-opacity duration-150 focus:outline-none"
                style={{ opacity: inSelected ? 1 : 0.25 }}
              >
                <circle cx={x} cy={y} r="3.4" fill="transparent" />
                <circle
                  cx={x}
                  cy={y}
                  r={inSelected ? '2.1' : '1.5'}
                  fill={fill}
                  stroke="#0B1411"
                  strokeWidth="0.65"
                />
                {inSelected && station.isOpen && station.waitingCount > 0 ? (
                  <text
                    x={x}
                    y={y - 3}
                    fill="#D1E4DC"
                    fontSize="1.9"
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="middle"
                  >
                    {station.waitingCount}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>

        {/* Quiet legend */}
        <div className="absolute bottom-3 left-3 flex items-center gap-3.5 text-[11px] text-[#A6BEB4] bg-[#0B1411]/88 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-[#243E34]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
            {t('Benzine Ready', 'ቤንዚን ዝግጁ')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" aria-hidden="true" />
            {t('Low Stock', 'በማለቅ ላይ')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#64748B]" aria-hidden="true" />
            {t('Closed / Out', 'ዝግ / አልቋል')}
          </span>
        </div>
      </div>
    </div>
  );
}
