import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../lib/i18n';

interface PWAInstallPromptProps {
  variant?: 'card' | 'button' | 'menu-row';
  dismissible?: boolean;
}

export function PWAInstallPrompt({
  variant = 'button',
  dismissible = false,
}: PWAInstallPromptProps) {
  const { t } = useLanguage();
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    dismissed,
    dismissBanner,
    install,
  } = usePWAInstall();

  const [guideOpen, setGuideOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Never show install UI when already running as an installed standalone app
  if (isInstalled) return null;
  if (dismissible && dismissed && variant === 'card') return null;

  const handleAction = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setGuideOpen(true);
      }
      return;
    }
    setGuideOpen(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted webview
    }
  };

  const guideModal = guideOpen ? (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={() => setGuideOpen(false)}
    >
      <div
        className="w-full sm:max-w-sm bg-white rounded-t-[28px] sm:rounded-[28px] p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/app-logo.png"
              alt="Foliishsho logo"
              className="w-12 h-12 rounded-2xl object-cover shrink-0 shadow-xs"
            />
            <div>
              <h3
                id="pwa-install-guide-title"
                className="text-base font-bold text-[#111111] leading-tight"
              >
                {t('Install ፎሊሾ App', 'የፎሊሾ አፕሊኬሽንን ይጫኑ')}
              </h3>
              <p className="text-xs text-[#7A7E87] mt-0.5">
                {t('Open directly from your home screen', 'በቀጥታ ከስልክዎ ስክሪን ይክፈቱት')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setGuideOpen(false)}
            aria-label={t('Close', 'ዝጋ')}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-[#F4F4F5] text-[#111111] hover:bg-[#EBEBEE] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-[#F4F4F5] rounded-[22px] p-4 space-y-3 text-sm text-[#111111]">
          {isInAppBrowser ? (
            <>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FFD400] text-[#111111] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p className="leading-snug">
                  {t(
                    'Tap the menu (⋮) and choose "Open in Chrome" or "Open in Safari".',
                    'ላይኛውን ነጥብ (⋮) ተጭነው "Open in Chrome" ወይም "Open in Safari" ይምረጡ።',
                  )}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FFD400] text-[#111111] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p className="leading-snug">
                  {t(
                    'Then tap "Install App" or "Add to Home Screen".',
                    'ከዚያም "Install App" ወይም "Add to Home Screen" የሚለውን ይጫኑ።',
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-white text-[#111111] text-xs font-bold hover:bg-[#EBEBEE] transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#16A34A]" aria-hidden="true" />
                    {t('Link copied — paste in Chrome/Safari', 'ሊንኩ ተቀድቷል — በChrome/Safari ይክፈቱ')}
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    {t('Copy app link', 'የአፕሊኬሽኑን ሊንክ ቅዳ')}
                  </>
                )}
              </button>
            </>
          ) : isIOS ? (
            <>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FFD400] text-[#111111] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p className="leading-snug">
                  {t(
                    'Tap the Share button at the bottom of Safari.',
                    'ከታች ያለውን Share (አጋራ) ምልክት ይጫኑ።',
                  )}{' '}
                  <Share className="inline w-4 h-4 -mt-0.5 text-[#111111]" aria-hidden="true" />
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FFD400] text-[#111111] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p className="leading-snug">
                  {t(
                    'Scroll down and tap "Add to Home Screen".',
                    'ወደ ታች አንሸራተው "Add to Home Screen" የሚለውን ይጫኑ።',
                  )}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FFD400] text-[#111111] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <p className="leading-snug">
                  {t(
                    'Tap "Add" — Foliishsho will appear as an app icon!',
                    '"Add" የሚለውን ይጫኑ — ፎሊሾ እንደ አፕ በስልክዎ ላይ ይቀመጣል!',
                  )}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FFD400] text-[#111111] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p className="leading-snug">
                  {isAndroid
                    ? t(
                        'Tap the browser menu (⋮) in the top-right corner of Chrome.',
                        'በChrome ላይኛው ቀኝ ጥግ ያለውን ሶስት ነጥብ (⋮) ይጫኑ።',
                      )
                    : t(
                        'Open your browser menu or look for the install icon in the address bar.',
                        'የብራውዘርዎን ሜኑ ወይም በአድራሻ መስመሩ ላይ ያለውን የመጫኛ ምልክት ይጫኑ።',
                      )}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FFD400] text-[#111111] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p className="leading-snug">
                  {t(
                    'Select "Install app" or "Add to Home screen".',
                    '"Install app" ወይም "Add to Home screen" የሚለውን ይምረጡ።',
                  )}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FFD400] text-[#111111] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <p className="leading-snug">
                  {t(
                    'Confirm Install — tap the Foliishsho icon anytime to open.',
                    '"Install" ብለው ያረጋግጡ — ሁሌም እንደ አፕ እየነኩ ይግቡ።',
                  )}
                </p>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen(false)}
          className="w-full min-h-[48px] rounded-2xl bg-[#FFD400] text-[#111111] text-sm font-bold hover:bg-[#F5C700] transition-colors cursor-pointer"
        >
          {t('Got it', 'ተረድቻለሁ')}
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'button') {
    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          title={t('Download & Install App', 'አፕሊኬሽኑን አውርድ / ጫን')}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FFD400] text-[#111111] text-xs font-bold hover:bg-[#F5C700] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{t('Install App', 'አፕ ጫን')}</span>
          <span className="sm:hidden">{t('App', 'አፕ')}</span>
        </button>
        {guideModal}
      </>
    );
  }

  if (variant === 'menu-row') {
    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-black/[0.03] transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/app-logo.png"
              alt="Foliishsho logo"
              className="w-9 h-9 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#111111] truncate">
                {t('Download & Install App', 'አፕሊኬሽኑን አውርድ / ጫን')}
              </p>
              <p className="text-xs text-[#7A7E87] truncate">
                {t('Save Foliishsho to your phone home screen', 'ፎሊሾን በስልክዎ ላይ እንደ አፕ ያስቀምጡ')}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFD400] text-[#111111] text-xs font-bold shrink-0">
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {t('Install', 'ጫን')}
          </span>
        </button>
        {guideModal}
      </>
    );
  }

  // Default full install card (Sign-In screen, Driver Home, Coordinator Portal)
  return (
    <>
      <div className="w-full bg-[#111111] text-white rounded-[24px] p-4 flex items-center gap-3.5 shadow-[0_6px_24px_rgba(17,17,17,0.12)]">
        <img
          src="/app-logo.png"
          alt="Foliishsho app logo"
          className="w-12 h-12 rounded-2xl object-cover shrink-0 ring-1 ring-white/15"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#FFD400] shrink-0" aria-hidden="true" />
            <p className="text-sm font-bold text-white truncate">
              {t('Get the Foliishsho App', 'የፎሊሾ አፕሊኬሽንን ያውርዱ')}
            </p>
          </div>
          <p className="text-xs text-white/70 leading-snug mt-0.5">
            {t(
              'Install once on your phone — no need to open links every time.',
              'አንዴ በስልክዎ ይጫኑ — ሁሌ ሊንክ መንካት አያስፈልግም።',
            )}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-[#FFD400] text-[#111111] text-xs font-bold hover:bg-[#F5C700] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
          >
            {isInstallable ? (
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{t('Install App', 'አፕ ጫን')}</span>
          </button>
          {dismissible ? (
            <button
              type="button"
              onClick={dismissBanner}
              aria-label={t('Dismiss install banner', 'ዝጋ')}
              className="min-h-[36px] min-w-[30px] flex items-center justify-center rounded-lg text-white/50 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      {guideModal}
    </>
  );
}
