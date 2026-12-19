/* Shapes shared by the browser and the server. */

export type Room = 'aura' | 'void' | 'outdoor';
export type Unit = 'hour' | 'fixed' | 'minute' | 'reel' | 'item';
export type DiscType = 'pct' | 'amt';
export type Acct = 'upsure' | 'akash' | 'cash';
export type PayOption = 'full' | 'half' | null;
export type BookingStatus = 'active' | 'cancelled';
export type Role = 'super_admin' | 'admin';

export type Item = {
  kind: 'addon' | 'edit';
  id: string;
  name: string;
  unit: Unit;
  price: number;
  qty: number;
};

export type Payment = {
  id: string;
  amount: number;
  method: Acct;
  by: 'client' | 'admin';
  verified: boolean;
  at: number;
  verifiedAt?: number | null;
  /** Cloudinary URL of the screenshot, or null once it is deleted / never sent. */
  shot?: string | null;
  shotId?: string | null;
  groupId?: string | null;
  note?: string | null;
  /** Tax the client deducted at source. `amount` above is the gross the booking
      is credited with, so the money that reached the account is
      `amount - tdsAmount`. Staff-side only: never sent to a client. */
  tdsPct?: number | null;
  tdsAmount?: number | null;
  /** Which slab it was deducted under, e.g. "194J-prof". See lib/tds.ts. */
  tdsSection?: string | null;
};

export type BookingSession = {
  id: string;
  room: Room;
  svcId: string;
  svcName: string;
  rate: number;
  unit: 'hour' | 'fixed';
  date: string;
  start: number;
  end: number;
};

export type Promo = { code: string; type: DiscType; value: number };

export type DataDelivery = { date: string; link: string; physical: boolean };

export type Booking = {
  id: string;
  /** The client's secret link, "<id>-<token>". Never guessable from the id. */
  link: string;
  at: number;
  name: string;
  mobile: string;
  email: string;
  room: Room;
  svcId: string;
  svcName: string;
  rate: number;
  unit: Unit;
  date: string;
  start: number;
  end: number;
  /** Optional multi-slot sessions. When omitted or empty, top-level room/svc/date/start/end is the single session. */
  sessions?: BookingSession[];
  items: Item[];
  travel: number;
  discType: DiscType;
  discVal: number;
  gst: boolean;
  /** Full-payment discount frozen onto the booking when it was created. */
  fullDisc: { type: DiscType; value: number } | null;
  /** Staff turned that discount off for this booking. `fullDisc` is kept as it
      was, so putting it back restores the original amount. */
  fullDiscWaived?: boolean;
  promo?: Promo | null;
  status: BookingStatus;
  option: PayOption;
  rejected?: boolean;
  data?: DataDelivery | null;
  dataShared?: string | null;
  payments: Payment[];
};

/** A booking as the form builds it, before it has an id. */
export type BookingDraft = Omit<Booking, 'id' | 'link' | 'at' | 'status' | 'payments' | 'option'>;

/** Everything needed to work out a price. A saved booking, a draft from the
    form and the client's own view of their booking all satisfy this. */
export type Priceable = {
  rate: number;
  unit: Unit;
  start: number | null;
  end: number;
  sessions?: BookingSession[];
  items: Item[];
  travel: number;
  discType: DiscType;
  discVal: number;
  gst: boolean;
  fullDisc: { type: DiscType; value: number } | null;
  fullDiscWaived?: boolean;
  promo?: Promo | null;
  svcName?: string;
};

export type StudioSvc = { id: string; name: string; aura: number; void: number };
export type OutdoorSvc = { id: string; name: string; price: number; unit: 'hour' | 'fixed' };
export type Addon = { id: string; name: string; price: number };
export type EditSvc = { id: string; name: string; price: number; unit: 'item' | 'minute' | 'reel' };
export type PromoRow = { id: string; code: string; type: DiscType; value: number; active: boolean };

export type Settings = {
  v: number;
  studio: string;
  phone: string;
  address: string;
  map: string;
  studioSvc: StudioSvc[];
  outdoorSvc: OutdoorSvc[];
  addons: Addon[];
  editing: EditSvc[];
  promos: PromoRow[];
  fullPay: { type: DiscType; value: number; except: string[] };
  gbPerHour: number;
  /** Payment accounts. Only a super admin may change these four. */
  upi0: string;
  pn0: string;
  upi1: string;
  pn1: string;
};

/** The settings fields only a super admin can write. */
export const UPI_FIELDS = ['upi0', 'pn0', 'upi1', 'pn1'] as const;

export type Admin = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: number;
  lastLoginAt: number | null;
};

export type Session = { admin: Admin };

/** A service row flattened for the room being booked. */
export type SvcChoice = { id: string; name: string; price: number; unit: 'hour' | 'fixed' };

export type BackupCounts = {
  bookings: number;
  payments: number;
  admins: number;
};

export type BackupSummary = {
  id: string;
  backupDate: string;
  createdAt: number;
  trigger: 'auto' | 'manual';
  counts: BackupCounts;
  sizeBytes: number;
  emailedTo: string | null;
  createdBy: string | null;
};

export type BackupPayload = {
  version: number;
  exportedAt: number;
  backupDate: string;
  settings: Settings;
  bookings: Booking[];
  admins: Admin[];
};

export type BackupRecord = BackupSummary & {
  data: BackupPayload;
};

export type AuditLog = {
  id: string;
  at: number;
  actorId: string | null;
  actorName: string;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  beforeData: unknown;
  afterData: unknown;
};
