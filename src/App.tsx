import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BellRing,
  Car,
  ChevronRight,
  Clock,
  MapPin,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import {
  ALL_VEHICLE_TYPES,
  formatAllowedVehiclesText,
  useLanguage,
} from './lib/i18n';
import {
  ADMIN_EMAIL,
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
import {
  formatRelativeMinutes,
  getEatDateKey,
} from './lib/eatTime';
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
  AppRole,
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
import { RoleEntryScreen } from './components/RoleEntryScreen';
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

export default function App() {
  const { lang, t } = useLanguage();
  const initialLocal = useMemo(() => loadLocalSnapshot(), []);

  const fbRef = useRef<FirebaseClientBundle | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const skipBroadcastRef = useRef(false);
  const notified10MinRef = useRef<Set<string>>(new Set());
  const seedAttemptedRef = useRef(false);

  const [fbReady, setFbReady] = useState(false);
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

  const [role, setRole] = useState<AppRole>('entry');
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

  const [now, setNow] = useState<Date>(() => new Date());

  const isGoogleUser = Boolean(
    user?.providerData?.some((p) => p.providerId === 'google.com'),
  );
  const isAdminUser = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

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

  // Load Firebase lazily in the background so UI renders immediately on first paint
  useEffect(() => {
    let cancelled = false;
    let unsubAuth: (() => void) | undefined;

    loadFirebaseClient().then((bundle) => {
      if (cancelled || !bundle) return;
      fbRef.current = bundle;
      setFbReady(true);
      try {
        unsubAuth = bundle.fbAuth.onAuthStateChanged(
          bundle.auth,
          (nextUser) => {
            if (!cancelled) setUser(nextUser);
          },
          (err) => {
            console.warn('Auth listener warning, continuing locally:', err.message);
          },
        );
      } catch (err) {
        console.warn('Auth listener skipped:', err);
      }
    });

    return () => {
      cancelled = true;
      if (unsubAuth) unsubAuth();
    };
  }, []);

  // Real-time stations listener (only after lazy Firebase client resolves)
  useEffect(() => {
    const bundle = fbRef.current;
    if (!fbReady || !bundle) return;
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
  }, [fbReady, isAdminUser]);

  // Authenticated user's Firestore listeners (drivers see own; admin sees all queues/quotas/logs)
  useEffect(() => {
    const bundle = fbRef.current;
    const uid = user?.uid;
    if (!fbReady || !bundle || !uid) return;
    const { db, fs } = bundle;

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
        ? fs.query(fs.collection(db, 'queueTickets'), fs.limit(100))
        : fs.query(fs.collection(db, 'queueTickets'), fs.where('driverUid', '==', uid), fs.limit(50));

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
        ? fs.query(fs.collection(db, 'dailyQuotas'), fs.limit(100))
        : fs.query(fs.collection(db, 'dailyQuotas'), fs.where('driverUid', '==', uid), fs.limit(20));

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
        ? fs.query(fs.collection(db, 'refillLogs'), fs.limit(100))
        : fs.query(fs.collection(db, 'refillLogs'), fs.where('driverUid', '==', uid), fs.limit(50));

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
  }, [fbReady, user, authVersion, isAdminUser]);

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

    const title =
      activeTicket.status === 'called'
        ? t('Your turn is called!', 'ተራዎ ተጠርቷል!')
        : t(
            `About ${activeRemainingMinutes} min left`,
            `ወደ ${activeRemainingMinutes} ደቂቃ ቀርቷል`,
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
  }, [activeTicket, activeRemainingMinutes, showToast, t]);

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
      showToast('Account created. Verify your email from your inbox.');
    } else {
      showToast(`Signed in as ${nextUser.displayName || nextUser.email || 'user'}.`);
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
    showToast('Signed out. Local sync mode active.');
  };

  // --- Driver Actions ---
  const handleJoinQueue = async (
    station: FuelStation,
    vehicle: DriverVehicle,
    liters: number,
  ) => {
    if (!station.isOpen || station.benzineStatus === 'out') {
      throw new Error('This station is not accepting queue reservations right now.');
    }
    if (activeTicket) {
      throw new Error(`You already hold active token #${activeTicket.tokenCode}.`);
    }
    const plateKey = sanitizePlateKey(vehicle.plateNumber);
    const lockedQuota = quotas.find(
      (q) =>
        q.dateKey === todayEat &&
        (sanitizePlateKey(q.plateNumber) === plateKey ||
          (user && q.id === `${todayEat}_${user.uid}`)) &&
        (q.locked || q.usedCount >= 1),
    );
    if (lockedQuota) {
      throw new Error('Daily refill quota locked (0/1 Remaining Today) until midnight EAT.');
    }

    const prefix = generateTokenPrefix(station.id);
    const nextNum = station.waitingCount + 21;
    const tokenCode = `${prefix}-${String(nextNum).padStart(3, '0')}`;
    const ticketId = `tkt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nowIso = new Date().toISOString();
    const position = station.waitingCount + 1;
    const estWait = position * station.avgServiceMinutes;

    const newTicket: QueueTicket = {
      id: ticketId,
      tokenCode,
      driverUid: user?.uid || DEFAULT_LOCAL_DRIVER_UID,
      driverName: profile.fullName,
      plateNumber: vehicle.plateNumber,
      stationId: station.id,
      stationName: station.name,
      stationPlusCode: station.plusCode,
      dateKey: todayEat,
      position,
      estimatedWaitMinutes: estWait,
      requestedLiters: liters,
      status: 'queued',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const bundle = fbRef.current;
    if (user && bundle) {
      const { db, fs } = bundle;
      try {
        await fs.setDoc(fs.doc(db, 'queueTickets', ticketId), {
          id: ticketId,
          tokenCode,
          driverUid: user.uid,
          driverName: profile.fullName,
          plateNumber: vehicle.plateNumber,
          stationId: station.id,
          stationName: station.name,
          ...(station.plusCode ? { stationPlusCode: station.plusCode } : {}),
          dateKey: todayEat,
          position,
          estimatedWaitMinutes: estWait,
          requestedLiters: liters,
          status: 'queued',
          createdAt: fs.serverTimestamp(),
          updatedAt: fs.serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `queueTickets/${ticketId}`);
      }
    } else {
      setTickets((prev) => [newTicket, ...prev]);
      setStations((prev) =>
        prev.map((s) =>
          s.id === station.id
            ? { ...s, waitingCount: s.waitingCount + 1, updatedAt: nowIso }
            : s,
        ),
      );
    }

    setActiveStationId(null);
    setActiveTab('token');
    showToast(`Queue token #${tokenCode} issued.`);
  };

  const handleCheckIn = async (ticket: QueueTicket) => {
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

  const handleToggleStationOpen = async (station: FuelStation) => {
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

  // --- Clean Role Entry Switcher ---
  if (role === 'entry') {
    return (
      <RoleEntryScreen
        openStationsCount={openCount}
        benzineReadyCount={benzineReadyCount}
        totalActiveQueue={totalActiveQueue}
        onSelectRole={(selected) => setRole(selected)}
      />
    );
  }

  // --- Separated Coordinator Dashboard View ---
  if (role === 'coordinator') {
    return (
      <div className="min-h-dvh bg-[#0B1411] text-[#F1F7F4] flex flex-col">
        <CoordinatorTopBar
          activeTab={coordinatorTab}
          onSelectTab={setCoordinatorTab}
          onSwitchRole={() => setRole('entry')}
          isSignedIn={Boolean(user)}
          userName={user?.displayName || 'Coordinator'}
          onSignIn={handleSignIn}
          authBusy={authBusy}
        />

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-14 space-y-5">
          {!isAdminUser ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/40 text-xs text-[#FCD34D]"
            >
              <p className="leading-relaxed">
                {user
                  ? t(
                      'This account is viewing local preview data. Sign in with the coordinator account to sync changes across all devices.',
                      'ይህ መለያ በአካባቢያዊ እይታ ላይ ነው። ለውጦችን ለሁሉም ስልኮች ለማመሳሰል በአስተባባሪ መለያ ይግቡ።',
                    )
                  : t(
                      'Sign in with the coordinator account so station updates, announcements, and queue changes sync across all devices in real time.',
                      'የማደያ ለውጦች እና ማስታወቂያዎች ለሁሉም ስልኮች በቀጥታ እንዲደርሱ በአስተባባሪ መለያ ይግቡ።',
                    )}
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                className="min-h-[38px] px-4 rounded-xl bg-[#F59E0B] text-[#0B1411] font-semibold hover:bg-[#FBBF24] transition-colors whitespace-nowrap cursor-pointer"
              >
                {t('Sign In', 'ግባ')}
              </button>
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

        <footer className="border-t border-[#243E34] bg-[#0B1411]">
          <div className="max-w-7xl mx-auto px-4 md:px-8 py-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#769186]">
            <span>ፎሊሾ (Foliishsho) · Station Coordinator Dashboard</span>
            <span>All updates sync immediately with the Driver App View</span>
          </div>
        </footer>

        {toast ? (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#172922] border border-[#10B981]/60 text-sm text-[#F1F7F4] shadow-xl whitespace-nowrap"
          >
            {toast}
          </div>
        ) : null}

        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={handleAuthSuccess}
        />
      </div>
    );
  }

  // --- Separated Driver App View ---
  return (
    <div className="min-h-dvh bg-[#0B1411] text-[#F1F7F4] flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onSwitchRole={() => setRole('entry')}
        hasActiveTicket={Boolean(activeTicket)}
        isSignedIn={Boolean(user)}
        userName={user?.displayName || profile.fullName}
        onAuthAction={handleSignIn}
        authBusy={authBusy}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-24 md:pb-14 space-y-6 md:space-y-8">
        {/* Global 10-minute alert banner in Driver view */}
        {activeTicket &&
        activeRemainingMinutes !== null &&
        ((activeTicket.status === 'queued' && activeRemainingMinutes <= 10) ||
          activeTicket.status === 'called') &&
        dismissed10MinTicketId !== activeTicket.id ? (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 p-4 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/60 text-[#FCD34D]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('token')}
              className="flex items-start gap-3 text-left flex-1 cursor-pointer"
            >
              <BellRing className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="text-sm font-semibold">
                  {activeTicket.status === 'called'
                    ? t('Your turn has been called!', 'ተራዎ ተጠርቷል!')
                    : t(
                        `10-min reminder: about ${activeRemainingMinutes} min left for #${activeTicket.tokenCode}`,
                        `ማሳሰቢያ፡ ለቶከን #${activeTicket.tokenCode} ወደ ${activeRemainingMinutes} ደቂቃ ቀርቷል`,
                      )}
                </p>
                <p className="text-xs text-[#FDE68A]/90">
                  {t(
                    `Tap to open your pass at ${activeTicket.stationName}.`,
                    `ቶከንዎን ለመክፈት እዚህ ይጫኑ — ${activeTicket.stationName}።`,
                  )}
                </p>
              </div>
            </button>
            <button
              type="button"
              aria-label={t('Dismiss notification', 'ማሳወቂያውን ዝጋ')}
              onClick={() => setDismissed10MinTicketId(activeTicket.id)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#F59E0B]/20 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {activeTab === 'stations' ? (
          <>
            <section className="relative rounded-2xl overflow-hidden border border-[#243E34] bg-[#111E19]">
              <img
                src="/src/assets/images/hero_hawassa_station_1798283117573.jpg"
                alt="Fuel service station in Hawassa, Ethiopia at twilight"
                referrerPolicy="no-referrer"
                className="w-full h-[210px] md:h-[240px] object-cover object-center opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0B1411]/95 via-[#0B1411]/72 to-[#0B1411]/25" />
              <div className="absolute inset-0 p-6 md:p-8 flex flex-col justify-end md:justify-center max-w-2xl space-y-3">
                <p className="text-xs font-medium text-[#10B981]">
                  {t('Hawassa Driver Portal', 'የሀዋሳ አሽከርካሪ ገጽ')}
                </p>
                <h1 className="text-2xl md:text-4xl font-bold text-[#F1F7F4] leading-tight tracking-tight">
                  {t(
                    'Check live fuel queues across Hawassa before you drive.',
                    'ከመንዳትዎ በፊት የሀዋሳን የነዳጅ ተራ ይመልከቱ።',
                  )}
                </h1>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {activeTicket ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('token')}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] transition-colors cursor-pointer"
                    >
                      <Ticket className="w-4 h-4" aria-hidden="true" />
                      {t(
                        `Open Token #${activeTicket.tokenCode}`,
                        `ቶከን #${activeTicket.tokenCode} ክፈት`,
                      )}
                    </button>
                  ) : shortestWaitStation ? (
                    <button
                      type="button"
                      onClick={() => setActiveStationId(shortestWaitStation.id)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#10B981] text-[#041A12] text-sm font-semibold hover:bg-[#22C55E] transition-colors cursor-pointer"
                    >
                      {t(
                        `Shortest Wait · ${shortestWaitStation.waitingCount} ahead`,
                        `አጭር ተራ · ${shortestWaitStation.waitingCount} ቀድመው`,
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            </section>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-4 md:p-5">
                <p className="text-xs text-[#769186]">
                  {t('Active Stations Open', 'ክፍት ማደያዎች')}
                </p>
                <p className="text-2xl md:text-3xl font-semibold text-[#F1F7F4] tabular-nums mt-1">
                  {openCount}
                  <span className="text-sm font-normal text-[#769186]"> / 15</span>
                </p>
              </div>
              <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-4 md:p-5">
                <p className="text-xs text-[#769186]">{t('Benzine Ready', 'ቤንዚን ዝግጁ')}</p>
                <p className="text-2xl md:text-3xl font-semibold text-[#10B981] tabular-nums mt-1">
                  {benzineReadyCount}
                </p>
              </div>
              <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-4 md:p-5">
                <p className="text-xs text-[#769186]">{t('Open 24 Hours', '24 ሰዓት ክፍት')}</p>
                <p className="text-2xl md:text-3xl font-semibold text-[#F1F7F4] tabular-nums mt-1">
                  {open24hCount}
                </p>
              </div>
              <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-4 md:p-5">
                <p className="text-xs text-[#769186]">{t('Shortest Est. Wait', 'አጭር ቆይታ')}</p>
                <p className="text-2xl md:text-3xl font-semibold text-[#F1F7F4] tabular-nums mt-1">
                  {shortestWaitStation
                    ? `${shortestWaitStation.waitingCount * shortestWaitStation.avgServiceMinutes} ${t('min', 'ደቂቃ')}`
                    : '—'}
                </p>
              </div>
            </div>

            <QuotaBanner
              vehicle={selectedVehicle}
              quota={activeQuotaForVehicle}
              onManageVehicles={() => setActiveTab('profile')}
            />

            <HawassaMap
              stations={stations}
              selectedCorridor={selectedCorridor}
              onSelectCorridor={setSelectedCorridor}
              onSelectStation={(st) => setActiveStationId(st.id)}
            />

            <section className="space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-[#F1F7F4]">
                    Active Hawassa Stations ({visibleStations.length})
                  </h2>
                  <p className="text-xs text-[#769186] mt-0.5">
                    Tap any station to view Plus Code, current serving token, or join the queue.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-[#769186] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search station, area, Plus Code..."
                      className="w-full sm:w-64 min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] placeholder:text-[#769186] focus:border-[#10B981] outline-none"
                    />
                  </div>

                  <select
                    aria-label="Sort stations"
                    value={stationSort}
                    onChange={(e) => setStationSort(e.target.value as StationSort)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#111E19] border border-[#243E34] text-sm text-[#F1F7F4] focus:border-[#10B981] outline-none"
                  >
                    <option value="wait">Shortest Wait</option>
                    <option value="queue">Fewest Ahead</option>
                    <option value="name">Name (A–Z)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'all', label: 'All Stations' },
                    { id: 'available', label: 'Benzine Ready' },
                    { id: '24h', label: '24h Open' },
                    { id: 'short_wait', label: 'Low Queue (≤8)' },
                  ] as { id: StationFilter; label: string }[]
                ).map((f) => {
                  const active = stationFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStationFilter(f.id)}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#10B981] text-[#041A12] font-semibold'
                          : 'bg-[#172922] border border-[#243E34] text-[#A6BEB4] hover:text-[#F1F7F4]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {visibleStations.length === 0 ? (
                <div className="bg-[#172922] border border-[#243E34] rounded-2xl p-10 text-center space-y-2">
                  <p className="text-sm text-[#F1F7F4] font-medium">
                    No stations match those filters
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStationFilter('all');
                      setSelectedCorridor('all');
                    }}
                    className="text-xs text-[#10B981] hover:underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {visibleStations.map((st) => {
                    const estWait = st.waitingCount * st.avgServiceMinutes;
                    const stockText = !st.isOpen
                      ? t('Closed', 'ዝግ')
                      : st.benzineStatus === 'available'
                        ? t('Benzine Ready', 'ቤንዚን አለ')
                        : st.benzineStatus === 'low'
                          ? t('Low Stock', 'ዝቅተኛ')
                          : t('Out of Stock', 'አልቋል');
                    const stockClass =
                      !st.isOpen || st.benzineStatus === 'out'
                        ? 'text-[#F43F5E]'
                        : st.benzineStatus === 'low'
                          ? 'text-[#F59E0B]'
                          : 'text-[#10B981]';
                    const isRestricted =
                      Array.isArray(st.allowedVehicleTypes) &&
                      st.allowedVehicleTypes.length > 0 &&
                      st.allowedVehicleTypes.length < ALL_VEHICLE_TYPES.length;

                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setActiveStationId(st.id)}
                        className="group text-left bg-[#172922] border border-[#243E34] hover:border-[#10B981]/60 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className={`font-medium ${stockClass}`}>{stockText}</span>
                            <span className="text-[#769186]">
                              {st.is24h ? t('24h', '24 ሰዓት') : st.hours}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-[15px] font-semibold text-[#F1F7F4] leading-snug group-hover:text-[#10B981] transition-colors">
                              {lang === 'am' && st.amharicName ? st.amharicName : st.name}
                            </h3>
                            {lang === 'am' && st.amharicName ? (
                              <p className="text-xs text-[#A6BEB4] mt-0.5">{st.name}</p>
                            ) : st.amharicName ? (
                              <p className="text-xs text-[#A6BEB4] mt-0.5">{st.amharicName}</p>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#769186]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" aria-hidden="true" />
                              {st.area}
                            </span>
                            {st.plusCode ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[#A6BEB4]">{st.plusCode}</span>
                              </>
                            ) : null}
                          </div>

                          <div
                            className={`flex items-start gap-1.5 text-xs pt-0.5 ${
                              isRestricted ? 'text-[#FCD34D]' : 'text-[#769186]'
                            }`}
                          >
                            <Car className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                            <span className="leading-snug">
                              {formatAllowedVehiclesText(st.allowedVehicleTypes, lang)}
                              {st.vehicleAnnouncement ? ` · ${st.vehicleAnnouncement}` : ''}
                            </span>
                          </div>
                        </div>

                        <div className="pt-3.5 border-t border-[#243E34] flex items-center justify-between gap-3">
                          <div className="flex items-center gap-4 text-xs">
                            <div>
                              <span className="text-[#769186] block">{t('Queue', 'ተራ')}</span>
                              <span className="text-sm font-mono font-semibold text-[#F1F7F4] tabular-nums">
                                {st.isOpen ? st.waitingCount : '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#769186] block">
                                {t('Est. Wait', 'ቆይታ')}
                              </span>
                              <span className="text-sm font-mono font-semibold text-[#F1F7F4] tabular-nums">
                                {!st.isOpen || st.benzineStatus === 'out'
                                  ? '—'
                                  : `${estWait} ${t('min', 'ደቂቃ')}`}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#769186] block">{t('Serving', 'አሁን')}</span>
                              <span className="text-sm font-mono font-semibold text-[#10B981] tabular-nums">
                                {st.nowServingToken}
                              </span>
                            </div>
                          </div>

                          <ChevronRight
                            className="w-4 h-4 text-[#769186] group-hover:text-[#10B981] group-hover:translate-x-0.5 transition-all shrink-0"
                            aria-hidden="true"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px] text-[#769186] -mt-2">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {t('Updated', 'የተዘመነው')} {formatRelativeMinutes(st.updatedAt, now)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : null}

        {activeTab === 'token' ? (
          <TokenPassView
            activeTicket={activeTicket}
            remainingMinutes={activeRemainingMinutes}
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

      <footer className="hidden md:block border-t border-[#243E34] bg-[#0B1411]">
        <div className="max-w-7xl mx-auto px-8 py-5 flex items-center justify-between text-xs text-[#769186]">
          <span>ፎሊሾ (Foliishsho) · Hawassa Fuel Queue Driver Portal</span>
          <span>1 refill per driver per day · Resets 00:00 EAT</span>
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
        onClose={() => setActiveStationId(null)}
        onJoinQueue={handleJoinQueue}
        onOpenMyToken={() => setActiveTab('token')}
        onOpenProfile={() => setActiveTab('profile')}
      />

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#172922] border border-[#10B981]/60 text-sm text-[#F1F7F4] shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      ) : null}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
