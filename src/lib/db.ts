import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// DigitalOcean Postgres needs SSL. node-postgres reads "sslmode" from the URL in a strict way,
// so it is removed from the URL and SSL is configured here instead.
function poolConfig() {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set. Put it in a file named .env in the project folder (see README, step 3).");
  const url = new URL(raw);
  const sslmode = url.searchParams.get("sslmode");
  url.searchParams.delete("sslmode");
  const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);
  const wantsSsl = sslmode ? sslmode !== "disable" : !isLocal;
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n").trim();
  return {
    connectionString: url.toString(),
    ssl: wantsSsl ? (ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false }) : undefined,
    max: 5,
  };
}

function createClient() {
  return new PrismaClient({ adapter: new PrismaPg(poolConfig()) });
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

export const db = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
