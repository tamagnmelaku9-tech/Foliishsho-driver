import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './lib/i18n.tsx';
import './index.css';

// Register service worker for PWA installability and automatic updates
try {
  registerSW({ immediate: true });
} catch {
  // Ignore registration failures in restricted sandboxed contexts
}

const rootEl = document.getElementById('root');

if (rootEl) {
  try {
    createRoot(rootEl).render(
      <ErrorBoundary>
        <LanguageProvider>
          <App />
        </LanguageProvider>
      </ErrorBoundary>,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const wrap = document.createElement('div');
    wrap.className =
      'min-h-dvh bg-white text-[#111111] flex items-center justify-center p-6 font-sans';
    const card = document.createElement('div');
    card.className =
      'max-w-md w-full bg-[#F4F4F5] border border-[#E6E6EA] rounded-[28px] p-6 space-y-3';
    const title = document.createElement('h1');
    title.className = 'text-lg font-bold text-[#111111]';
    title.textContent = 'ፎሊሾ (Foliishsho) failed to start';
    const body = document.createElement('p');
    body.className = 'text-sm text-[#52525B] break-words';
    body.textContent = msg;
    card.appendChild(title);
    card.appendChild(body);
    wrap.appendChild(card);
    rootEl.replaceChildren(wrap);
  }
}
