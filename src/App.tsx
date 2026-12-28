import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BellRing,
  Car,
  ChevronRight,
  Fuel,
  Map as MapIcon,
  MapPin,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import {
  ALL_VEHICLE_TYPES,
  formatAllowedVehiclesText,
  LanguageToggle,
  useLanguage,
} from './lib/i18n';
import {
  isCoordinatorEmail,
  loadFirebaseClient,
  handleFirestoreError,
  logFirestoreWarning,
  OperationType,
  refreshCurrentUser,
  resendVerificationEmail,
  signOutDriver,
  timestampToIso,
  type FirebaseClientBundle,
} from './lib/firebase';
import { getEatDateKey } from './lib/eatTime';
import {
  createSampleDailyQuotas,
  createSamplePastTickets,
  createSampleRefillLogs,
  DEFAULT_LOCAL_DRIVER_UID,
  generateTokenPrefix,
  HAWASSA_STATIONS,
  SAMPLE_DRIVER_PHONES,
  SAMPLE_DRIVER_PROFILE,
  SAMPLE_VEHICLES,
  sanitizePlateKey,
} from './data/hawassaStations';
import type {
  BenzineStatus,
  CoordinatorTab,
  DailyQuotaRecord,
  DriverProfile,
  DriverTab,
  DriverVehicle,
  FuelStation,
  QueueTicket,
  RefillLogEntry,
  StationCorridor,
  StationFilter,
  StationSort,
  VehicleType,
} from './types';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { CoordinatorTopBar } from './components/CoordinatorTopBar';
import { CoordinatorView } from './components/CoordinatorView';
import { QuotaBanner } from './components/QuotaBanner';
import { HawassaMap } from './components/HawassaMap';
import { StationDetailSheet } from './components/StationDetailSheet';
import { TokenPassView } from './components/TokenPassView';
import { HistoryView } from './components/HistoryView';
import { ProfileView } from './components/ProfileView';
import { AuthModal } from './components/AuthModal';
import { PWAInstallPrompt } from './components/PWAInstallBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SplashScreen } from './components/SplashScreen';

const LOCAL_STORAGE_KEY = 'fawlesho_shared_state_v2';
const SYNC_CHANNEL_NAME = 'fawlesho_sync_v1';

interface LocalSnapshot {
  stations: FuelStation[];
  profile: DriverProfile;
  vehicles: DriverVehicle[];
  selectedVehicleId: string;
  tickets: QueueTicket[];
  quotas: DailyQuotaRecord[];
  refillLogs: RefillLogEntry[];
  updatedAt?: number;
}

function loadLocalSnapshot(): LocalSnapshot {
  try {
    const raw =
      typeof window !== 'undefined' ? window.localStorage.getItem(LOCAL_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as LocalSnapshot;
      if (parsed && Array.isArray(parsed.stations) && parsed.stations.length === 15) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read failure and fall back to fresh sample data
  }
  return {
    stations: HAWASSA_STATIONS,
    profile: SAMPLE_DRIVER_PROFILE,
    vehicles: SAMPLE_VEHICLES,
    selectedVehicleId: SAMPLE_VEHICLES[0].id,
    tickets: createSamplePastTickets(),
    quotas: createSampleDailyQuotas(),
    refillLogs: createSampleRefillLogs(),
    updatedAt: Date.now(),
  };
}

function saveLocalSnapshot(snapshot: LocalSnapshot) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore quota errors on restricted environments
  }
}

const TOKEN_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function buildUniqueTokenCode(stationId: string): string {
  const prefix = generateTokenPrefix(stationId);
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 4; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  return `${prefix}-${suffix}`;
}

