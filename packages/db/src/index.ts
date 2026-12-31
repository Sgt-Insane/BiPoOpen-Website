import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client";

export * from "./generated/client";
export * from "./accounts";
export * from "./image";
export * from "./jobs";
export * from "./snapshot";
export * from "./videos";

export const createDb = (connectionString: string, poolSize = 10) =>
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      max: poolSize,
      connectionTimeoutMillis: 5000,
    }),
  });

export type Db = ReturnType<typeof createDb>;
