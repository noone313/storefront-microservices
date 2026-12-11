import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { config } from "./config";
import { dbQueryDuration, dbQueryErrorsTotal } from "./metrics";

const adapter = new PrismaPg({ connectionString: config.DATABASE_URL });

const base = new PrismaClient({ adapter });

// قياس كل عملية قاعدة بيانات دون تسجيل النص أو القيم
export const prisma = base.$extends({
  query: {
    async $allOperations({ operation, model, args, query }) {
      const modelLabel = model ?? "raw";
      const start = process.hrtime.bigint();
      try {
        return await query(args);
      } catch (err) {
        dbQueryErrorsTotal.inc({ model: modelLabel, operation });
        throw err;
      } finally {
        dbQueryDuration.observe(
          { model: modelLabel, operation },
          Number(process.hrtime.bigint() - start) / 1e9,
        );
      }
    },
  },
}) as unknown as PrismaClient;
