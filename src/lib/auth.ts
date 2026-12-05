/* Sessions and the two roles.
   - super_admin: everything, plus creating admins and editing the UPI IDs.
   - admin: everything else. Never the payment accounts. */

import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createSession, deleteSession, findSession } from './repo';
import type { Admin, Role } from './types';

export const COOKIE = 'nps_session';
export const SESSION_TTL = 1000 * 60 * 60 * 24 * 14; // two weeks

export const hashPassword = (plain: string) => bcrypt.hash(plain, 10);
export const checkPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

export const newToken = () => randomBytes(32).toString('base64url');
export const newId = (prefix: string) => prefix + '_' + randomBytes(9).toString('base64url');

/** Start a session and set the cookie. */
export async function signIn(adminId: string): Promise<void> {
  const token = newToken();
  await createSession(token, adminId, SESSION_TTL);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_TTL / 1000),
  });
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await deleteSession(token);
  jar.delete(COOKIE);
}

/** The signed-in admin, or null. */
export async function currentAdmin(): Promise<Admin | null> {
  if (!process.env.DATABASE_URL) return null;
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    return await findSession(token);
  } catch {
    return null;
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

/** Use at the top of every admin API route. */
export async function requireAdmin(): Promise<Admin> {
  const a = await currentAdmin();
  if (!a) throw new AuthError('Please sign in.', 401);
  return a;
}

/** Use for creating admins and for writing the UPI fields. */
export async function requireSuperAdmin(): Promise<Admin> {
  const a = await requireAdmin();
  if (a.role !== 'super_admin') throw new AuthError('Only a super admin can do this.', 403);
  return a;
}

export const isSuper = (a: { role: Role } | null | undefined) => a?.role === 'super_admin';
