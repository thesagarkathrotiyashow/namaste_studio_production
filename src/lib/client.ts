/* The browser's side of the API. Every call goes through here, so errors
   are reported the same way everywhere. */

import type { Admin, AuditLog, BackupSummary, Booking, DataDelivery, Settings } from './types';
import type { PublicView } from './public-view';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch('/api' + path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* an empty body is fine */
  }
  if (!res.ok) {
    const message = (data as { error?: string })?.error ?? 'Something went wrong. Please try again.';
    throw new ApiError(message, res.status);
  }
  return data as T;
}

const send = (path: string, method: string, payload?: unknown) =>
  call(path, { method, body: payload === undefined ? undefined : JSON.stringify(payload) });

/* ---- sign in ----
   Two doors. A super admin asks for a code and never types a password; an
   admin types the password their super admin set. Both end at `step: "in"`. */
export type LoginStep =
  | { step: 'in'; admin: Admin }
  | { step: 'code'; pending: string; sentTo: string; already?: boolean };

/** A super admin: email only, then the code that lands in their inbox. */
export const askForCode = (email: string) =>
  send('/auth/start', 'POST', { email }) as Promise<LoginStep>;

/** An admin: the email and password their super admin gave them. */
export const login = (email: string, password: string) =>
  send('/auth/login', 'POST', { email, password }) as Promise<LoginStep>;

export const sendCode = (pending: string, code: string) =>
  send('/auth/code', 'POST', { pending, code }) as Promise<LoginStep>;

export const codeAgain = (pending: string) =>
  send('/auth/code', 'POST', { pending, again: true }) as Promise<LoginStep>;

export const logout = () => send('/auth/logout', 'POST') as Promise<{ done: true }>;

/* ---- the admin screens ---- */
export const loadAll = () =>
  call<{ bookings: Booking[]; settings: Settings; admin: Admin }>('/bookings');

export const createBooking = (draft: unknown) =>
  send('/bookings', 'POST', draft) as Promise<{ booking: Booking }>;

export const saveBooking = (id: string, draft: unknown) =>
  send('/bookings/' + id, 'PUT', draft) as Promise<{ booking: Booking }>;

export const cancelBooking = (id: string) =>
  send('/bookings/' + id, 'PATCH', { action: 'cancel' }) as Promise<{ booking: Booking }>;

export const deleteBookingPermanently = (id: string) =>
  send('/bookings/' + id, 'DELETE') as Promise<{ deleted: true; id: string }>;

export const saveDataDelivery = (id: string, data: DataDelivery | null) =>
  send('/bookings/' + id, 'PATCH', { action: 'data', data }) as Promise<{ booking: Booking }>;

/** Turn the full-payment discount off for one booking, or put it back. */
export const setFullDisc = (id: string, waived: boolean) =>
  send('/bookings/' + id, 'PATCH', { action: 'fulldisc', waived }) as Promise<{ booking: Booking }>;

export const recordPayment = (
  id: string,
  payload: {
    amount: number;
    method: string;
    date: string;
    option?: string;
    note?: string;
    allowOver?: boolean;
    splits?: { bookingId: string; amount: number }[];
    /** `amount` above stays the gross; this is what the client held back. */
    tdsPct?: number;
    tdsAmount?: number;
    tdsSection?: string;
  },
) => send(`/bookings/${id}/payments`, 'POST', payload) as Promise<{ booking: Booking; updatedBookings?: Booking[]; paymentId: string }>;

export const verifyPayment = (
  id: string,
  pid: string,
  payload?: {
    amount?: number;
    method?: string;
    note?: string;
    splits?: { bookingId: string; amount: number }[];
    tdsPct?: number;
    tdsAmount?: number;
    tdsSection?: string;
  },
) =>
  send(`/bookings/${id}/payments/${pid}`, 'PATCH', {
    action: 'verify',
    ...(payload ?? {}),
  }) as Promise<{ booking: Booking; updatedBookings?: Booking[] }>;

export const removePayment = (id: string, pid: string, reject = false) =>
  send(`/bookings/${id}/payments/${pid}${reject ? '?reject=1' : ''}`, 'DELETE') as Promise<{ booking: Booking }>;

export const deleteScreenshot = (id: string, pid: string) =>
  send(`/bookings/${id}/payments/${pid}/shot`, 'DELETE') as Promise<{ booking: Booking }>;

export const saveSettings = (settings: Settings) =>
  send('/settings', 'PUT', settings) as Promise<{ settings: Settings; canEditUpi: boolean }>;

/* ---- backups and activity log (super admin) ---- */
export const loadBackups = () =>
  call<{ backups: BackupSummary[]; logs: AuditLog[]; mailReady: boolean }>('/backups');

export const runBackupNow = () =>
  send('/backups', 'POST') as Promise<{ backup: BackupSummary; emailedTo: string | null }>;

/* ---- people with access ---- */
export const loadAdmins = () => call<{ admins: Admin[]; canManage: boolean }>('/admins');
export const addAdmin = (payload: { name: string; email: string; password: string; role: string }) =>
  send('/admins', 'POST', payload) as Promise<{ admin: Admin }>;
export const setAdminAccess = (id: string, active: boolean) =>
  send('/admins/' + id, 'PATCH', { action: active ? 'active' : 'inactive' }) as Promise<{ admins: Admin[] }>;
export const setAdminPassword = (id: string, password: string) =>
  send('/admins/' + id, 'PATCH', { action: 'password', password }) as Promise<{ admins: Admin[] }>;
export const removeAdmin = (id: string) =>
  send('/admins/' + id, 'DELETE') as Promise<{ admins: Admin[] }>;

/* ---- the client's own page ----
   These take the client's secret link ("<id>-<token>"), not the booking id,
   because that is all the client's browser is ever given. */
export const loadPublic = (link: string) => call<{ view: PublicView }>('/public/bookings/' + link);
export const applyPromo = (link: string, code: string) =>
  send(`/public/bookings/${link}/promo`, 'POST', { code }) as Promise<{ view: PublicView }>;
export const removePromo = (link: string) =>
  send(`/public/bookings/${link}/promo`, 'POST', { remove: true }) as Promise<{ view: PublicView }>;
export const submitPayment = (link: string, payload: { choice: string | null; shot: string }) =>
  send(`/public/bookings/${link}/pay`, 'POST', payload) as Promise<{ view: PublicView }>;
