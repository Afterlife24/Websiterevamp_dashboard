import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const count = await prisma.callLog.count();
  console.log("Count:", count);
}
main().catch(console.error).finally(() => prisma.$disconnect());
