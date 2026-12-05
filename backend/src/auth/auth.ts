import { NextFunction, Request, Response, Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config';
import { prisma } from '../lib/prisma';
import { ah, parseBody } from '../lib/http';
import { forbidden, unauthorized } from '../lib/errors';
import { Permission, can, permissionsFor } from './permissions';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function publicUser(u: { id: string; name: string; email: string; role: string; department: string; avatarUrl?: string | null; isActive?: boolean; createdAt?: Date }) {
  return { id: u.id, name: u.name, email: u.email, role: u.role, department: u.department, avatarUrl: u.avatarUrl ?? undefined, isActive: u.isActive ?? true, createdAt: u.createdAt };
}

export function signToken(user: AuthUser) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn as any });
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);

/** Require a valid bearer token; loads the (still active) user onto req.user. */
export const authenticate = ah(async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw unauthorized();
  let payload: { sub: string };
  try {
    payload = jwt.verify(token, config.jwtSecret) as { sub: string };
  } catch {
    throw unauthorized('Session expired or invalid. Please sign in again.');
  }
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || !user.isActive) throw unauthorized('Account is disabled');
  req.user = publicUser(user);
  next();
});

/** Require one of the given permissions. */
export function requirePermission(...perms: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!perms.some(p => can(req.user!.role, p))) {
      return next(forbidden(`Your role (${req.user.role}) cannot perform this action`));
    }
    next();
  };
}

/** The acting user's id (from the verified token, never from the request body). */
export const actor = (req: Request) => req.user!.id;

// ───────────────────────────── /api/auth routes ─────────────────────────────

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const failedAttempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 5;
const LOCK_MS = 5 * 60_000;

export const authRouter = Router();

authRouter.post(
  '/login',
  ah(async (req, res) => {
    const { email, password } = parseBody(loginSchema, req);
    const lock = failedAttempts.get(email);
    if (lock && lock.count >= MAX_ATTEMPTS && lock.until > Date.now()) {
      return res.status(429).json({ error: 'Too many failed attempts. Try again in a few minutes.', code: 'LOCKED' });
    }
    const user = await prisma.user.findUnique({ where: { email } });
    const ok = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) {
      const cur = failedAttempts.get(email) ?? { count: 0, until: 0 };
      failedAttempts.set(email, { count: cur.count + 1, until: Date.now() + LOCK_MS });
      throw unauthorized('Incorrect email or password');
    }
    failedAttempts.delete(email);
    await prisma.user.update({ where: { id: user!.id }, data: { lastLoginAt: new Date() } });
    const pub = publicUser(user!);
    res.json({ token: signToken(pub), user: pub, permissions: permissionsFor(pub.role) });
  }),
);

authRouter.get(
  '/me',
  authenticate,
  ah(async (req, res) => {
    res.json({ user: req.user, permissions: permissionsFor(req.user!.role) });
  }),
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'Use at least 8 characters'),
});

authRouter.post(
  '/change-password',
  authenticate,
  ah(async (req, res) => {
    const { currentPassword, newPassword } = parseBody(changePasswordSchema, req);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw unauthorized('Current password is incorrect');
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword) } });
    res.json({ success: true });
  }),
);
