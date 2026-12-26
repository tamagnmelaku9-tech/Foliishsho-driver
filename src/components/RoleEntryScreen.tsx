import {
  ClipboardList,
  Fuel,
  ArrowRight,
  Lock,
  Radio,
} from 'lucide-react';
import type { AppRole } from '../types';
import { LanguageToggle, useLanguage } from '../lib/i18n';

interface RoleEntryScreenProps {
  openStationsCount: number;
  benzineReadyCount: number;
  totalActiveQueue: number;
  onSelectRole: (role: Exclude<AppRole, 'entry'>) => void;
}

export function RoleEntryScreen({
  openStationsCount,
  benzineReadyCount,
  totalActiveQueue,
  onSelectRole,
}: RoleEntryScreenProps) {
  const { t } = useLanguage();

  return (
    <div className="min-h-dvh bg-[#0B1411] text-[#F1F7F4] flex flex-col">
      {/* Clean single-row header */}
      <header className="h-[64px] border-b border-[#243E34] bg-[#0B1411]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-5 md:px-8 flex items-center justify-between gap-4">
          <span className="text-2xl font-bold tracking-tight text-[#F1F7F4] whitespace-nowrap">
            <span>ፎሊሾ</span>
            <span className="hidden sm:inline text-base font-medium text-[#769186] ml-2">
              Foliishsho
            </span>
          </span>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-[#769186] whitespace-nowrap">
              {t('Hawassa', 'ሀዋሳ')}
            </span>
            <LanguageToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 md:px-8 py-10 md:py-16 flex flex-col justify-center gap-10">
        {/* Hero strip with photography */}
        <section className="relative rounded-2xl overflow-hidden border border-[#243E34] bg-[#111E19]">
          <img
            src="/src/assets/images/hero_hawassa_station_1798283117573.jpg"
            alt="Fuel station in Hawassa, Ethiopia at twilight"
            referrerPolicy="no-referrer"
            className="w-full h-[200px] md:h-[240px] object-cover object-center opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1411]/95 via-[#0B1411]/75 to-[#0B1411]/30" />
          <div className="absolute inset-0 p-6 md:p-10 flex flex-col justify-end md:justify-center max-w-2xl space-y-3">
            <p className="text-xs font-medium text-[#10B981]">
              {t(
                'ፎሊሾ · Foliishsho · Hawassa Fuel Queue System',
                'ፎሊሾ · Foliishsho · የሀዋሳ ነዳጅ ተራ ስርዓት',
              )}
            </p>
            <h1 className="text-3xl md:text-[42px] font-bold text-[#F1F7F4] leading-tight tracking-tight">
              {t('Choose your portal to continue.', 'ለመቀጠል የሚገቡበትን ገጽ ይምረጡ።')}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:text-sm text-[#A6BEB4]">
              <span className="tabular-nums">
                {openStationsCount}/15 {t('stations open', 'ማደያዎች ክፍት')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {benzineReadyCount} {t('benzine ready', 'ቤንዚን ዝግጁ')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {totalActiveQueue} {t('drivers waiting', 'አሽከርካሪዎች በተራ')}
              </span>
            </div>
          </div>
        </section>

        {/* Two strictly separated role portal cards */}
        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          <button
            type="button"
            onClick={() => onSelectRole('driver')}
            className="group text-left bg-[#172922] border border-[#243E34] hover:border-[#10B981] rounded-2xl p-7 md:p-8 flex flex-col justify-between gap-6 transition-colors cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#111E19] border border-[#243E34] group-hover:border-[#10B981]/60 flex items-center justify-center text-[#10B981] transition-colors">
                <Fuel className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold text-[#F1F7F4] group-hover:text-[#10B981] transition-colors">
                  {t('Driver App View', 'የአሽከርካሪ መተግበሪያ')}
                </h2>
                <p className="text-sm text-[#A6BEB4] leading-relaxed">
                  {t(
                    'Browse all 15 active Hawassa stations, check live benzine availability and allowed vehicle types, reserve a digital token, and get a 10-minute alert.',
                    '15ቱን የሀዋሳ ማደያዎች ይመልከቱ፣ የቤንዚን አቅርቦትና የሚፈቀዱ ተሽከርካሪዎችን ያረጋግጡ፣ የዲጂታል ተራ ቶከን ይያዙ እና 10 ደቂቃ ሲቀር ማሳወቂያ ይቀበሉ።',
                  )}
                </p>
              </div>
              <ul className="space-y-1.5 text-xs text-[#769186] pt-1">
                <li>{t('Live queue wait times & Plus Codes', 'የተራ ቆይታ ጊዜ እና ቦታ ኮድ')}</li>
                <li>{t('Scannable digital token, check-in & cancel', 'ዲጂታል ቶከን፣ መግቢያ እና መሰረዣ')}</li>
                <li>{t('10-minute reminder & 1/1 daily quota', 'የ10 ደቂቃ ማሳወቂያ እና የቀን 1/1 ኮታ')}</li>
              </ul>
            </div>

            <div className="pt-4 border-t border-[#243E34] flex items-center justify-between text-sm font-semibold text-[#10B981]">
              <span>{t('Open Driver Portal', 'የአሽከርካሪ ገጽ ክፈት')}</span>
              <ArrowRight
                className="w-4 h-4 group-hover:translate-x-1 transition-transform"
                aria-hidden="true"
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectRole('coordinator')}
            className="group text-left bg-[#172922] border border-[#243E34] hover:border-[#10B981] rounded-2xl p-7 md:p-8 flex flex-col justify-between gap-6 transition-colors cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#111E19] border border-[#243E34] group-hover:border-[#10B981]/60 flex items-center justify-center text-[#10B981] transition-colors">
                <ClipboardList className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold text-[#F1F7F4] group-hover:text-[#10B981] transition-colors">
                  {t('Coordinator Dashboard', 'የአስተባባሪ ዳሽቦርድ')}
                </h2>
                <p className="text-sm text-[#A6BEB4] leading-relaxed">
                  {t(
                    'Announce which vehicle types are accepted, manage station queues, call the next driver, cancel turns, complete refills, and update fuel stock.',
                    'የትኛው ተሽከርካሪ እንደሚፈቀድ ቀድመው ያሳውቁ፣ ተራውን ያስተዳድሩ፣ ቀጣዩን አሽከርካሪ ይጥሩ፣ ተራ ይሰርዙ፣ ሙሌት ያጠናቅቁ እና ነዳጅ አቅርቦት ያዘምኑ።',
                  )}
                </p>
              </div>
              <ul className="space-y-1.5 text-xs text-[#769186] pt-1">
                <li>{t('Announce allowed vehicle types ahead', 'የሚፈለግ ተሽከርካሪ አይነት ቀድሞ ማሳወቅ')}</li>
                <li>{t('Call next, cancel turn & complete refill', 'መጥራት፣ ተራ መሰረዝ እና ሙሌት ማጠናቀቅ')}</li>
                <li>{t('Instant open/closed & stock toggles', 'ፈጣን ክፍት/ዝግ እና የነዳጅ አቅርቦት ቁጥጥር')}</li>
              </ul>
            </div>

            <div className="pt-4 border-t border-[#243E34] flex items-center justify-between text-sm font-semibold text-[#10B981]">
              <span>{t('Open Coordinator Console', 'የአስተባባሪ ገጽ ክፈት')}</span>
              <ArrowRight
                className="w-4 h-4 group-hover:translate-x-1 transition-transform"
                aria-hidden="true"
              />
            </div>
          </button>
        </div>

        {/* Quiet sync explanation footer */}
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#769186]">
          <span className="inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
            {t(
              'Changes sync immediately between both views',
              'ለውጦች በሁለቱም ገጾች ወዲያውኑ ይመሳሰላሉ',
            )}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#769186]" aria-hidden="true" />
            {t('1 refill per driver per day', 'በቀን 1 ጊዜ ቤንዚን ብቻ')}
          </span>
        </div>
      </main>
    </div>
  );
}
