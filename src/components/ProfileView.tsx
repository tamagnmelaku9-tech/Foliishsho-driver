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
import {
  Check,
  Car,
  LogIn,
  LogOut,
  MailCheck,
  Plus,
  Trash2,
} from 'lucide-react';

interface ProfileViewProps {
  profile: DriverProfile;
  vehicles: DriverVehicle[];
  selectedVehicleId: string;
  quotas: DailyQuotaRecord[];
  isSignedIn: boolean;
  authEmail?: string | null;
  emailVerified?: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onResendVerification?: () => void;
  onSelectVehicleId: (id: string) => void;
  onUpdateProfile: (fullName: string, phone: string) => Promise<void>;
  onAddVehicle: (plateNumber: string, label: string, vehicleType: VehicleType) => Promise<void>;
  onRemoveVehicle: (vehicleId: string) => Promise<void>;
}

const VEHICLE_TYPES: { id: VehicleType; label: string }[] = [
  { id: 'sedan', label: 'Sedan' },
  { id: 'suv', label: 'SUV' },
  { id: 'bajaj', label: 'Bajaj' },
  { id: 'minibus', label: 'Minibus' },
  { id: 'pickup', label: 'Pickup' },
  { id: 'motorcycle', label: 'Motorcycle' },
];

export function ProfileView({
  profile,
  vehicles,
  selectedVehicleId,
  quotas,
  isSignedIn,
  authEmail,
  emailVerified = true,
  authBusy,
  onSignIn,
  onSignOut,
  onResendVerification,
  onSelectVehicleId,
  onUpdateProfile,
  onAddVehicle,
  onRemoveVehicle,
}: ProfileViewProps) {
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
      setProfileError('Enter your full name.');
      return;
    }
    if (!VALIDATION_PATTERNS.PHONE.test(trimmedPhone)) {
      setProfileError('Enter a valid Ethiopian phone number (e.g. +251 91 612 4820).');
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
      setVehicleError('Use uppercase letters, digits, or hyphens (e.g. SM 2-48192).');
      return;
    }
    if (trimmedLabel.length < 2) {
      setVehicleError('Add a short label such as Toyota Corolla.');
      return;
    }
    setAddingVehicle(true);
    try {
      await onAddVehicle(normalizedPlate, trimmedLabel, vehicleType);
      setPlate('');
      setLabel('');
    } catch (err) {
      setVehicleError(err instanceof Error ? err.message : 'Unable to save vehicle.');
    } finally {
      setAddingVehicle(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Driver Details & Account */}
      <div className="lg:col-span-5 space-y-6">
        <section className="bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-5">
          <div>
            <h1 className="text-xl font-semibold text-[#F1F7F4]">Driver Profile</h1>
            <p className="text-xs text-[#769186] mt-1">
              Used when reserving queue tokens at Hawassa stations.
            </p>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="driver-name" className="text-xs font-medium text-[#A6BEB4]">
                Full name
              </label>
              <input
                id="driver-name"
                type="text"
                maxLength={FIELD_LIMITS.NAME_MAX}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] focus:border-[#10B981] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="driver-phone" className="text-xs font-medium text-[#A6BEB4]">
                Phone number
              </label>
              <input
                id="driver-phone"
                type="tel"
                maxLength={FIELD_LIMITS.PHONE_MAX}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-mono text-[#F1F7F4] focus:border-[#10B981] outline-none"
              />
            </div>

            {profileError ? (
              <p className="text-xs text-[#F43F5E]" role="alert">
                {profileError}
              </p>
            ) : null}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] transition-colors cursor-pointer"
            >
              {profileSaved ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Saved
                </>
              ) : (
                'Save driver details'
              )}
            </button>
          </form>
        </section>

        <section className="bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F1F7F4]">Cloud Sync Account</h2>
          <p className="text-sm text-[#A6BEB4] leading-relaxed">
            {isSignedIn
              ? `Signed in as ${authEmail || 'driver'}. Your profile, vehicles, and queue tokens sync across devices.`
              : 'Currently saving locally on this device. Sign in or create an account with Google or Email to sync your queue tokens across devices in real time.'}
          </p>
          {isSignedIn && !emailVerified ? (
            <div className="rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/40 p-3.5 space-y-3">
              <p className="text-xs text-[#FCD34D] leading-relaxed">
                Verify your email address to enable cloud saves. Check your inbox (and spam folder)
                for the confirmation link, then sign back in or refresh.
              </p>
              {onResendVerification ? (
                <button
                  type="button"
                  onClick={onResendVerification}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#111E19] border border-[#F59E0B]/50 text-xs font-semibold text-[#FCD34D] hover:bg-[#F59E0B]/15 transition-colors cursor-pointer"
                >
                  <MailCheck className="w-4 h-4" aria-hidden="true" />
                  Resend verification email
                </button>
              ) : null}
            </div>
          ) : null}
          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-medium text-[#A6BEB4] hover:text-[#F1F7F4] hover:border-[#325447] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#111E19] border border-[#10B981]/60 text-sm font-semibold text-[#10B981] hover:bg-[#10B981]/10 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {authBusy ? 'Opening...' : 'Sign in / Sign up'}
            </button>
          )}
        </section>
      </div>

      {/* Vehicles & Per-Plate Daily Quota */}
      <div className="lg:col-span-7 space-y-6">
        <section className="bg-[#172922] border border-[#243E34] rounded-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-[#243E34]">
            <h2 className="text-base font-semibold text-[#F1F7F4]">Registered Vehicles</h2>
            <p className="text-xs text-[#769186] mt-1">
              Select the active plate used for your next station queue reservation. Each plate is
              limited to 1 benzine refill per EAT day.
            </p>
          </div>

          <ul className="divide-y divide-[#243E34]">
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
                  className={`px-6 py-4 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                    isSelected ? 'bg-[#111E19]/70' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectVehicleId(v.id)}
                    className="flex items-center gap-3.5 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                        isSelected
                          ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                          : 'bg-[#111E19] border-[#243E34] text-[#769186]'
                      }`}
                    >
                      <Car className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-semibold text-[#F1F7F4] tabular-nums">
                        {v.plateNumber}
                      </p>
                      <p className="text-xs text-[#769186] truncate">
                        {v.label} · {v.vehicleType}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-4 shrink-0">
                    <span
                      className={`text-xs font-medium ${
                        isLocked ? 'text-[#F59E0B]' : 'text-[#10B981]'
                      }`}
                    >
                      {isLocked ? '0/1 Locked' : '1/1 Eligible'}
                    </span>

                    <button
                      type="button"
                      onClick={() => onSelectVehicleId(v.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#10B981] text-[#041A12]'
                          : 'bg-[#111E19] border border-[#243E34] text-[#A6BEB4] hover:text-[#F1F7F4]'
                      }`}
                    >
                      {isSelected ? 'Active' : 'Use plate'}
                    </button>

                    {vehicles.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => onRemoveVehicle(v.id)}
                        aria-label={`Remove ${v.plateNumber}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#769186] hover:text-[#F43F5E] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Add Vehicle Form */}
        <section className="bg-[#172922] border border-[#243E34] rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#F1F7F4]">Add Vehicle</h3>
          <form onSubmit={handleAddVehicleSubmit} className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="new-plate" className="text-xs font-medium text-[#A6BEB4]">
                License plate
              </label>
              <input
                id="new-plate"
                type="text"
                maxLength={FIELD_LIMITS.PLATE_MAX}
                placeholder="SM 2-55104"
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm font-mono text-[#F1F7F4] placeholder:text-[#769186] focus:border-[#10B981] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-vehicle-type" className="text-xs font-medium text-[#A6BEB4]">
                Vehicle type
              </label>
              <select
                id="new-vehicle-type"
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] focus:border-[#10B981] outline-none"
              >
                {VEHICLE_TYPES.map((vt) => (
                  <option key={vt.id} value={vt.id}>
                    {vt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="new-vehicle-label" className="text-xs font-medium text-[#A6BEB4]">
                Label / model
              </label>
              <input
                id="new-vehicle-label"
                type="text"
                maxLength={FIELD_LIMITS.VEHICLE_LABEL_MAX}
                placeholder="e.g. Hyundai Accent White"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] placeholder:text-[#769186] focus:border-[#10B981] outline-none"
              />
            </div>

            {vehicleError ? (
              <p className="sm:col-span-2 text-xs text-[#F43F5E]" role="alert">
                {vehicleError}
              </p>
            ) : null}

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={addingVehicle}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                {addingVehicle ? 'Adding...' : 'Add vehicle'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
