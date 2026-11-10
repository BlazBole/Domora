import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const globalDB = globalThis as unknown as { domoraDB?: PrismaClient };
export const db = globalDB.domoraDB ?? new PrismaClient({ adapter:new PrismaPg({connectionString:process.env.DATABASE_URL || 'postgresql://build:build@localhost:5432/build'}) });
if(process.env.NODE_ENV !== 'production') globalDB.domoraDB = db;