export default function App() {
  const { lang, t } = useLanguage();
  const initialLocal = useMemo(() => loadLocalSnapshot(), []);

  const fbRef = useRef<FirebaseClientBundle | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const skipBroadcastRef = useRef(false);
  const notified10MinRef = useRef<Set<string>>(new Set());
  const seedAttemptedRef = useRef(false);
  const joiningRef = useRef(false);
  const stationListRef = useRef<HTMLElement | null>(null);

  const [fbReady, setFbReady] = useState(false);
  const [pageVisible, setPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  );
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authVersion, setAuthVersion] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [notifPermission, setNotifPermission] = useState<
    'default' | 'granted' | 'denied' | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [dismissed10MinTicketId, setDismissed10MinTicketId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DriverTab>('stations');
  const [coordinatorTab, setCoordinatorTab] = useState<CoordinatorTab>('queue');

  const [stations, setStations] = useState<FuelStation[]>(initialLocal.stations);
  const [profile, setProfile] = useState<DriverProfile>(initialLocal.profile);
  const [vehicles, setVehicles] = useState<DriverVehicle[]>(initialLocal.vehicles);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    initialLocal.selectedVehicleId,
  );
  const [tickets, setTickets] = useState<QueueTicket[]>(initialLocal.tickets);
  const [quotas, setQuotas] = useState<DailyQuotaRecord[]>(initialLocal.quotas);
  const [refillLogs, setRefillLogs] = useState<RefillLogEntry[]>(initialLocal.refillLogs);

  const [searchQuery, setSearchQuery] = useState('');
  const [stationFilter, setStationFilter] = useState<StationFilter>('all');
  const [stationSort, setStationSort] = useState<StationSort>('wait');
  const [selectedCorridor, setSelectedCorridor] = useState<StationCorridor | 'all'>('all');
  const [activeStationId, setActiveStationId] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);

  const [now, setNow] = useState<Date>(() => new Date());

  const isGoogleUser = Boolean(
    user?.providerData?.some((p) => p.providerId === 'google.com'),
  );
  const isCoordinatorAccount = isCoordinatorEmail(user?.email);
  const isAdminUser = Boolean(user && user.emailVerified && isCoordinatorAccount);

  // Track tab visibility to pause background Firestore streams and preserve read quotas at scale
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Refresh every 15s for wait-time / 10-minute alert checks & relative timestamps
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Multi-tab real-time local sync via BroadcastChannel + storage event
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applySnapshot = (next: LocalSnapshot) => {
      if (!next || !Array.isArray(next.stations) || next.stations.length !== 15) return;
      skipBroadcastRef.current = true;
      setStations(next.stations);
      setProfile(next.profile);
      setVehicles(next.vehicles);
      setSelectedVehicleId(next.selectedVehicleId);
      setTickets(next.tickets);
      setQuotas(next.quotas);
      setRefillLogs(next.refillLogs);
    };

    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = (event) => {
        if (!user && event.data && typeof event.data === 'object') {
          applySnapshot(event.data as LocalSnapshot);
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (!user && e.key === LOCAL_STORAGE_KEY && e.newValue) {
        try {
          applySnapshot(JSON.parse(e.newValue) as LocalSnapshot);
        } catch {
          // Ignore malformed storage event
        }
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener('storage', onStorage);
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, [user]);

  // Persist & broadcast local shared state immediately whenever it changes (when not signed into cloud)
  useEffect(() => {
    if (user) return;
    const snapshot: LocalSnapshot = {
      stations,
      profile,
      vehicles,
      selectedVehicleId,
      tickets,
      quotas,
      refillLogs,
      updatedAt: Date.now(),
    };
    saveLocalSnapshot(snapshot);
    if (skipBroadcastRef.current) {
      skipBroadcastRef.current = false;
      return;
    }
    try {
      channelRef.current?.postMessage(snapshot);
    } catch {
      // Ignore closed channel
    }
  }, [user, stations, profile, vehicles, selectedVehicleId, tickets, quotas, refillLogs]);

  // Load Firebase lazily in the background and resolve auth state before entering either portal
  useEffect(() => {
    let cancelled = false;
    let unsubAuth: (() => void) | undefined;
    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled) setAuthChecked(true);
    }, 4000);

    loadFirebaseClient()
      .then((bundle) => {
        if (cancelled) return;
        if (!bundle) {
          setAuthChecked(true);
          return;
        }
        fbRef.current = bundle;
        setFbReady(true);
        try {
          unsubAuth = bundle.fbAuth.onAuthStateChanged(
            bundle.auth,
            (nextUser) => {
              if (!cancelled) {
                setUser(nextUser);
                setAuthChecked(true);
              }
            },
            (err) => {
              console.warn('Auth listener warning, continuing locally:', err.message);
              if (!cancelled) setAuthChecked(true);
            },
          );
        } catch (err) {
          console.warn('Auth listener skipped:', err);
          if (!cancelled) setAuthChecked(true);
        }
      })
      .catch(() => {
        if (!cancelled) setAuthChecked(true);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      if (unsubAuth) unsubAuth();
    };
  }, []);

  // Real-time stations listener (paused when tab hidden or before sign-in to prevent IndexedDB lock contention and save reads at 1M+ scale)
  useEffect(() => {
    const bundle = fbRef.current;
    if (!fbReady || !bundle || !pageVisible || !user) return;
    const { db, fs } = bundle;

    try {
      const q = fs.query(fs.collection(db, 'stations'), fs.limit(25));
      const unsubscribe = fs.onSnapshot(
        q,
        (snapshot) => {
          if (snapshot.empty) {
            if (isAdminUser && !seedAttemptedRef.current) {
              seedAttemptedRef.current = true;
              const batch = fs.writeBatch(db);
              HAWASSA_STATIONS.forEach((st) => {
                const ref = fs.doc(db, 'stations', st.id);
                batch.set(ref, {
                  id: st.id,
                  name: st.name,
                  ...(st.amharicName ? { amharicName: st.amharicName } : {}),
                  brand: st.brand,
                  area: st.area,
                  ...(st.addressNote ? { addressNote: st.addressNote } : {}),
                  ...(st.plusCode ? { plusCode: st.plusCode } : {}),
                  hours: st.hours,
                  is24h: st.is24h,
                  isOpen: st.isOpen,
                  benzineStatus: st.benzineStatus,
                  waitingCount: st.waitingCount,
                  nowServingToken: st.nowServingToken,
                  avgServiceMinutes: st.avgServiceMinutes,
                  corridor: st.corridor,
                  mapX: st.mapX,
                  mapY: st.mapY,
                  updatedAt: fs.serverTimestamp(),
                });
              });
              batch.commit().catch((err) => {
                seedAttemptedRef.current = false;
                console.warn('Station seed skipped:', err);
              });
            }
            return;
          }

          const liveStations: FuelStation[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              name: String(data.name || ''),
              amharicName: data.amharicName ? String(data.amharicName) : undefined,
              brand: String(data.brand || ''),
              area: String(data.area || ''),
              addressNote: data.addressNote ? String(data.addressNote) : undefined,
              plusCode: data.plusCode ? String(data.plusCode) : undefined,
              hours: String(data.hours || ''),
              is24h: Boolean(data.is24h),
              isOpen: Boolean(data.isOpen),
              benzineStatus: (data.benzineStatus || 'available') as FuelStation['benzineStatus'],
              waitingCount: Number(data.waitingCount ?? 0),
              nowServingToken: String(data.nowServingToken || '—'),
              avgServiceMinutes: Number(data.avgServiceMinutes ?? 4),
              corridor: (data.corridor || 'central') as StationCorridor,
              mapX: Number(data.mapX ?? 50),
              mapY: Number(data.mapY ?? 50),
              allowedVehicleTypes: Array.isArray(data.allowedVehicleTypes)
                ? (data.allowedVehicleTypes.filter((v: unknown) =>
                    typeof v === 'string' && ALL_VEHICLE_TYPES.includes(v as VehicleType),
                  ) as VehicleType[])
                : undefined,
              vehicleAnnouncement: data.vehicleAnnouncement
                ? String(data.vehicleAnnouncement)
                : undefined,
              updatedAt: timestampToIso(data.updatedAt),
            };
          });
          setStations(liveStations);
        },
        (error) => {
          console.warn('Stations listener using local fallback:', error.message);
        },
      );
      return unsubscribe;
    } catch (err) {
      console.warn('Could not subscribe to stations; using local fallback:', err);
    }
  }, [fbReady, isAdminUser, pageVisible, user]);

  // Authenticated user's Firestore listeners (strictly bounded for 1M+ driver scale; paused when hidden)
  useEffect(() => {
    const bundle = fbRef.current;
    const uid = user?.uid;
    if (!fbReady || !bundle || !uid || !pageVisible) return;
    const { db, fs } = bundle;
    const activeDateKey = getEatDateKey();

    const unsubs: (() => void)[] = [];
    try {
      unsubs.push(
        fs.onSnapshot(
          fs.doc(db, 'users', uid),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              setProfile({
                uid: String(data.uid),
                fullName: String(data.fullName || user.displayName || 'Driver'),
                phone: String(data.phone || '+251 90 000 0000'),
                email: data.email ? String(data.email) : user.email || undefined,
                preferredStationId: data.preferredStationId
                  ? String(data.preferredStationId)
                  : undefined,
                createdAt: timestampToIso(data.createdAt),
                updatedAt: timestampToIso(data.updatedAt),
              });
            } else {
              setProfile({
                uid,
                fullName: user.displayName || 'Driver',
                phone: '+251 91 600 0000',
                email: user.email || undefined,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
            }
          },
          (err) => logFirestoreWarning(err, OperationType.GET, `users/${uid}`),
        ),
      );

      unsubs.push(
        fs.onSnapshot(
          fs.query(fs.collection(db, 'users', uid, 'vehicles'), fs.limit(20)),
          (snap) => {
            const list: DriverVehicle[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                ownerUid: String(data.ownerUid || uid),
                plateNumber: String(data.plateNumber || ''),
                label: String(data.label || ''),
                vehicleType: (data.vehicleType || 'sedan') as VehicleType,
                isDefault: Boolean(data.isDefault),
                createdAt: timestampToIso(data.createdAt),
              };
            });
            setVehicles(list);
            if (list.length > 0) {
              const def = list.find((v) => v.isDefault) || list[0];
              setSelectedVehicleId((prev) =>
                list.some((v) => v.id === prev) ? prev : def.id,
              );
            }
          },
          (err) => logFirestoreWarning(err, OperationType.LIST, `users/${uid}/vehicles`),
        ),
      );

      const ticketQuery = isAdminUser
        ? fs.query(
            fs.collection(db, 'queueTickets'),
            fs.where('dateKey', '==', activeDateKey),
            fs.limit(100),
          )
        : fs.query(
            fs.collection(db, 'queueTickets'),
            fs.where('driverUid', '==', uid),
            fs.limit(25),
          );

      unsubs.push(
        fs.onSnapshot(
          ticketQuery,
          (snap) => {
            const list: QueueTicket[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  tokenCode: String(data.tokenCode || ''),
                  driverUid: String(data.driverUid || uid),
                  driverName: String(data.driverName || ''),
                  plateNumber: String(data.plateNumber || ''),
                  stationId: String(data.stationId || ''),
                  stationName: String(data.stationName || ''),
                  stationPlusCode: data.stationPlusCode
                    ? String(data.stationPlusCode)
                    : undefined,
                  dateKey: String(data.dateKey || ''),
                  position: Number(data.position ?? 1),
                  estimatedWaitMinutes: Number(data.estimatedWaitMinutes ?? 0),
                  requestedLiters: Number(data.requestedLiters ?? 25),
                  status: (data.status || 'queued') as QueueTicket['status'],
                  createdAt: timestampToIso(data.createdAt),
                  updatedAt: timestampToIso(data.updatedAt),
                  checkedInAt: data.checkedInAt ? timestampToIso(data.checkedInAt) : undefined,
                  cancelledAt: data.cancelledAt ? timestampToIso(data.cancelledAt) : undefined,
                  completedAt: data.completedAt ? timestampToIso(data.completedAt) : undefined,
                };
              })
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setTickets(list);
          },
          (err) => logFirestoreWarning(err, OperationType.LIST, 'queueTickets'),
        ),
      );

      const quotaQuery = isAdminUser
        ? fs.query(
            fs.collection(db, 'dailyQuotas'),
            fs.where('dateKey', '==', activeDateKey),
            fs.limit(100),
          )
        : fs.query(
            fs.collection(db, 'dailyQuotas'),
            fs.where('driverUid', '==', uid),
            fs.limit(15),
          );

      unsubs.push(
        fs.onSnapshot(
          quotaQuery,
          (snap) => {
            const list: DailyQuotaRecord[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id || d.id),
                dateKey: String(data.dateKey || ''),
                driverUid: String(data.driverUid || uid),
                plateNumber: String(data.plateNumber || ''),
                usedCount: Number(data.usedCount ?? 0),
                locked: Boolean(data.locked),
                stationId: data.stationId ? String(data.stationId) : undefined,
                stationName: data.stationName ? String(data.stationName) : undefined,
                overrideNote: data.overrideNote ? String(data.overrideNote) : undefined,
                completedAt: data.completedAt ? timestampToIso(data.completedAt) : undefined,
                updatedAt: timestampToIso(data.updatedAt),
              };
            });
            setQuotas(list);
          },
          (err) => logFirestoreWarning(err, OperationType.LIST, 'dailyQuotas'),
        ),
      );

      const logQuery = isAdminUser
        ? fs.query(
            fs.collection(db, 'refillLogs'),
            fs.where('dateKey', '==', activeDateKey),
            fs.limit(100),
          )
        : fs.query(
            fs.collection(db, 'refillLogs'),
            fs.where('driverUid', '==', uid),
            fs.limit(30),
          );

      unsubs.push(
        fs.onSnapshot(
          logQuery,
          (snap) => {
            const list: RefillLogEntry[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  driverUid: String(data.driverUid || uid),
                  plateNumber: String(data.plateNumber || ''),
                  stationId: String(data.stationId || ''),
                  stationName: String(data.stationName || ''),
                  tokenCode: String(data.tokenCode || ''),
                  liters: Number(data.liters ?? 0),
                  dateKey: String(data.dateKey || ''),
                  completedAt: timestampToIso(data.completedAt),
                };
              })
              .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
            setRefillLogs(list);
          },
          (err) => logFirestoreWarning(err, OperationType.LIST, 'refillLogs'),
        ),
      );
    } catch (err) {
      console.warn('Firestore user listeners skipped:', err);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [fbReady, user, authVersion, isAdminUser, pageVisible]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const todayEat = getEatDateKey(now);

  const phoneLookup = useMemo(
    () => ({
      ...SAMPLE_DRIVER_PHONES,
      [profile.uid]: profile.phone,
      ...(user?.uid ? { [user.uid]: profile.phone } : {}),
    }),
    [profile.uid, profile.phone, user?.uid],
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || null,
    [vehicles, selectedVehicleId],
  );

  const activeQuotaForVehicle = useMemo(() => {
    if (!selectedVehicle) return null;
    const plateKey = sanitizePlateKey(selectedVehicle.plateNumber);
    return (
      quotas.find(
        (q) =>
          q.dateKey === todayEat &&
          (sanitizePlateKey(q.plateNumber) === plateKey ||
            (user && q.id === `${todayEat}_${user.uid}`)),
      ) || null
    );
  }, [quotas, selectedVehicle, todayEat, user]);

  const activeTicket = useMemo(
    () =>
      tickets.find(
        (t) =>
          t.dateKey === todayEat &&
          (t.driverUid === (user?.uid || DEFAULT_LOCAL_DRIVER_UID)) &&
          (t.status === 'queued' ||
            t.status === 'called' ||
            t.status === 'checked_in' ||
            t.status === 'refueling'),
      ) || null,
    [tickets, todayEat, user?.uid],
  );

  // Dynamic remaining wait minutes for active driver ticket (drives 10-minute alert)
  const activeRemainingMinutes = useMemo(() => {
    if (!activeTicket) return null;
    if (
      activeTicket.status === 'called' ||
      activeTicket.status === 'checked_in' ||
      activeTicket.status === 'refueling'
    ) {
      return 0;
    }
    const st = stations.find((s) => s.id === activeTicket.stationId);
    const avgMin = st?.avgServiceMinutes ?? 4;
    const aheadCount = tickets.filter(
      (tk) =>
        tk.stationId === activeTicket.stationId &&
        tk.dateKey === todayEat &&
        tk.id !== activeTicket.id &&
        (tk.status === 'queued' || tk.status === 'called' || tk.status === 'checked_in') &&
        tk.position < activeTicket.position,
    ).length;
    const elapsedMin = Math.max(
      0,
      Math.floor((now.getTime() - new Date(activeTicket.createdAt).getTime()) / 60000),
    );
    const estFromTicket = Math.max(0, activeTicket.estimatedWaitMinutes - elapsedMin);
    if (aheadCount > 0) {
      return Math.min(estFromTicket, aheadCount * avgMin);
    }
    return estFromTicket;
  }, [activeTicket, stations, tickets, todayEat, now]);

  const activeCarsAhead = useMemo(() => {
    if (!activeTicket) return null;
    if (
      activeTicket.status === 'called' ||
      activeTicket.status === 'checked_in' ||
      activeTicket.status === 'refueling' ||
      activeTicket.status === 'completed'
    ) {
      return 0;
    }
    const st = stations.find((s) => s.id === activeTicket.stationId);
    if (st && st.nowServingToken === activeTicket.tokenCode) {
      return 0;
    }
    const earlierTickets = tickets.filter(
      (tk) =>
        tk.stationId === activeTicket.stationId &&
        tk.dateKey === todayEat &&
        (tk.status === 'queued' || tk.status === 'called' || tk.status === 'checked_in') &&
        tk.position < activeTicket.position,
    ).length;
    if (earlierTickets > 0) {
      return earlierTickets;
    }
    const byPosition = Math.max(0, activeTicket.position - 1);
    if (st && st.waitingCount >= 0) {
      return Math.min(byPosition, st.waitingCount);
    }
    return byPosition;
  }, [activeTicket, stations, tickets, todayEat]);

  const handleEnableNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast(t('Notifications are not supported in this browser.', 'ይህ ብራውዘር ማሳወቂያ አይደግፍም።'));
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result === 'granted') {
        showToast(t('10-minute queue alert enabled.', 'የ10 ደቂቃ ማሳወቂያ ተከፍቷል።'));
      } else {
        showToast(t('Allow notifications in browser settings for alerts.', 'ማሳወቂያን በብራውዘር ቅንብሮች ይፍቀዱ።'));
      }
    } catch {
      showToast(t('Unable to enable notifications here.', 'ማሳወቂያ ማብራት አልተቻለም።'));
    }
  }, [showToast, t]);

  // Fire 10-minute notification once per ticket when remaining wait <= 10 min or called
  useEffect(() => {
    if (!activeTicket || activeRemainingMinutes === null) return;
    const shouldAlert =
      (activeTicket.status === 'queued' && activeRemainingMinutes <= 10) ||
      activeTicket.status === 'called';
    if (!shouldAlert) return;

    const alertKey = `${activeTicket.id}_${activeTicket.status === 'called' ? 'called' : '10m'}`;
    if (notified10MinRef.current.has(alertKey)) return;
    notified10MinRef.current.add(alertKey);

    const ahead = activeCarsAhead ?? Math.max(0, activeTicket.position - 1);
    const title =
      activeTicket.status === 'called'
        ? t('Your turn has been called!', 'ተራዎ ተጠርቷል!')
        : ahead === 0
          ? t('You are next in line!', 'ቀጣዩ እርስዎ ነዎት!')
          : t(
              `${ahead} ${ahead === 1 ? 'vehicle' : 'vehicles'} ahead · ~${activeRemainingMinutes} min left`,
              `ከእርስዎ ፊት ${ahead} ${ahead === 1 ? 'ተሽከርካሪ' : 'ተሽከርካሪዎች'} · ወደ ${activeRemainingMinutes} ደቂቃ ቀርቷል`,
            );
    const body = t(
      `Token #${activeTicket.tokenCode} at ${activeTicket.stationName}. Please head to the station.`,
      `ቶከን #${activeTicket.tokenCode} በ${activeTicket.stationName}። እባክዎ ወደ ማደያው ይቅረቡ።`,
    );

    showToast(`${title} · #${activeTicket.tokenCode}`);
    try {
      navigator.vibrate?.([200, 100, 200]);
    } catch {
      // Vibration unavailable
    }
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(title, { body, tag: alertKey });
      } catch {
        // Notification blocked in restricted iframe
      }
    }
  }, [activeTicket, activeRemainingMinutes, activeCarsAhead, showToast, t]);

  const activeStation = useMemo(
    () => stations.find((s) => s.id === activeStationId) || null,
    [stations, activeStationId],
  );

  const visibleStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stations
      .filter((st) => {
        if (selectedCorridor !== 'all' && st.corridor !== selectedCorridor) return false;
        if (stationFilter === 'available' && (!st.isOpen || st.benzineStatus !== 'available')) {
          return false;
        }
        if (stationFilter === '24h' && !st.is24h) return false;
        if (
          stationFilter === 'short_wait' &&
          (!st.isOpen || st.waitingCount > 8 || st.benzineStatus === 'out')
        ) {
          return false;
        }
        if (!q) return true;
        return (
          st.name.toLowerCase().includes(q) ||
          (st.amharicName || '').toLowerCase().includes(q) ||
          st.area.toLowerCase().includes(q) ||
          st.brand.toLowerCase().includes(q) ||
          (st.plusCode || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aReady = a.isOpen && a.benzineStatus !== 'out' ? 0 : 1;
        const bReady = b.isOpen && b.benzineStatus !== 'out' ? 0 : 1;
        if (stationSort === 'name') return a.name.localeCompare(b.name);
        if (aReady !== bReady) return aReady - bReady;
        if (stationSort === 'queue') return a.waitingCount - b.waitingCount;
        return a.waitingCount * a.avgServiceMinutes - b.waitingCount * b.avgServiceMinutes;
      });
  }, [stations, searchQuery, stationFilter, stationSort, selectedCorridor]);

  const openCount = stations.filter((s) => s.isOpen).length;
  const benzineReadyCount = stations.filter(
    (s) => s.isOpen && s.benzineStatus === 'available',
  ).length;
  const open24hCount = stations.filter((s) => s.is24h).length;
  const totalActiveQueue = stations.reduce((acc, s) => acc + s.waitingCount, 0);

  const shortestWaitStation = useMemo(() => {
    const ready = stations.filter((s) => s.isOpen && s.benzineStatus !== 'out');
    if (ready.length === 0) return null;
    return ready.reduce((best, curr) =>
      curr.waitingCount * curr.avgServiceMinutes < best.waitingCount * best.avgServiceMinutes
        ? curr
        : best,
    );
  }, [stations]);

  const driverRefillLogs = useMemo(
    () =>
      isAdminUser
        ? refillLogs.filter((l) => l.driverUid === user?.uid)
        : refillLogs,
    [isAdminUser, refillLogs, user?.uid],
  );

  const driverTickets = useMemo(
    () =>
      tickets.filter(
        (t) => t.driverUid === (user?.uid || DEFAULT_LOCAL_DRIVER_UID),
      ),
    [tickets, user?.uid],
  );

  const handleSignIn = () => {
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (nextUser: User, isNewAccount: boolean) => {
    setUser(nextUser);
    if (isNewAccount && !nextUser.emailVerified) {
      showToast(
        t(
          'Account created. Please check your inbox to verify your email.',
          'መለያ ተፈጥሯል። እባክዎ ኢሜይልዎን ለማረጋገጥ የገቢ መልዕክትዎን ይመልከቱ።',
        ),
      );
    } else {
      showToast(
        t(
          `Signed in as ${nextUser.displayName || nextUser.email || 'driver'}.`,
          `እንደ ${nextUser.displayName || nextUser.email || 'አሽከርካሪ'} ገብተዋል።`,
        ),
      );
    }
  };

  const handleResendVerification = async () => {
    setAuthBusy(true);
    try {
      await resendVerificationEmail();
      showToast(t('Verification email sent. Check your inbox.', 'የማረጋገጫ ኢሜይል ተልኳል።'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('Unable to send verification email.', 'ኢሜይል መላክ አልተቻለም።'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshAuth = async () => {
    setAuthBusy(true);
    try {
      const refreshed = await refreshCurrentUser();
      if (refreshed) {
        setUser(refreshed);
        setAuthVersion((v) => v + 1);
        if (refreshed.emailVerified) {
          showToast(t('Email verified! Cloud sync is active.', 'ኢሜይልዎ ተረጋግጧል! ክላውድ ማመሳሰል በርቷል።'));
        } else {
          showToast(t('Not verified yet. Open the link in your email inbox.', 'ገና አልተረጋገጠም። በኢሜይልዎ ውስጥ ያለውን ሊንክ ይክፈቱ።'));
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('Unable to refresh account.', 'መለያውን ማደስ አልተቻለም።'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutDriver();
    const restored = loadLocalSnapshot();
    setUser(null);
    setProfile(restored.profile);
    setVehicles(restored.vehicles);
    setSelectedVehicleId(restored.selectedVehicleId);
    setTickets(restored.tickets);
    setQuotas(restored.quotas);
    setRefillLogs(restored.refillLogs);
    setAuthModalOpen(false);
    showToast(t('Signed out.', 'ወጥተዋል።'));
  };

  // --- Driver Actions ---
  const handleJoinQueue = async (
    station: FuelStation,
    vehicle: DriverVehicle,
    liters: number,
  ) => {
    if (joiningRef.current) return;
    if (!user) {
      setAuthModalOpen(true);
      throw new Error(
        t(
          'Please sign in or sign up before joining a fuel station.',
          'ማደያ ከመቀላቀልዎ በፊት እባክዎ ይግቡ ወይም መለያ ይፍጠሩ።',
        ),
      );
    }
    const bundle = fbRef.current;
    if (!bundle) {
      throw new Error(
        t(
          'Unable to connect to the queue service right now. Please try again.',
          'አሁን ከተራ አገልግሎት ጋር መገናኘት አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
        ),
      );
    }
    if (!station.isOpen || station.benzineStatus === 'out') {
      throw new Error(
        t(
          'This station is not accepting queue reservations right now.',
          'ይህ ማደያ አሁን ተራ አይቀበልም።',
        ),
      );
    }
    if (activeTicket) {
      throw new Error(
        t(
          `You already hold active token #${activeTicket.tokenCode}.`,
          `ቀድሞውኑ ንቁ ቶከን #${activeTicket.tokenCode} አለዎት።`,
        ),
      );
    }
    const plateKey = sanitizePlateKey(vehicle.plateNumber);
    const lockedQuota = quotas.find(
      (q) =>
        q.dateKey === todayEat &&
        (sanitizePlateKey(q.plateNumber) === plateKey ||
          q.id === `${todayEat}_${user.uid}`) &&
        (q.locked || q.usedCount >= 1),
    );
    if (lockedQuota) {
      throw new Error(
        t(
          'Daily refill quota locked (0/1 Remaining Today) until midnight EAT.',
          'የቀኑ ኮታ ተቆልፏል (0/1 ቀሪ)።',
        ),
      );
    }

    joiningRef.current = true;
    const tokenCode = buildUniqueTokenCode(station.id);
    const ticketId = `tkt-${todayEat}-${user.uid.slice(0, 8)}-${Date.now().toString(36)}`;
    const position = Math.min(500, Math.max(1, station.waitingCount + 1));
    const estWait = Math.min(600, position * station.avgServiceMinutes);

    const { db, fs } = bundle;
    try {
      await fs.runTransaction(db, async (tx) => {
        const stationRef = fs.doc(db, 'stations', station.id);
        const quotaRef = fs.doc(db, 'dailyQuotas', `${todayEat}_${user.uid}`);
        const [stationSnap, quotaSnap] = await Promise.all([
          tx.get(stationRef),
          tx.get(quotaRef),
        ]);
        if (!stationSnap.exists()) {
          throw new Error(
            t('Station record is temporarily unavailable.', 'የማደያው መረጃ አሁን አይገኝም።'),
          );
        }
        const liveStation = stationSnap.data();
        if (!liveStation.isOpen || liveStation.benzineStatus === 'out') {
          throw new Error(
            t(
              'This station just closed or ran out of benzine.',
              'ይህ ማደያ አሁን ተዘግቷል ወይም ቤንዚን አልቋል።',
            ),
          );
        }
        if (quotaSnap.exists()) {
          const liveQuota = quotaSnap.data();
          if (liveQuota.locked || Number(liveQuota.usedCount ?? 0) >= 1) {
            throw new Error(
              t(
                'Daily refill quota already used today (0/1 remaining).',
                'የዛሬው የነዳጅ ኮታዎ ተጠናቋል (0/1 ቀሪ)።',
              ),
            );
          }
        }
        const liveWaitCount = Number(liveStation.waitingCount ?? station.waitingCount);
        const liveAvg = Number(liveStation.avgServiceMinutes ?? station.avgServiceMinutes);
        const livePos = Math.min(500, Math.max(1, liveWaitCount + 1));
        const liveEst = Math.min(600, livePos * liveAvg);

        const safeDriverName = (
          profile.fullName ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Driver'
        )
          .trim()
          .slice(0, 100);
        const safePlate = vehicle.plateNumber.toUpperCase().trim().slice(0, 18);

        tx.set(fs.doc(db, 'queueTickets', ticketId), {
          id: ticketId,
          tokenCode,
          driverUid: user.uid,
          driverName: safeDriverName,
          plateNumber: safePlate,
          stationId: station.id,
          stationName: station.name,
          ...(station.plusCode ? { stationPlusCode: station.plusCode } : {}),
          dateKey: todayEat,
          position: livePos,
          estimatedWaitMinutes: liveEst,
          requestedLiters: liters,
          status: 'queued',
          createdAt: fs.serverTimestamp(),
          updatedAt: fs.serverTimestamp(),
        });
      });
    } catch (err) {
      logFirestoreWarning(err, OperationType.CREATE, `queueTickets/${ticketId}`);
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (
        rawMsg.includes('permission') ||
        rawMsg.includes('PERMISSION_DENIED') ||
        rawMsg.includes('Missing or insufficient')
      ) {
        throw new Error(
          t(
            'Could not issue token right now. Please sign out, sign in again, and retry.',
            'ቶከን ማውጣት አልተቻለም። እባክዎ ወጥተው እንደገና ይግቡና ይሞክሩ።',
          ),
        );
      }
      throw err;
    } finally {
      joiningRef.current = false;
    }

    setActiveStationId(null);
    setActiveTab('token');
    showToast(
      t(
        `Queue token #${tokenCode} issued.`,
        `የተራ ቶከን #${tokenCode} ወጥቷል።`,
      ),
    );
  };

  const handleCheckIn = async (ticket: QueueTicket) => {
    if (!requireSignedIn()) return;
    const nowIso = new Date().toISOString();
    const bundle = fbRef.current;
    if (user && bundle) {
      const { db, fs } = bundle;
      try {
        await fs.updateDoc(fs.doc(db, 'queueTickets', ticket.id), {
          status: 'checked_in',
          checkedInAt: fs.serverTimestamp(),
          updatedAt: fs.serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `queueTickets/${ticket.id}`);
      }
    } else {
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? { ...t, status: 'checked_in', checkedInAt: nowIso, updatedAt: nowIso }
            : t,
        ),
      );
    }
    showToast(`Checked in for #${ticket.tokenCode}.`);
  };

  const handleCancelTicket = async (ticket: QueueTicket) => {
    if (!requireSignedIn()) return;
    const nowIso = new Date().toISOString();
    setTickets((prev) =>
      prev.map((tk) =>
        tk.id === ticket.id
          ? { ...tk, status: 'cancelled', cancelledAt: nowIso, updatedAt: nowIso }
          : tk,
      ),
    );
    const st = stations.find((s) => s.id === ticket.stationId);
    if (st) {
      const updatedSt: FuelStation = {
        ...st,
        waitingCount: Math.max(0, st.waitingCount - 1),
        updatedAt: nowIso,
      };
      setStations((prev) => prev.map((s) => (s.id === st.id ? updatedSt : s)));
      if (isAdminUser) {
        await persistStationCloud(updatedSt);
      }
    }

    const bundle = fbRef.current;
    if (user && bundle) {
      const { db, fs } = bundle;
      try {
        await fs.updateDoc(fs.doc(db, 'queueTickets', ticket.id), {
          status: 'cancelled',
          cancelledAt: fs.serverTimestamp(),
          updatedAt: fs.serverTimestamp(),
        });
      } catch (err) {
        logFirestoreWarning(err, OperationType.UPDATE, `queueTickets/${ticket.id}`);
      }
    }
    showToast(
      t(
        `Token #${ticket.tokenCode} cancelled.`,
        `ቶከን #${ticket.tokenCode} ተሰርዟል።`,
      ),
    );
  };

  const handleUpdateProfile = async (fullName: string, phone: string) => {
    const nowIso = new Date().toISOString();
    const bundle = fbRef.current;
    if (user && bundle) {
      const { db, fs } = bundle;
      try {
        const ref = fs.doc(db, 'users', user.uid);
        const existingSnap = await fs.getDoc(ref);
        if (existingSnap.exists()) {
          await fs.updateDoc(ref, {
            fullName,
            phone,
            ...(user.email ? { email: user.email } : {}),
            updatedAt: fs.serverTimestamp(),
          });
        } else {
          await fs.setDoc(ref, {
            uid: user.uid,
            fullName,
            phone,
            ...(user.email ? { email: user.email } : {}),
            createdAt: fs.serverTimestamp(),
            updatedAt: fs.serverTimestamp(),
          });
        }
      } catch (err) {
        logFirestoreWarning(err, OperationType.WRITE, `users/${user.uid}`);
        showToast(
          t(
            'Could not save profile to cloud right now. Please sign out and sign in again.',
            'መገለጫውን በክላውድ ማስቀመጥ አልተቻለም። እባክዎ እንደገና ይግቡ።',
          ),
        );
        return;
      }
    } else {
      setProfile((prev) => ({ ...prev, fullName, phone, updatedAt: nowIso }));
    }
    showToast(t('Driver details updated.', 'የሾፌር መረጃ ተሻሽሏል።'));
  };

  const handleAddVehicle = async (
    plateNumber: string,
    label: string,
    vehicleType: VehicleType,
  ) => {
    const vehId = `veh-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const isDefault = vehicles.length === 0;
    const newVeh: DriverVehicle = {
      id: vehId,
      ownerUid: user?.uid || DEFAULT_LOCAL_DRIVER_UID,
      plateNumber,
      label,
      vehicleType,
      isDefault,
      createdAt: nowIso,
    };

    const bundle = fbRef.current;
    if (user && bundle) {
      const { db, fs } = bundle;
      try {
        await fs.setDoc(fs.doc(db, 'users', user.uid, 'vehicles', vehId), {
          id: vehId,
          ownerUid: user.uid,
          plateNumber,
          label,
          vehicleType,
          isDefault,
          createdAt: fs.serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/vehicles/${vehId}`);
      }
    } else {
      setVehicles((prev) => [...prev, newVeh]);
    }
    setSelectedVehicleId(vehId);
    showToast(`Added vehicle ${plateNumber}.`);
  };

  const handleRemoveVehicle = async (vehicleId: string) => {
    if (vehicles.length <= 1) return;
    const bundle = fbRef.current;
    if (user && bundle) {
      const { db, fs } = bundle;
      try {
        await fs.deleteDoc(fs.doc(db, 'users', user.uid, 'vehicles', vehicleId));
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `users/${user.uid}/vehicles/${vehicleId}`,
        );
      }
    } else {
      setVehicles((prev) => {
        const next = prev.filter((v) => v.id !== vehicleId);
        if (selectedVehicleId === vehicleId && next.length > 0) {
          setSelectedVehicleId(next[0].id);
        }
        return next;
      });
    }
    showToast('Vehicle removed.');
  };

  // --- Coordinator Actions (immediately reflected in Driver View) ---
  const persistStationCloud = async (next: FuelStation) => {
    const bundle = fbRef.current;
    if (!isAdminUser || !bundle) return;
    const { db, fs } = bundle;
    try {
      await fs.setDoc(
        fs.doc(db, 'stations', next.id),
        {
          id: next.id,
          name: next.name,
          ...(next.amharicName ? { amharicName: next.amharicName } : {}),
          brand: next.brand,
          area: next.area,
          ...(next.addressNote ? { addressNote: next.addressNote } : {}),
          ...(next.plusCode ? { plusCode: next.plusCode } : {}),
          hours: next.hours,
          is24h: next.is24h,
          isOpen: next.isOpen,
          benzineStatus: next.benzineStatus,
          waitingCount: next.waitingCount,
          nowServingToken: next.nowServingToken,
          avgServiceMinutes: next.avgServiceMinutes,
          corridor: next.corridor,
          mapX: next.mapX,
          mapY: next.mapY,
          ...(next.allowedVehicleTypes !== undefined
            ? { allowedVehicleTypes: next.allowedVehicleTypes }
            : {}),
          ...(next.vehicleAnnouncement !== undefined
            ? { vehicleAnnouncement: next.vehicleAnnouncement }
            : {}),
          updatedAt: fs.serverTimestamp(),
        },
        { merge: true },
      );
    } catch (err) {
      logFirestoreWarning(err, OperationType.UPDATE, `stations/${next.id}`);
      showToast(
        t(
          'Could not sync station change to cloud. Check your coordinator account and connection.',
          'የማደያውን ለውጥ ወደ ክላውድ ማመሳሰል አልተቻለም። የአስተባባሪ መለያዎን እና ኢንተርኔትዎን ያረጋግጡ።',
        ),
      );
    }
  };

  const requireSignedIn = () => {
    if (!user) {
      setAuthModalOpen(true);
      showToast(
        t(
          'Please sign in or sign up first.',
          'እባክዎ በመጀመሪያ ይግቡ ወይም መለያ ይፍጠሩ።',
        ),
      );
      return false;
    }
    return true;
  };

  const handleToggleStationOpen = async (station: FuelStation) => {
    if (!requireSignedIn()) return;
    const nowIso = new Date().toISOString();
    const updated: FuelStation = {
      ...station,
      isOpen: !station.isOpen,
      updatedAt: nowIso,
    };
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    await persistStationCloud(updated);
    showToast(`${station.name.split(' ')[0]} marked ${updated.isOpen ? 'Open' : 'Closed'}.`);
  };

  const handleChangeBenzineStatus = async (
    station: FuelStation,
    status: BenzineStatus,
  ) => {
    if (!requireSignedIn()) return;
    const nowIso = new Date().toISOString();
    const updated: FuelStation = {
      ...station,
      benzineStatus: status,
      updatedAt: nowIso,
    };
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    await persistStationCloud(updated);
    showToast(`Benzine updated to ${status.toUpperCase()}.`);
  };

  const handleUpdateStationVehicles = async (
    station: FuelStation,
    allowedVehicleTypes: VehicleType[],
    announcement: string,
  ) => {
    if (!requireSignedIn()) return;
    const nowIso = new Date().toISOString();
    const updated: FuelStation = {
      ...station,
      allowedVehicleTypes,
      vehicleAnnouncement: announcement,
      updatedAt: nowIso,
    };
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    await persistStationCloud(updated);
    showToast(
      t(
        `Vehicle announcement sent to drivers (${formatAllowedVehiclesText(allowedVehicleTypes, lang)}).`,
        `የተሽከርካሪ ማስታወቂያ ለአሽከርካሪዎች ተልኳል (${formatAllowedVehiclesText(allowedVehicleTypes, lang)})።`,
      ),
    );
  };

  const handleUpdateTicketStatus = async (
    ticket: QueueTicket,
    status: 'called' | 'checked_in' | 'refueling' | 'no_show',
  ) => {
    if (!requireSignedIn()) return;
    const nowIso = new Date().toISOString();
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id
          ? {
              ...t,
              status,
              updatedAt: nowIso,
              ...(status === 'checked_in' ? { checkedInAt: nowIso } : {}),
            }
          : t,
      ),
    );

    const st = stations.find((s) => s.id === ticket.stationId);
    if (st && (status === 'called' || status === 'refueling')) {
      const updatedSt: FuelStation = {
        ...st,
        nowServingToken: ticket.tokenCode,
        updatedAt: nowIso,
      };
      setStations((prev) => prev.map((s) => (s.id === st.id ? updatedSt : s)));
      await persistStationCloud(updatedSt);
    } else if (st && status === 'no_show') {
      const updatedSt: FuelStation = {
        ...st,
        waitingCount: Math.max(0, st.waitingCount - 1),
        updatedAt: nowIso,
      };
      setStations((prev) => prev.map((s) => (s.id === st.id ? updatedSt : s)));
      await persistStationCloud(updatedSt);
    }

    const bundle = fbRef.current;
    if (isAdminUser && bundle) {
      const { db, fs } = bundle;
      try {
        await fs.updateDoc(fs.doc(db, 'queueTickets', ticket.id), {
          status,
          updatedAt: fs.serverTimestamp(),
          ...(status === 'checked_in' ? { checkedInAt: fs.serverTimestamp() } : {}),
        });
      } catch (err) {
        logFirestoreWarning(err, OperationType.UPDATE, `queueTickets/${ticket.id}`);
      }
    }

    showToast(`#${ticket.tokenCode} marked ${status.replace('_', ' ')}.`);
  };

  const handleCallNextDriver = async (station: FuelStation) => {
    if (!requireSignedIn()) return;
    const nextQueued = tickets
      .filter(
        (t) =>
          t.stationId === station.id &&
          t.dateKey === todayEat &&
          t.status === 'queued',
      )
      .sort((a, b) => a.position - b.position)[0];

    if (!nextQueued) {
      showToast('No waiting drivers in queue.');
      return;
    }
    await handleUpdateTicketStatus(nextQueued, 'called');
  };

  const handleCompleteRefill = async (ticket: QueueTicket) => {
    if (!requireSignedIn()) return;
    const nowIso = new Date().toISOString();
    const plateKey = sanitizePlateKey(ticket.plateNumber);
    const quotaId = isAdminUser
      ? `${ticket.dateKey}_${ticket.driverUid}`
      : `${ticket.dateKey}_${plateKey}`;
    const logId = `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const newLog: RefillLogEntry = {
      id: logId,
      driverUid: ticket.driverUid,
      plateNumber: ticket.plateNumber,
      stationId: ticket.stationId,
      stationName: ticket.stationName,
      tokenCode: ticket.tokenCode,
      liters: ticket.requestedLiters,
      dateKey: ticket.dateKey,
      completedAt: nowIso,
    };

    const lockedQuota: DailyQuotaRecord = {
      id: quotaId,
      dateKey: ticket.dateKey,
      driverUid: ticket.driverUid,
      plateNumber: ticket.plateNumber,
      usedCount: 1,
      locked: true,
      stationId: ticket.stationId,
      stationName: ticket.stationName,
      completedAt: nowIso,
      updatedAt: nowIso,
    };

    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id
          ? { ...t, status: 'completed', completedAt: nowIso, updatedAt: nowIso }
          : t,
      ),
    );
    setQuotas((prev) => {
      const idx = prev.findIndex(
        (q) =>
          q.dateKey === ticket.dateKey &&
          sanitizePlateKey(q.plateNumber) === plateKey,
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = lockedQuota;
        return next;
      }
      return [lockedQuota, ...prev];
    });
    setRefillLogs((prev) => [newLog, ...prev]);

    const st = stations.find((s) => s.id === ticket.stationId);
    const updatedSt: FuelStation | null = st
      ? {
          ...st,
          waitingCount: Math.max(0, st.waitingCount - 1),
          nowServingToken: ticket.tokenCode,
          updatedAt: nowIso,
        }
      : null;
    if (updatedSt) {
      setStations((prev) => prev.map((s) => (s.id === updatedSt.id ? updatedSt : s)));
    }

    const bundle = fbRef.current;
    if (isAdminUser && bundle) {
      const { db, fs } = bundle;
      try {
        const batch = fs.writeBatch(db);
        batch.update(fs.doc(db, 'queueTickets', ticket.id), {
          status: 'completed',
          completedAt: fs.serverTimestamp(),
          updatedAt: fs.serverTimestamp(),
        });
        batch.set(fs.doc(db, 'dailyQuotas', quotaId), {
          id: quotaId,
          dateKey: ticket.dateKey,
          driverUid: ticket.driverUid,
          plateNumber: ticket.plateNumber,
          usedCount: 1,
          locked: true,
          stationId: ticket.stationId,
          stationName: ticket.stationName,
          completedAt: fs.serverTimestamp(),
          updatedAt: fs.serverTimestamp(),
        });
        batch.set(fs.doc(db, 'refillLogs', logId), {
          id: logId,
          driverUid: ticket.driverUid,
          plateNumber: ticket.plateNumber,
          stationId: ticket.stationId,
          stationName: ticket.stationName,
          tokenCode: ticket.tokenCode,
          liters: ticket.requestedLiters,
          dateKey: ticket.dateKey,
          completedAt: fs.serverTimestamp(),
        });
        if (updatedSt) {
          batch.update(fs.doc(db, 'stations', updatedSt.id), {
            waitingCount: updatedSt.waitingCount,
            nowServingToken: updatedSt.nowServingToken,
            updatedAt: fs.serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        logFirestoreWarning(err, OperationType.WRITE, 'completeRefill');
      }
    }

    showToast(`Refill completed. ${ticket.plateNumber} locked 0/1 until midnight EAT.`);
  };

  const handleOverrideQuota = async (quota: DailyQuotaRecord, note: string) => {
    if (!requireSignedIn()) return;
    const nowIso = new Date().toISOString();
    const updatedQuota: DailyQuotaRecord = {
      ...quota,
      usedCount: 0,
      locked: false,
      overrideNote: note,
      updatedAt: nowIso,
    };

    setQuotas((prev) => prev.map((q) => (q.id === quota.id ? updatedQuota : q)));

    const bundle = fbRef.current;
    if (isAdminUser && bundle) {
      const { db, fs } = bundle;
      try {
        await fs.setDoc(
          fs.doc(db, 'dailyQuotas', quota.id),
          {
            id: quota.id,
            dateKey: quota.dateKey,
            driverUid: quota.driverUid,
            plateNumber: quota.plateNumber,
            usedCount: 0,
            locked: false,
            ...(quota.stationId ? { stationId: quota.stationId } : {}),
            ...(quota.stationName ? { stationName: quota.stationName } : {}),
            overrideNote: note,
            updatedAt: fs.serverTimestamp(),
          },
          { merge: true },
        );
      } catch (err) {
        logFirestoreWarning(err, OperationType.UPDATE, `dailyQuotas/${quota.id}`);
      }
    }

    showToast(`Override saved. ${quota.plateNumber} reset to 1/1 eligible.`);
  };

  // --- Wait for initial auth check with RIDE-inspired yellow splash screen ---
  if (!authChecked) {
    return <SplashScreen ready={false} />;
  }

  // --- First Screen: Mandatory Sign In / Sign Up (no role selector) ---
  if (!user) {
    return (
      <div className="min-h-dvh bg-[#FAFAFB] text-[#111111] flex flex-col">
        <SplashScreen ready />
        <header className="sticky top-0 z-30 h-[58px] md:h-[64px] bg-white/95 backdrop-blur-md border-b border-[#EFEFF2]">
          <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
              <img
                src="/app-logo.png"
                alt="Foliishsho logo"
                className="w-8 h-8 md:w-9 md:h-9 rounded-xl object-cover shrink-0 shadow-xs"
              />
              <span className="text-[20px] md:text-[22px] font-bold tracking-tight text-[#111111] leading-none">
                ፎሊሾ
              </span>
              <span className="hidden sm:inline text-xs font-bold bg-[#FFD400] text-[#111111] px-1.5 py-0.5 rounded-md leading-none">
                Foliishsho
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallPrompt variant="button" />
              <LanguageToggle />
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-md mx-auto px-4 py-6 md:py-10 flex flex-col justify-center gap-4">
          <AuthModal
            open
            embedded
            onClose={() => {}}
            onSuccess={handleAuthSuccess}
          />
          <PWAInstallPrompt variant="card" />
        </main>

        <OfflineIndicator />

        {toast ? (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-[#111111] text-white text-sm font-medium shadow-xl whitespace-nowrap"
          >
            {toast}
          </div>
        ) : null}
      </div>
    );
  }

  // --- Coordinator Portal (auto-routed strictly for authorized coordinator emails) ---
  if (isCoordinatorAccount) {
    return (
      <div className="min-h-dvh bg-white text-[#111111] flex flex-col">
        <SplashScreen ready />
        <CoordinatorTopBar
          activeTab={coordinatorTab}
          onSelectTab={setCoordinatorTab}
          userName={user.displayName || user.email}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-14 space-y-5">
          <PWAInstallPrompt variant="card" dismissible />

          {!isAdminUser ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[#FEF3C7] text-xs text-[#92400E]"
            >
              <p className="leading-relaxed font-medium">
                {t(
                  'Please verify your coordinator email address to activate live cloud sync across all devices.',
                  'ለውጦችን በሁሉም ስልኮች ላይ በቀጥታ ለማመሳሰል እባክዎ የአስተባባሪ ኢሜይልዎን ያረጋግጡ።',
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={authBusy}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#FFD400] text-[#111111] font-bold hover:bg-[#F5C700] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('Resend verification email', 'የማረጋገጫ ኢሜይል ላክ')}
                </button>
                <button
                  type="button"
                  onClick={handleRefreshAuth}
                  disabled={authBusy}
                  className="min-h-[38px] px-3.5 rounded-xl bg-white text-[#111111] font-bold hover:bg-[#F4F4F5] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t("I've verified — refresh", 'አረጋግጫለሁ — አድስ')}
                </button>
              </div>
            </div>
          ) : null}

          <CoordinatorView
            activeTab={coordinatorTab}
            onSelectTab={setCoordinatorTab}
            stations={stations}
            tickets={tickets}
            quotas={quotas}
            refillLogs={refillLogs}
            phoneLookup={phoneLookup}
            onToggleStationOpen={handleToggleStationOpen}
            onChangeBenzineStatus={handleChangeBenzineStatus}
            onUpdateStationVehicles={handleUpdateStationVehicles}
            onCallNextDriver={handleCallNextDriver}
            onUpdateTicketStatus={handleUpdateTicketStatus}
            onCancelTicket={handleCancelTicket}
            onCompleteRefill={handleCompleteRefill}
            onOverrideQuota={handleOverrideQuota}
          />
        </main>

        <footer className="border-t border-[#EFEFF2] bg-white">
          <div className="max-w-7xl mx-auto px-4 md:px-8 py-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#7A7E87]">
            <span>ፎሊሾ (Foliishsho) · Station Coordinator Dashboard</span>
            <span>All updates sync immediately with the Driver App View</span>
          </div>
        </footer>

        {toast ? (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-[#111111] text-white text-sm font-medium shadow-xl whitespace-nowrap"
          >
            {toast}
          </div>
        ) : null}

        <OfflineIndicator />

        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={handleAuthSuccess}
        />
      </div>
    );
  }

  // --- Driver Portal (Yango-Inspired Crisp White + Yellow Super-App Design) ---
  const fastestWait = shortestWaitStation
    ? shortestWaitStation.waitingCount * shortestWaitStation.avgServiceMinutes
    : null;

  return (
    <div className="min-h-dvh bg-white text-[#111111] flex flex-col">
      <SplashScreen ready />
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hasActiveTicket={Boolean(activeTicket)}
        isSignedIn={Boolean(user)}
        userName={user?.displayName || profile.fullName}
        onAuthAction={handleSignIn}
        authBusy={authBusy}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 pt-4 md:pt-6 pb-28 md:pb-16 space-y-5 md:space-y-6">
        {/* Global 10-minute alert banner in Driver view */}
        {activeTicket &&
        activeRemainingMinutes !== null &&
        ((activeTicket.status === 'queued' && activeRemainingMinutes <= 10) ||
          activeTicket.status === 'called') &&
        dismissed10MinTicketId !== activeTicket.id ? (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 p-4 rounded-2xl bg-[#FFD400] text-[#111111]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('token')}
              className="flex items-start gap-3 text-left flex-1 cursor-pointer"
            >
              <BellRing className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="text-sm font-bold">
                  {activeTicket.status === 'called'
                    ? t('Your turn has been called!', 'ተራዎ ተጠርቷል!')
                    : (activeCarsAhead ?? 0) === 0
                      ? t(
                          'You are next in line — head to the station now!',
                          'ቀጣዩ እርስዎ ነዎት — አሁኑኑ ወደ ማደያው ይቅረቡ!',
                        )
                      : t(
                          `${activeCarsAhead} ${activeCarsAhead === 1 ? 'vehicle' : 'vehicles'} ahead · ~${activeRemainingMinutes} min left (#${activeTicket.tokenCode})`,
                          `ከእርስዎ ፊት ${activeCarsAhead} ${activeCarsAhead === 1 ? 'ተሽከርካሪ' : 'ተሽከርካሪዎች'} · ወደ ${activeRemainingMinutes} ደቂቃ ቀርቷል (#${activeTicket.tokenCode})`,
                        )}
                </p>
                <p className="text-xs text-[#111111]/80">
                  {t(
                    `Tap to view your pass at ${activeTicket.stationName}.`,
                    `ቶከንዎን ለማየት እዚህ ይጫኑ — ${activeTicket.stationName}።`,
                  )}
                </p>
              </div>
            </button>
            <button
              type="button"
              aria-label={t('Dismiss notification', 'ማሳወቂያውን ዝጋ')}
              onClick={() => setDismissed10MinTicketId(activeTicket.id)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl hover:bg-black/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {activeTab === 'stations' ? (
          <div className="space-y-5 md:space-y-6">
            {/* Compact Yango-style Location Header */}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowMap((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#111111] cursor-pointer hover:opacity-75 transition-opacity"
              >
                <MapPin className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                <span>{t('Hawassa, Sidama', 'ሀዋሳ፣ ሲዳማ')}</span>
                <ChevronRight className="w-4 h-4 text-[#7A7E87]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setShowMap((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  showMap
                    ? 'bg-[#FFD400] text-[#111111]'
                    : 'bg-[#F4F4F5] text-[#111111] hover:bg-[#EBEBEE]'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                {showMap ? t('Hide Map', 'ካርታ ደብቅ') : t('Map', 'ካርታ')}
              </button>
            </div>

            {/* Yango Signature 2-Tile Visual Service Hub */}
            <div className="grid grid-cols-2 gap-3 md:gap-5">
              {/* Tile 1: Find Fuel Stations */}
              <button
                type="button"
                onClick={() => {
                  setStationFilter('available');
                  stationListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="group text-left flex flex-col gap-2 cursor-pointer"
              >
                <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] bg-[#F4F4F5] rounded-[26px] overflow-hidden flex items-center justify-center group-active:scale-[0.98] transition-transform">
                  <img
                    src="/src/assets/images/yango_fuel_tile_1798371987055.jpg"
                    alt={t('Fuel stations with benzine', 'ቤንዚን ያላቸው ማደያዎች')}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                </div>
                <div className="px-1">
                  <p className="text-[15px] md:text-base font-bold text-[#111111] leading-tight">
                    {t('Fuel Stations', 'ነዳጅ ማደያ')}
                    <span className="text-[#7A7E87] font-medium text-xs md:text-sm ml-1.5 tabular-nums">
                      · {benzineReadyCount} {t('open', 'ክፍት')}
                    </span>
                  </p>
                </div>
              </button>

              {/* Tile 2: Fastest Queue / My Active Turn */}
              <button
                type="button"
                onClick={() => {
                  if (activeTicket) {
                    setActiveTab('token');
                  } else if (shortestWaitStation) {
                    setActiveStationId(shortestWaitStation.id);
                  }
                }}
                className="group text-left flex flex-col gap-2 cursor-pointer"
              >
                <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] bg-[#F4F4F5] rounded-[26px] overflow-hidden flex items-center justify-center group-active:scale-[0.98] transition-transform">
                  <img
                    src="/src/assets/images/yango_car_tile_1798371987857.jpg"
                    alt={t('Fastest fuel queue turn', 'ፈጣን የነዳጅ ተራ')}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                  {activeTicket ? (
                    <span className="absolute top-2.5 right-2.5 bg-[#FFD400] text-[#111111] font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg">
                      #{activeTicket.tokenCode}
                    </span>
                  ) : null}
                </div>
                <div className="px-1">
                  <p className="text-[15px] md:text-base font-bold text-[#111111] leading-tight">
                    {activeTicket
                      ? t('My Turn', 'ተራዬ')
                      : t('Fastest Turn', 'ፈጣን ተራ')}
                    <span className="text-[#7A7E87] font-medium text-xs md:text-sm ml-1.5 tabular-nums">
                      {activeTicket
                        ? `· ${(activeCarsAhead ?? 0) === 0 ? t('Next', 'ቀጣይ') : t(`${activeCarsAhead} ahead`, `${activeCarsAhead} ከፊትዎ`)}`
                        : fastestWait !== null
                          ? `· ${t(`~${fastestWait} min`, `~${fastestWait} ደቂቃ`)}`
                          : ''}
                    </span>
                  </p>
                </div>
              </button>
            </div>

            {/* Yango Signature "Where to?" Search Bar */}
            <div className="relative flex items-center bg-[#F4F4F5] rounded-2xl h-[56px] pl-2 pr-2 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#FFD400] transition-all">
              <img
                src="/src/assets/images/yango_search_car_1798371988174.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-11 h-10 rounded-xl object-cover shrink-0 mix-blend-multiply"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Which station?', 'የትኛው ማደያ?')}
                className="flex-1 min-w-0 h-full px-3 bg-transparent text-[16px] font-semibold text-[#111111] placeholder:text-[#111111]/75 outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label={t('Clear search', 'ፍለጋ አጽዳ')}
                  onClick={() => setSearchQuery('')}
                  className="w-9 h-9 rounded-full bg-[#EBEBEE] text-[#111111] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={t('Find fastest station', 'ፈጣን ማደያ ፈልግ')}
                  onClick={() => {
                    if (shortestWaitStation) setActiveStationId(shortestWaitStation.id);
                  }}
                  className="w-9 h-9 rounded-full bg-[#111111] text-white flex items-center justify-center shrink-0 hover:bg-[#2A2A2E] cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Daily Quota & Active Vehicle Bar */}
            <QuotaBanner
              vehicle={selectedVehicle}
              quota={activeQuotaForVehicle}
              onManageVehicles={() => setActiveTab('profile')}
            />

            {/* Optional Map Drawer */}
            {showMap ? (
              <HawassaMap
                stations={stations}
                selectedCorridor={selectedCorridor}
                onSelectCorridor={setSelectedCorridor}
                onSelectStation={(st) => setActiveStationId(st.id)}
              />
            ) : null}

            {/* Clean Yango-Style Station List */}
            <section ref={stationListRef} className="space-y-3 pt-1 scroll-mt-20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#111111]">
                  {t('Nearby Stations', 'በአቅራቢያ ያሉ ማደያዎች')}
                </h2>
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: t('All', 'ሁሉም') },
                      { id: 'available', label: t('Has Fuel', 'ቤንዚን አለ') },
                      { id: 'short_wait', label: t('Short Line', 'አጭር ተራ') },
                    ] as { id: StationFilter; label: string }[]
                  ).map((f) => {
                    const active = stationFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStationFilter(f.id)}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#FFD400] text-[#111111]'
                            : 'bg-[#F4F4F5] text-[#5C5F66] hover:text-[#111111]'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {visibleStations.length === 0 ? (
                <div className="bg-[#F4F4F5] rounded-[26px] p-8 text-center space-y-3">
                  <p className="text-sm text-[#111111] font-semibold">
                    {t('No stations found', 'ምንም ማደያ አልተገኘም')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStationFilter('all');
                      setSelectedCorridor('all');
                    }}
                    className="min-h-[44px] px-6 rounded-2xl bg-[#FFD400] text-[#111111] text-sm font-bold cursor-pointer"
                  >
                    {t('Show all stations', 'ሁሉንም አሳይ')}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-8 divide-y divide-[#ECECEE] lg:divide-y-0">
                  {visibleStations.map((st) => {
                    const estWait = st.waitingCount * st.avgServiceMinutes;
                    const isOutOrClosed = !st.isOpen || st.benzineStatus === 'out';
                    const isLow = st.isOpen && st.benzineStatus === 'low';
                    const stockText = !st.isOpen
                      ? t('Closed', 'ዝግ ነው')
                      : st.benzineStatus === 'available'
                        ? t('Has fuel', 'ቤንዚን አለ')
                        : st.benzineStatus === 'low'
                          ? t('Low fuel', 'እያለቀ ነው')
                          : t('No fuel', 'አልቋል');
                    const iconBoxClass = isOutOrClosed
                      ? 'bg-[#F4F4F5] text-[#9CA3AF]'
                      : isLow
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : 'bg-[#FFF8CC] text-[#111111]';
                    const stockTextClass = isOutOrClosed
                      ? 'text-[#7A7E87]'
                      : isLow
                        ? 'text-[#B45309]'
                        : 'text-[#16A34A]';
                    const isRestricted =
                      Array.isArray(st.allowedVehicleTypes) &&
                      st.allowedVehicleTypes.length > 0 &&
                      st.allowedVehicleTypes.length < ALL_VEHICLE_TYPES.length;

                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setActiveStationId(st.id)}
                        className="w-full text-left py-3.5 px-1.5 hover:bg-[#FAFAFB] active:scale-[0.995] lg:border-b lg:border-[#ECECEE] flex items-center gap-3.5 transition-all cursor-pointer"
                      >
                        {/* Left Rounded Yango-Style Icon Box */}
                        <span
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${iconBoxClass}`}
                        >
                          <Fuel className="w-5 h-5" strokeWidth={2.2} aria-hidden="true" />
                        </span>

                        {/* Middle Name & Area */}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-[15px] font-bold text-[#111111] truncate leading-snug">
                            {lang === 'am' && st.amharicName ? st.amharicName : st.name}
                          </p>
                          <div className="flex items-center gap-1.5 text-xs text-[#7A7E87] truncate">
                            <span className={`font-semibold shrink-0 ${stockTextClass}`}>
                              {stockText}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{st.area}</span>
                          </div>
                          {isRestricted || st.vehicleAnnouncement ? (
                            <p className="flex items-center gap-1 text-xs font-medium text-[#92400E] truncate pt-0.5">
                              <Car className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">
                                {formatAllowedVehiclesText(st.allowedVehicleTypes, lang)}
                                {st.vehicleAnnouncement ? ` · ${st.vehicleAnnouncement}` : ''}
                              </span>
                            </p>
                          ) : null}
                        </div>

                        {/* Right Quiet Wait Time (like Yango "12 min") */}
                        <div className="shrink-0 text-right pl-2">
                          {isOutOrClosed ? (
                            <span className="text-xs font-semibold text-[#9CA3AF]">—</span>
                          ) : (
                            <>
                              <p className="text-[14px] font-bold text-[#111111] tabular-nums leading-tight">
                                {st.waitingCount === 0
                                  ? t('No wait', 'ተራ የለም')
                                  : `~${estWait} ${t('min', 'ደቂቃ')}`}
                              </p>
                              <p className="text-[11px] text-[#7A7E87] tabular-nums mt-0.5">
                                {st.waitingCount} {t('ahead', 'ከፊት')}
                              </p>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Yango-Signature Bold Yellow Feature Banner */}
            <section
              aria-label={t('Fair queue promise', 'ፍትሃዊ ተራ')}
              className="relative w-full rounded-[28px] overflow-hidden bg-[#FFD400] min-h-[140px] md:min-h-[176px] flex items-center"
            >
              <img
                src="/src/assets/images/yango_promo_banner_1798371987789.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-right"
              />
              <div className="relative z-10 max-w-[65%] md:max-w-[55%] p-5 md:p-8 space-y-1.5">
                <h3 className="text-xl md:text-3xl font-bold text-[#111111] leading-[1.08] tracking-tight">
                  {t('Fair queues for every driver', 'ለሁሉም እኩል እና ፍትሃዊ ተራ')}
                </h3>
                <p className="text-xs md:text-sm font-medium text-[#111111]/85 leading-snug">
                  {t(
                    '1 refill per vehicle per day across all 15 Hawassa stations.',
                    'በሁሉም 15 የሀዋሳ ማደያዎች ለአንድ ተሽከርካሪ በቀን 1 ጊዜ ብቻ።',
                  )}
                </p>
              </div>
            </section>

            <PWAInstallPrompt variant="card" dismissible />
          </div>
        ) : null}

        {activeTab === 'token' ? (
          <TokenPassView
            activeTicket={activeTicket}
            remainingMinutes={activeRemainingMinutes}
            carsAhead={activeCarsAhead}
            stations={stations}
            quota={activeQuotaForVehicle}
            notifPermission={notifPermission}
            onEnableNotifications={handleEnableNotifications}
            onCheckIn={handleCheckIn}
            onCancelTicket={handleCancelTicket}
            onBrowseStations={() => setActiveTab('stations')}
          />
        ) : null}

        {activeTab === 'history' ? (
          <HistoryView refillLogs={driverRefillLogs} tickets={driverTickets} />
        ) : null}

        {activeTab === 'profile' ? (
          <ProfileView
            profile={profile}
            vehicles={vehicles}
            selectedVehicleId={selectedVehicleId}
            quotas={quotas}
            isSignedIn={Boolean(user)}
            isGoogleUser={isGoogleUser}
            emailVerified={user?.emailVerified ?? false}
            authEmail={user?.email}
            authBusy={authBusy}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onResendVerification={handleResendVerification}
            onRefreshAuth={handleRefreshAuth}
            onSelectVehicleId={setSelectedVehicleId}
            onUpdateProfile={handleUpdateProfile}
            onAddVehicle={handleAddVehicle}
            onRemoveVehicle={handleRemoveVehicle}
          />
        ) : null}
      </main>

      <footer className="hidden md:block border-t border-[#EFEFF2] bg-white">
        <div className="max-w-6xl mx-auto px-8 py-5 flex items-center justify-between text-xs text-[#7A7E87]">
          <span>ፎሊሾ (Foliishsho) · Hawassa Fuel Queue</span>
          <span>1 refill per vehicle per day · Resets at midnight (EAT)</span>
        </div>
      </footer>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hasActiveTicket={Boolean(activeTicket)}
      />

      <StationDetailSheet
        station={activeStation}
        vehicles={vehicles}
        selectedVehicleId={selectedVehicleId}
        onSelectVehicleId={setSelectedVehicleId}
        quotaForVehicle={activeQuotaForVehicle}
        activeTicket={activeTicket}
        isSignedIn={Boolean(user)}
        onRequireSignIn={() => setAuthModalOpen(true)}
        onClose={() => setActiveStationId(null)}
        onJoinQueue={handleJoinQueue}
        onOpenMyToken={() => setActiveTab('token')}
        onOpenProfile={() => setActiveTab('profile')}
      />

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-[#111111] text-white text-sm font-medium shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      ) : null}

      <OfflineIndicator />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
