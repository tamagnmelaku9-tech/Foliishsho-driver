import { useEffect, useState } from 'react';

interface SplashScreenProps {
  ready: boolean;
}

export function SplashScreen({ ready }: SplashScreenProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setMinElapsed(true), 1050);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready || !minElapsed) return;
    setHiding(true);
    const done = window.setTimeout(() => setHidden(true), 320);
    return () => window.clearTimeout(done);
  }, [ready, minElapsed]);

  if (hidden) return null;

  return (
    <div
      aria-label="Foliishsho is loading"
      className={`fixed inset-0 z-[100] bg-[#FFD400] flex flex-col items-center justify-center px-6 transition-opacity duration-300 ${
        hiding ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-4 select-none">
        <div className="relative flex flex-col items-center justify-center">
          <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-[32px] bg-[#111111] shadow-[0_18px_48px_rgba(17,17,17,0.28)] p-2 flex items-center justify-center">
            <img
              src="/app-logo.png"
              alt="Foliishsho logo"
              className="w-full h-full rounded-[24px] object-cover"
            />
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-2">
            <span className="text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] leading-none">
              ፎሊሾ
            </span>
          </div>
          <p className="text-sm font-bold tracking-[0.14em] uppercase text-[#111111]/85">
            Foliishsho
          </p>
        </div>
      </div>

      <div className="absolute bottom-10 left-0 right-0 flex flex-col items-center gap-2">
        <span className="text-xs font-semibold text-[#111111]/70">
          Hawassa · ሀዋሳ
        </span>
      </div>
    </div>
  );
}
