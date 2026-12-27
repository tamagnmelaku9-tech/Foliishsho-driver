import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  X,
} from 'lucide-react';
import {
  FIREBASE_PROJECT_ID,
  formatAuthError,
  loadFirebaseClient,
  sendPasswordReset,
  signInWithEmailPassword,
  signInWithGoogle,
  signUpWithEmailPassword,
} from '../lib/firebase';
import { useLanguage } from '../lib/i18n';
import type { User } from 'firebase/auth';

type AuthMode = 'signin' | 'signup' | 'reset';

interface AuthModalProps {
  open: boolean;
  embedded?: boolean;
  onClose: () => void;
  onSuccess: (user: User, isNewAccount: boolean) => void;
}

export function AuthModal({ open, embedded = false, onClose, onSuccess }: AuthModalProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string>('');
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      void loadFirebaseClient();
    }
  }, [open]);

  if (!open) return null;

  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : '';

  const getErrorCode = (err: unknown): string =>
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  const handleCopyDomain = async () => {
    if (!currentHostname) return;
    try {
      await navigator.clipboard.writeText(currentHostname);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setErrorCode('');
    setInfo(null);
  };

  const handleGoogleClick = async () => {
    setError(null);
    setErrorCode('');
    setInfo(null);
    setGoogleBusy(true);
    try {
      const user = await signInWithGoogle();
      onSuccess(user, false);
      onClose();
    } catch (err) {
      setErrorCode(getErrorCode(err));
      setError(formatAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode('');
    setInfo(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError(t('Enter a valid email address.', 'ትክክለኛ የኢሜይል አድራሻ ያስገቡ።'));
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendPasswordReset(trimmedEmail);
        setInfo(
          t(
            'Password reset link sent. Check your inbox (and spam folder).',
            'የይለፍ ቃል መቀየሪያ ሊንክ ተልኳል። ኢሜይልዎን (ወይም ስፓም) ይመልከቱ።',
          ),
        );
      } catch (err) {
        setErrorCode(getErrorCode(err));
        setError(formatAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError(t('Password must be at least 6 characters.', 'የይለፍ ቃል ቢያንስ 6 ፊደላት መሆን አለበት።'));
      return;
    }

    if (mode === 'signup' && fullName.trim().length < 2) {
      setError(t('Enter your full name to create an account.', 'መለያ ለመፍጠር ሙሉ ስምዎን ያስገቡ።'));
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const user = await signUpWithEmailPassword(fullName, trimmedEmail, password);
        onSuccess(user, true);
        onClose();
      } else {
        const user = await signInWithEmailPassword(trimmedEmail, password);
        onSuccess(user, false);
        onClose();
      }
    } catch (err) {
      setErrorCode(getErrorCode(err));
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const cardContent = (
    <div
      className={
        embedded
          ? 'w-full max-w-md bg-white border border-[#ECECEE] rounded-[28px] p-6 sm:p-8 space-y-5 shadow-[0_8px_40px_rgba(17,17,17,0.06)]'
          : 'w-full sm:max-w-md max-h-[92dvh] overflow-y-auto bg-white rounded-t-[28px] sm:rounded-[28px] p-6 sm:p-7 space-y-5 shadow-2xl'
      }
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          {embedded ? (
            <div className="inline-flex items-center gap-2.5 mb-1.5">
              <img
                src="/app-logo.png"
                alt="Foliishsho app logo"
                className="w-11 h-11 rounded-2xl object-cover shrink-0 shadow-xs"
              />
              <div className="flex flex-col">
                <div className="inline-flex items-center gap-1.5">
                  <span className="text-2xl font-bold tracking-tight text-[#111111] leading-none">
                    ፎሊሾ
                  </span>
                  <span className="text-[11px] font-bold bg-[#FFD400] text-[#111111] px-1.5 py-0.5 rounded-md leading-none">
                    Hawassa
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#7A7E87] mt-0.5">
                  Foliishsho Fuel Queue
                </span>
              </div>
            </div>
          ) : null}
          <h2 id="auth-modal-title" className="text-xl font-bold text-[#111111]">
            {mode === 'signin'
              ? t('Sign in to continue', 'ለመቀጠል ይግቡ')
              : mode === 'signup'
                ? t('Create your account', 'አዲስ መለያ ይፍጠሩ')
                : t('Reset password', 'የይለፍ ቃል ይቀይሩ')}
          </h2>
          <p className="text-sm text-[#5C5F66]">
            {t(
              'Use Google or your email to access Foliishsho.',
              'ወደ ፎሊሾ ለመግባት Google ወይም ኢሜይልዎን ይጠቀሙ።',
            )}
          </p>
        </div>
        {!embedded ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close sign in dialog', 'የመግቢያ መስኮት ዝጋ')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#F4F4F5] text-[#111111] hover:bg-[#EBEBEE] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Mode switch tabs */}
      {mode !== 'reset' ? (
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F4F5] rounded-2xl">
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className={`min-h-[42px] rounded-xl text-sm font-bold transition-colors cursor-pointer ${
              mode === 'signin'
                ? 'bg-white text-[#111111] shadow-xs'
                : 'text-[#5C5F66] hover:text-[#111111]'
            }`}
          >
            {t('Sign In', 'ግባ')}
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`min-h-[42px] rounded-xl text-sm font-bold transition-colors cursor-pointer ${
              mode === 'signup'
                ? 'bg-white text-[#111111] shadow-xs'
                : 'text-[#5C5F66] hover:text-[#111111]'
            }`}
          >
            {t('Sign Up', 'ተመዝገብ')}
          </button>
        </div>
      ) : null}

      {/* Google Sign-In button */}
      {mode !== 'reset' ? (
        <>
          <button
            type="button"
            disabled={googleBusy || busy}
            onClick={handleGoogleClick}
            className="w-full min-h-[50px] px-4 rounded-2xl bg-[#F4F4F5] text-[#111111] text-sm font-bold flex items-center justify-center gap-2.5 hover:bg-[#EBEBEE] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {googleBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            <span>
              {googleBusy
                ? t('Connecting to Google...', 'ወደ Google በመገናኘት ላይ...')
                : t('Continue with Google', 'በGoogle ይቀጥሉ')}
            </span>
          </button>

          <div className="flex items-center gap-3 text-xs text-[#7A7E87]">
            <span className="flex-1 h-px bg-[#ECECEE]" aria-hidden="true" />
            <span>{t('or use email', 'ወይም ኢሜይል ይጠቀሙ')}</span>
            <span className="flex-1 h-px bg-[#ECECEE]" aria-hidden="true" />
          </div>
        </>
      ) : null}

      {/* Email / Password form */}
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'signup' ? (
          <div className="space-y-1.5">
            <label htmlFor="auth-name" className="text-xs font-semibold text-[#5C5F66]">
              {t('Full name', 'ሙሉ ስም')}
            </label>
            <input
              id="auth-name"
              type="text"
              autoComplete="name"
              placeholder={t('Abebe Kebede', 'አበበ ከበደ')}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F4F4F5] text-sm text-[#111111] placeholder:text-[#7A7E87] focus:bg-white focus:ring-2 focus:ring-[#FFD400] outline-none"
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="auth-email" className="text-xs font-semibold text-[#5C5F66]">
            {t('Email address', 'የኢሜይል አድራሻ')}
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F4F4F5] text-sm text-[#111111] placeholder:text-[#7A7E87] focus:bg-white focus:ring-2 focus:ring-[#FFD400] outline-none"
          />
        </div>

        {mode !== 'reset' ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="auth-password" className="text-xs font-semibold text-[#5C5F66]">
                {t('Password', 'የይለፍ ቃል')}
              </label>
              {mode === 'signin' ? (
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-xs font-semibold text-[#111111] hover:underline cursor-pointer"
                >
                  {t('Forgot password?', 'የይለፍ ቃል ረሱ?')}
                </button>
              ) : null}
            </div>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder={t('At least 6 characters', 'ቢያንስ 6 ፊደላት')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[48px] pl-4 pr-12 rounded-2xl bg-[#F4F4F5] text-sm text-[#111111] placeholder:text-[#7A7E87] focus:bg-white focus:ring-2 focus:ring-[#FFD400] outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#5C5F66] hover:text-[#111111] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="space-y-3 p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] leading-relaxed"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>

            {errorCode === 'auth/unauthorized-domain' && FIREBASE_PROJECT_ID ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {currentHostname ? (
                  <button
                    type="button"
                    onClick={handleCopyDomain}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-white border border-[#E8E8EC] text-xs font-semibold text-[#111111] cursor-pointer"
                  >
                    {copiedDomain ? (
                      <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {copiedDomain ? 'Domain copied' : 'Copy domain'}
                  </button>
                ) : null}
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-[#FFD400] text-[#111111] text-xs font-bold hover:bg-[#F5C700]"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  Open Firebase Settings
                </a>
              </div>
            ) : null}

            {errorCode === 'auth/operation-not-allowed' && FIREBASE_PROJECT_ID ? (
              <div className="pt-1">
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-[#FFD400] text-[#111111] text-xs font-bold hover:bg-[#F5C700]"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  Enable Email/Password in Firebase
                </a>
              </div>
            ) : null}
          </div>
        ) : null}

        {info ? (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#ECFDF3] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{info}</span>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy || googleBusy}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] rounded-2xl bg-[#FFD400] text-[#111111] text-sm font-bold hover:bg-[#F5C700] active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Mail className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {busy
              ? t('Please wait...', 'እባክዎ ይጠብቁ...')
              : mode === 'signin'
                ? t('Sign In', 'ግባ')
                : mode === 'signup'
                  ? t('Create Account', 'መለያ ፍጠር')
                  : t('Send Reset Link', 'የመቀየሪያ ሊንክ ላክ')}
          </span>
        </button>

        {mode === 'reset' ? (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="w-full text-center text-xs font-semibold text-[#5C5F66] hover:text-[#111111] py-1 cursor-pointer"
          >
            {t('Back to Sign In', 'ወደ መግቢያ ተመለስ')}
          </button>
        ) : null}
      </form>

      <p className="text-[11px] text-[#7A7E87] text-center leading-relaxed">
        {t(
          'Your account email automatically opens your assigned portal.',
          'ኢሜይልዎ በቀጥታ ወደ ትክክለኛው ገጽ ይወስድዎታል።',
        )}
      </p>
    </div>
  );

  if (embedded) return cardContent;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      {cardContent}
    </div>
  );
}
