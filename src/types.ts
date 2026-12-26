export type BenzineStatus = 'available' | 'low' | 'out';

export type StationCorridor = 'north' | 'central' | 'university' | 'south';

export type TicketStatus =
  | 'queued'
  | 'called'
  | 'checked_in'
  | 'refueling'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type VehicleType =
  | 'sedan'
  | 'suv'
  | 'bajaj'
  | 'minibus'
  | 'pickup'
  | 'motorcycle';

export type AppRole = 'entry' | 'driver' | 'coordinator';

export type DriverTab = 'stations' | 'token' | 'history' | 'profile';

export type CoordinatorTab = 'queue' | 'stations' | 'locks';

export type StationFilter = 'all' | 'available' | '24h' | 'short_wait';

export type StationSort = 'wait' | 'queue' | 'name';

export interface FuelStation {
  id: string;
  name: string;
  amharicName?: string;
  brand: string;
  area: string;
  addressNote?: string;
  plusCode?: string;
  hours: string;
  is24h: boolean;
  isOpen: boolean;
  benzineStatus: BenzineStatus;
  waitingCount: number;
  nowServingToken: string;
  avgServiceMinutes: number;
  corridor: StationCorridor;
  mapX: number;
  mapY: number;
  allowedVehicleTypes?: VehicleType[];
  vehicleAnnouncement?: string;
  updatedAt?: string;
}

export interface DriverProfile {
  uid: string;
  fullName: string;
  phone: string;
  email?: string;
  preferredStationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DriverVehicle {
  id: string;
  ownerUid: string;
  plateNumber: string;
  label: string;
  vehicleType: VehicleType;
  isDefault: boolean;
  createdAt: string;
}

export interface QueueTicket {
  id: string;
  tokenCode: string;
  driverUid: string;
  driverName: string;
  plateNumber: string;
  stationId: string;
  stationName: string;
  stationPlusCode?: string;
  dateKey: string;
  position: number;
  estimatedWaitMinutes: number;
  requestedLiters: number;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  checkedInAt?: string;
  cancelledAt?: string;
  completedAt?: string;
}

export interface DailyQuotaRecord {
  id: string;
  dateKey: string;
  driverUid: string;
  plateNumber: string;
  usedCount: number;
  locked: boolean;
  stationId?: string;
  stationName?: string;
  overrideNote?: string;
  completedAt?: string;
  updatedAt: string;
}

export interface RefillLogEntry {
  id: string;
  driverUid: string;
  plateNumber: string;
  stationId: string;
  stationName: string;
  tokenCode: string;
  liters: number;
  dateKey: string;
  completedAt: string;
}

export const FIELD_LIMITS = {
  NAME_MAX: 100,
  PHONE_MAX: 24,
  PLATE_MAX: 20,
  VEHICLE_LABEL_MAX: 60,
  LITERS_MIN: 1,
  LITERS_MAX: 120,
} as const;

export const VALIDATION_PATTERNS = {
  PLATE: /^[A-Z0-9\-\s]{4,18}$/,
  PHONE: /^[0-9+\-\s]{7,20}$/,
  ID: /^[a-zA-Z0-9_-]+$/,
} as const;
