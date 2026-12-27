import { useState, type FormEvent } from 'react';
import type {
  DailyQuotaRecord,
  DriverProfile,
  DriverVehicle,
  VehicleType,
} from '../types';
import { FIELD_LIMITS, VALIDATION_PATTERNS } from '../types';
import { sanitizePlateKey } from '../data/hawassaStations';
import { getEatDateKey } from '../lib/eatTime';
import { ALL_VEHICLE_TYPES, getVehicleTypeLabel, useLanguage } from '../lib/i18n';
import { PWAInstallPrompt } from './PWAInstallBanner';
import {
  Check,
  Car,
  ChevronRight,
  LogIn,
  LogOut,
  MailCheck,
  Plus,
  Trash2,
  User as UserIcon,
} from 'lucide-react';

interface ProfileViewProps {
  profile: DriverProfile;
  vehicles: DriverVehicle[];
  selectedVehicleId: string;
  quotas: DailyQuotaRecord[];
  isSignedIn: boolean;
  isGoogleUser?: boolean;
  authEmail?: string | null;
  emailVerified?: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onResendVerification?: () => void;
  onRefreshAuth?: () => void;
  onSelectVehicleId: (id: string) => void;
  onUpdateProfile: (fullName: string, phone: string) => Promise<void>;
  onAddVehicle: (plateNumber: string, label: string, vehicleType: VehicleType) => Promise<void>;
  onRemoveVehicle: (vehicleId: string) => Promise<void>;
}

