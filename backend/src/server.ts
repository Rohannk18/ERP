import { config } from './config';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { ensureSystemAccounts } from './services/ledger';

const app = createApp();
ensureSystemAccounts(prisma as any).catch(e => console.error('Could not create system accounts', e));
const server = app.listen(config.port, '0.0.0.0', () => {
  console.log('=======================================================');
  console.log(`🚀 Quantum ERP API running on port ${config.port} (${config.nodeEnv})`);
  console.log(`🌐 Base URL: http://localhost:${config.port}/api`);
  console.log('=======================================================');
});

const shutdown = async () => {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
