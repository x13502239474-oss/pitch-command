import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { syncPremierLeagueRealData } from './sync-service.js';

async function main() {
  const prisma = new PrismaClient();
  const providerArg = process.argv[2];
  try {
    console.log(`[PitchCommand] 开始同步英超真实数据层 (provider=${providerArg ?? process.env.FOOTBALL_DATA_PROVIDER ?? 'local-snapshot'})...`);
    const report = await syncPremierLeagueRealData(prisma, providerArg);
    console.log('[PitchCommand] 同步完成:', JSON.stringify(report, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[PitchCommand] 同步失败:', err);
  process.exit(1);
});
