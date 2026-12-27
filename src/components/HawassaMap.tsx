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
    <div className="bg-[#F4F4F5] rounded-[28px] overflow-hidden flex flex-col">
      <div className="px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E6EA]">
        <div>
          <h2 className="text-base font-bold text-[#111111]">
            {t('Hawassa Corridor Map', 'የሀዋሳ አካባቢ ካርታ')}
          </h2>
          <p className="text-xs text-[#5C5F66] mt-0.5">
            {t(
              'Tap a pin to check wait time or filter by area',
              'የቀጥታ ተራውን ለማየት ምልክት ይምረጡ ወይም በአካባቢ ያጣሩ',
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-2xl">
          {CORRIDORS.map((c) => {
            const active = selectedCorridor === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCorridor(c.id)}
                className={`min-h-[34px] px-3 py-1 text-xs font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#FFD400] text-[#111111]'
                    : 'text-[#5C5F66] hover:text-[#111111]'
                }`}
              >
                {t(c.en, c.am)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clean Daylight Yango-Style Map of Hawassa & Lake Hawassa */}
      <div className="relative w-full aspect-[16/9] md:aspect-[16/8] bg-[#F5F5F2]">
        <svg
          viewBox="0 0 100 62"
          className="w-full h-full block"
          role="img"
          aria-label="Schematic map of 15 active fuel stations across Hawassa corridors"
        >
          {/* Soft city block grid */}
          <defs>
            <pattern id="hawassa-grid-light" width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#EBEBE6" strokeWidth="0.35" />
            </pattern>
          </defs>
          <rect width="100" height="62" fill="url(#hawassa-grid-light)" />

          {/* Lake Hawassa shoreline (west side) */}
          <path
            d="M 0 0 L 24 0 C 26 8, 22 15, 25 22 C 28 30, 22 39, 25 48 C 27 54, 21 58, 19 62 L 0 62 Z"
            fill="#DCECF5"
            stroke="#C3DFEE"
            strokeWidth="0.5"
          />
          <text
            x="11"
            y="31"
            fill="#5B849B"
            fontSize="2.7"
            fontFamily="Plus Jakarta Sans, sans-serif"
            textAnchor="middle"
            fontWeight="600"
          >
            Lake Hawassa
          </text>

          {/* Primary Hawassa roads (crisp white avenues) */}
          <path
            d="M 52 0 L 54 14 L 58 22 L 50 30 L 46 38 L 49 48 L 54 62"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.0"
            strokeLinecap="round"
          />
          <path
            d="M 27 24 L 46 25 L 70 25 L 88 30"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <path
            d="M 48 31 L 67 31 L 84 36 L 78 52 L 52 50"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.1"
            strokeDasharray="1.8 1.2"
          />
          <path
            d="M 26 42 L 48 44 L 74 44"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.1"
          />

          {/* Corridor area labels */}
          <text x="53" y="4.5" fill="#7A7E87" fontSize="2.1" textAnchor="middle" fontWeight="600">
            Tikurwuha (A8)
          </text>
          <text x="34" y="21.5" fill="#7A7E87" fontSize="2.0" textAnchor="middle" fontWeight="600">
            Piassa
          </text>
          <text x="72" y="22.5" fill="#7A7E87" fontSize="2.0" textAnchor="middle" fontWeight="600">
            University Rd
          </text>
          <text x="55" y="59.5" fill="#7A7E87" fontSize="2.1" textAnchor="middle" fontWeight="600">
            Dilla Rd South
          </text>

          {/* Active Station Pins */}
          {stations.map((station) => {
            const x = station.mapX;
            const y = 4 + (station.mapY / 100) * 52;
            const inSelected =
              selectedCorridor === 'all' || station.corridor === selectedCorridor;

            let fill = '#FFD400'; // Available (Yango yellow)
            let stroke = '#111111';
            if (!station.isOpen || station.benzineStatus === 'out') {
              fill = '#9CA3AF'; // Closed / out
              stroke = '#FFFFFF';
            } else if (station.benzineStatus === 'low') {
              fill = '#111111'; // Low stock (charcoal)
              stroke = '#FFD400';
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
                <circle cx={x} cy={y} r="3.8" fill="transparent" />
                <circle
                  cx={x}
                  cy={y}
                  r={inSelected ? '2.3' : '1.6'}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="0.65"
                />
                {inSelected && station.isOpen && station.waitingCount > 0 ? (
                  <text
                    x={x}
                    y={y - 3.2}
                    fill="#111111"
                    fontSize="1.9"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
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
        <div className="absolute bottom-3 left-3 flex items-center gap-3.5 text-[11px] font-semibold text-[#111111] bg-white/95 backdrop-blur-xs px-3 py-1.5 rounded-xl shadow-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFD400] ring-1 ring-[#111111]" aria-hidden="true" />
            {t('Has Fuel', 'ቤንዚን አለ')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#111111] ring-1 ring-[#FFD400]" aria-hidden="true" />
            {t('Low', 'እያለቀ')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#9CA3AF]" aria-hidden="true" />
            {t('Closed / Out', 'ዝግ / አልቋል')}
          </span>
        </div>
      </div>
    </div>
  );
}
