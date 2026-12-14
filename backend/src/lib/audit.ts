import { Db } from './prisma';

export async function logActivity(
  db: Db,
  entry: {
    entityType: string;
    entityId: string;
    userId: string;
    action: string;
    oldValues?: unknown;
    newValues?: unknown;
    notes?: string;
  },
) {
  return db.activityLog.create({
    data: {
      entityType: entry.entityType,
      entityId: entry.entityId,
      userId: entry.userId,
      action: entry.action,
      oldValues: entry.oldValues === undefined || entry.oldValues === null ? undefined : (JSON.parse(JSON.stringify(entry.oldValues)) as any),
      newValues: entry.newValues === undefined || entry.newValues === null ? undefined : (JSON.parse(JSON.stringify(entry.newValues)) as any),
      notes: entry.notes,
    },
  });
}

/** Notify every active user that holds `role`. */
export async function notifyRole(db: Db, role: string, title: string, message: string, linkUrl?: string) {
  const users = await db.user.findMany({ where: { role, isActive: true }, select: { id: true } });
  if (users.length === 0) return;
  await db.notification.createMany({
    data: users.map(u => ({ userId: u.id, title, message, linkUrl })),
  });
}

export async function notifyUser(db: Db, userId: string, title: string, message: string, linkUrl?: string) {
  await db.notification.create({ data: { userId, title, message, linkUrl } });
}
