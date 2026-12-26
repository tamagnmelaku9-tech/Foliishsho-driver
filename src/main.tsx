import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './lib/i18n.tsx';
import './index.css';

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
      'min-h-dvh bg-[#0B1411] text-[#F1F7F4] flex items-center justify-center p-6 font-sans';
    const card = document.createElement('div');
    card.className =
      'max-w-md w-full bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-3';
    const title = document.createElement('h1');
    title.className = 'text-lg font-semibold text-[#F1F7F4]';
    title.textContent = 'ፎሊሾ (Foliishsho) failed to start';
    const body = document.createElement('p');
    body.className = 'text-sm text-[#A6BEB4] break-words';
    body.textContent = msg;
    card.appendChild(title);
    card.appendChild(body);
    wrap.appendChild(card);
    rootEl.replaceChildren(wrap);
  }
}
