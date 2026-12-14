import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

/** Builds a fresh, throwaway SQLite test database (prisma/test.db) from migrations + seed data. */
export default function setup() {
  const cwd = path.resolve(__dirname, '..');
  for (const f of ['test.db', 'test.db-journal']) fs.rmSync(path.join(cwd, 'prisma', f), { force: true });
  const env = { ...process.env, DATABASE_URL: 'file:./test.db', FORCE_SEED: '1' };
  execSync('npx prisma migrate deploy', { cwd, env, stdio: 'pipe' });
  execSync('npx tsx prisma/seed.ts prisma/legacy-seed.json', { cwd, env, stdio: 'pipe' });
}
