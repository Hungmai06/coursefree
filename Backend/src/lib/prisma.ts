import { PrismaClient } from '@prisma/client';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Activated only after the local copy has been verified. An explicit MySQL URL takes priority.
function client(): PrismaClient {
  const local = path.resolve(__dirname, '../../../.local-mysql');
  if (fs.existsSync(path.join(local, 'active'))) {
    if (process.env.DATABASE_URL?.startsWith('mysql:')) {
      return new (require('.mysql-client').PrismaClient)({datasourceUrl:process.env.DATABASE_URL});
    }
    const url = dotenv.parse(fs.readFileSync(path.join(local,'connection.env'))).MYSQL_DATABASE_URL;
    return new (require('.mysql-client').PrismaClient)({datasourceUrl:url,log:['error','warn']});
  }
  return new PrismaClient({log:['error','warn']});
}
export const prisma = globalForPrisma.prisma ?? client();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