export function ProfileView({
  profile,
  vehicles,
  selectedVehicleId,
  quotas,
  isSignedIn,
  isGoogleUser = false,
  authEmail,
  emailVerified = true,
  authBusy,
  onSignIn,
  onSignOut,
  onResendVerification,
  onRefreshAuth,
  onSelectVehicleId,
  onUpdateProfile,
  onAddVehicle,
  onRemoveVehicle,
}: ProfileViewProps) {
  const { lang, t } = useLanguage();
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [plate, setPlate] = useState('');
  const [label, setLabel] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('sedan');
  const [vehicleError, setVehicleError] = useState<string | null>(null);
  const [addingVehicle, setAddingVehicle] = useState(false);

  const today = getEatDateKey();

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const trimmedName = fullName.trim().slice(0, FIELD_LIMITS.NAME_MAX);
    const trimmedPhone = phone.trim().slice(0, FIELD_LIMITS.PHONE_MAX);
    if (trimmedName.length < 2) {
      setProfileError(t('Enter your full name.', 'ሙሉ ስምዎን ያስገቡ።'));
      return;
    }
    if (!VALIDATION_PATTERNS.PHONE.test(trimmedPhone)) {
      setProfileError(
        t(
          'Enter a valid Ethiopian phone number (e.g. +251 91 612 4820).',
          'ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (ለምሳሌ +251 91 612 4820)።',
        ),
      );
      return;
    }
    await onUpdateProfile(trimmedName, trimmedPhone);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2000);
  };

  const handleAddVehicleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setVehicleError(null);
    const normalizedPlate = plate.toUpperCase().trim().slice(0, FIELD_LIMITS.PLATE_MAX);
    const trimmedLabel = label.trim().slice(0, FIELD_LIMITS.VEHICLE_LABEL_MAX);

    if (!VALIDATION_PATTERNS.PLATE.test(normalizedPlate)) {
      setVehicleError(
        t(
          'Use uppercase letters, digits, or hyphens (e.g. SM 2-48192).',
          'ትልቅ ፊደላት፣ ቁጥሮች ወይም ሰረዝ ይጠቀሙ (ለምሳሌ SM 2-48192)።',
        ),
      );
      return;
    }
    if (trimmedLabel.length < 2) {
      setVehicleError(
        t('Add a short label such as Toyota Corolla.', 'አጭር ስም ያስገቡ (ለምሳሌ Toyota Corolla)።'),
      );
      return;
    }
    setAddingVehicle(true);
    try {
      await onAddVehicle(normalizedPlate, trimmedLabel, vehicleType);
      setPlate('');
      setLabel('');
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      let msg = raw || t('Unable to save vehicle.', 'ተሽከርካሪውን ማስቀመጥ አልተቻለም።');
      if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
        msg = isGoogleUser
          ? t(
              'Cloud permission blocked saving this vehicle. Please sign out and sign back in with Google, then try again.',
              'ተሽከርካሪውን በክላውድ ማስቀመጥ አልተቻለም። እባክዎ ወጥተው በGoogle እንደገና ይግቡ።',
            )
          : t(
              'Verify your email address first to save vehicles across devices.',
              'ተሽከርካሪዎችን በስልኮች መካከል ለማስቀመጥ በመጀመሪያ ኢሜይልዎን ያረጋግጡ።',
            );
      }
      setVehicleError(msg);
    } finally {
      setAddingVehicle(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Yango-style centered avatar header */}
      <div className="flex flex-col items-center text-center py-2 space-y-2">
        <div className="w-24 h-24 rounded-full bg-[#F4F4F5] flex items-center justify-center ring-4 ring-[#FFD400]/50">
          <UserIcon className="w-10 h-10 text-[#111111]" strokeWidth={1.8} aria-hidden="true" />
        </div>
        <div className="space-y-0.5">
          <h1 className="text-2xl font-bold text-[#111111]">{profile.fullName}</h1>
          <p className="text-sm font-mono text-[#7A7E87]">{profile.phone}</p>
          {authEmail ? (
            <p className="text-xs text-[#7A7E87]">{authEmail}</p>
          ) : null}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left: Grouped soft-gray profile & account blocks */}
        <div className="lg:col-span-5 space-y-5">
          <section className="bg-[#F4F4F5] rounded-[28px] overflow-hidden">
            <PWAInstallPrompt variant="menu-row" />
          </section>

          <section className="bg-[#F4F4F5] rounded-[28px] p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">
              {t('Driver Details', 'የሾፌር መረጃ')}
            </h2>

            <form onSubmit={handleProfileSave} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="driver-name" className="text-xs font-semibold text-[#5C5F66]">
                  {t('Full name', 'ሙሉ ስም')}
                </label>
                <input
                  id="driver-name"
                  type="text"
                  maxLength={FIELD_LIMITS.NAME_MAX}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-white text-sm text-[#111111] focus:ring-2 focus:ring-[#FFD400] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="driver-phone" className="text-xs font-semibold text-[#5C5F66]">
                  {t('Phone number', 'ስልክ ቁጥር')}
                </label>
                <input
                  id="driver-phone"
                  type="tel"
                  maxLength={FIELD_LIMITS.PHONE_MAX}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-white text-sm font-mono text-[#111111] focus:ring-2 focus:ring-[#FFD400] outline-none"
                />
              </div>

              {profileError ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {profileError}
                </p>
              ) : null}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-2xl bg-[#FFD400] text-[#111111] text-sm font-bold hover:bg-[#F5C700] transition-colors cursor-pointer"
              >
                {profileSaved ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    {t('Saved', 'ተቀምጧል')}
                  </>
                ) : (
                  t('Save driver details', 'የሾፌር መረጃ አስቀምጥ')
                )}
              </button>
            </form>
          </section>

          <section className="bg-[#F4F4F5] rounded-[28px] overflow-hidden">
            <div className="p-6 space-y-3">
              <h2 className="text-base font-bold text-[#111111]">
                {t('Account', 'መለያ')}
              </h2>
              <p className="text-xs text-[#5C5F66] leading-relaxed">
                {isSignedIn
                  ? t(
                      `Signed in as ${authEmail || 'driver'}. Your profile, vehicles, and queue tokens sync across devices.`,
                      `እንደ ${authEmail || 'ሾፌር'} ገብተዋል። መገለጫዎ፣ ተሽከርካሪዎችዎ እና የተራ ቶከኖችዎ በስልኮች መካከል ይመሳሰላሉ።`,
                    )
                  : t('Sign in to sync your account.', 'መለያዎን ለማመሳሰል ይግቡ።')}
              </p>

              {isSignedIn && !emailVerified && !isGoogleUser ? (
                <div className="rounded-2xl bg-[#FEF3C7] p-3.5 space-y-3">
                  <p className="text-xs text-[#92400E] leading-relaxed font-medium">
                    {t(
                      'Verify your email address to enable cloud saves. Check your inbox (and spam folder), then tap refresh.',
                      'የክላውድ ማስቀመጫን ለማንቃት ኢሜይልዎን ያረጋግጡ። የማረጋገጫ ሊንኩን በኢሜይልዎ ውስጥ ይመልከቱ።',
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {onResendVerification ? (
                      <button
                        type="button"
                        onClick={onResendVerification}
                        className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-xl bg-white text-xs font-bold text-[#111111] cursor-pointer"
                      >
                        <MailCheck className="w-4 h-4" aria-hidden="true" />
                        {t('Resend email', 'እንደገና ላክ')}
                      </button>
                    ) : null}
                    {onRefreshAuth ? (
                      <button
                        type="button"
                        onClick={onRefreshAuth}
                        className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#FFD400] text-[#111111] text-xs font-bold cursor-pointer"
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                        {t("I've verified — refresh", 'አረጋግጫለሁ — አድስ')}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="border-t border-[#E6E6EA]">
              {isSignedIn ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full min-h-[54px] px-6 flex items-center justify-between text-sm font-bold text-[#DC2626] hover:bg-[#EBEBEE] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    {t('Sign out', 'ውጣ')}
                  </span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authBusy}
                  className="w-full min-h-[54px] px-6 flex items-center justify-between text-sm font-bold text-[#111111] hover:bg-[#EBEBEE] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    {authBusy ? t('Opening...', 'በመክፈት ላይ...') : t('Sign in / Sign up', 'ግባ / ተመዝገብ')}
                  </span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Right: Vehicles & Add Vehicle */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-[#F4F4F5] rounded-[28px] overflow-hidden">
            <div className="px-6 py-5 border-b border-[#E6E6EA]">
              <h2 className="text-base font-bold text-[#111111]">
                {t('My Vehicles', 'የእኔ ተሽከርካሪዎች')}
              </h2>
              <p className="text-xs text-[#5C5F66] mt-0.5">
                {t(
                  'Tap a plate to make it active. Each plate allows 1 benzine refill per day.',
                  'ታርጋውን ለመምረጥ ይጫኑ። እያንዳንዱ ታርጋ በቀን 1 ጊዜ ቤንዚን ብቻ ይሞላል።',
                )}
              </p>
            </div>

            {vehicles.length === 0 ? (
              <p className="p-6 text-sm text-[#5C5F66]">
                {t('No vehicles added yet. Add your first plate below.', 'ገና ምንም ተሽከርካሪ አልተጨመረም። ከታች ያስገቡ።')}
              </p>
            ) : (
              <ul className="divide-y divide-[#E6E6EA]">
                {vehicles.map((v) => {
                  const plateKey = sanitizePlateKey(v.plateNumber);
                  const qRecord = quotas.find(
                    (q) => q.dateKey === today && sanitizePlateKey(q.plateNumber) === plateKey,
                  );
                  const isLocked = Boolean(qRecord?.locked || (qRecord && qRecord.usedCount >= 1));
                  const isSelected = v.id === selectedVehicleId;

                  return (
                    <li
                      key={v.id}
                      className={`px-6 py-4 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-[#FFF8CC]/70' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectVehicleId(v.id)}
                        className="flex items-center gap-3.5 text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <span
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-[#FFD400] text-[#111111]' : 'bg-white text-[#5C5F66]'
                          }`}
                        >
                          <Car className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-mono text-sm font-bold text-[#111111] tabular-nums">
                            {v.plateNumber}
                          </p>
                          <p className="text-xs text-[#5C5F66] truncate">
                            {v.label} · {getVehicleTypeLabel(v.vehicleType, lang)}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-xs font-bold ${
                            isLocked ? 'text-[#B45309]' : 'text-[#16A34A]'
                          }`}
                        >
                          {isLocked ? t('0/1 Locked', '0/1 ተቆልፏል') : t('1/1 Ready', '1/1 ዝግጁ')}
                        </span>

                        <button
                          type="button"
                          onClick={() => onSelectVehicleId(v.id)}
                          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#111111] text-white'
                              : 'bg-white text-[#111111] hover:bg-[#EBEBEE]'
                          }`}
                        >
                          {isSelected ? t('Active', 'የተመረጠ') : t('Use', 'ተጠቀም')}
                        </button>

                        {vehicles.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => onRemoveVehicle(v.id)}
                            aria-label={t(`Remove ${v.plateNumber}`, `${v.plateNumber} አስወግድ`)}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#7A7E87] hover:text-[#DC2626] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Add Vehicle Form */}
          <section className="bg-[#F4F4F5] rounded-[28px] p-6 space-y-4">
            <h3 className="text-base font-bold text-[#111111]">
              {t('Add Vehicle', 'ተሽከርካሪ ጨምር')}
            </h3>
            <form onSubmit={handleAddVehicleSubmit} className="grid sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="new-plate" className="text-xs font-semibold text-[#5C5F66]">
                  {t('License plate', 'የሰሌዳ ቁጥር')}
                </label>
                <input
                  id="new-plate"
                  type="text"
                  maxLength={FIELD_LIMITS.PLATE_MAX}
                  placeholder="SM 2-55104"
                  value={plate}
                  onChange={(e) => setPlate(e.target.value.toUpperCase())}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-white text-sm font-mono text-[#111111] placeholder:text-[#7A7E87] focus:ring-2 focus:ring-[#FFD400] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="new-vehicle-type" className="text-xs font-semibold text-[#5C5F66]">
                  {t('Vehicle type', 'የተሽከርካሪ አይነት')}
                </label>
                <select
                  id="new-vehicle-type"
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-white text-sm text-[#111111] focus:ring-2 focus:ring-[#FFD400] outline-none"
                >
                  {ALL_VEHICLE_TYPES.map((vt) => (
                    <option key={vt} value={vt}>
                      {getVehicleTypeLabel(vt, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="new-vehicle-label" className="text-xs font-semibold text-[#5C5F66]">
                  {t('Label / model', 'ስም / ሞዴል')}
                </label>
                <input
                  id="new-vehicle-label"
                  type="text"
                  maxLength={FIELD_LIMITS.VEHICLE_LABEL_MAX}
                  placeholder={t('e.g. Hyundai Accent White', 'ለምሳሌ Hyundai Accent ነጭ')}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-white text-sm text-[#111111] placeholder:text-[#7A7E87] focus:ring-2 focus:ring-[#FFD400] outline-none"
                />
              </div>

              {vehicleError ? (
                <p className="sm:col-span-2 text-xs font-medium text-[#DC2626]" role="alert">
                  {vehicleError}
                </p>
              ) : null}

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={addingVehicle}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-2xl bg-[#FFD400] text-[#111111] text-sm font-bold hover:bg-[#F5C700] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {addingVehicle ? t('Adding...', 'በመጨመር ላይ...') : t('Add vehicle', 'ተሽከርካሪ ጨምር')}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
