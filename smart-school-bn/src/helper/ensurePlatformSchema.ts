import { PrismaClient } from "@prisma/client";
import { logger } from "../utils/logger";

const STATEMENTS = [
  `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "facebookId" TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_facebookId_key" ON "users"("facebookId")`,
  `ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "price" DOUBLE PRECISION NOT NULL DEFAULT 0`,
  `ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "isCertificationCourse" BOOLEAN NOT NULL DEFAULT false`,
  `UPDATE "courses" SET "isPublished" = true WHERE "status" = 'PUBLISHED' AND "isPublished" = false`,
  `UPDATE "courses" SET "type" = 'free', "price" = 0 WHERE LOWER(COALESCE("type", 'free')) = 'free'`,
  `UPDATE "courses" SET "type" = 'paid' WHERE LOWER("type") = 'paid'`,
  `CREATE INDEX IF NOT EXISTS "courses_status_isPublished_idx" ON "courses"("status", "isPublished")`,
  `CREATE INDEX IF NOT EXISTS "courses_isCertificationCourse_idx" ON "courses"("isCertificationCourse")`,
  `CREATE TABLE IF NOT EXISTS "cpa_plans" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "price" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'RWF',
    "sortOrder" INTEGER NOT NULL,
    "modules" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cpa_plans_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "cpa_plans_slug_key" ON "cpa_plans"("slug")`,
  `INSERT INTO "cpa_plans" ("id", "slug", "name", "description", "price", "currency", "sortOrder", "modules", "isActive", "createdAt", "updatedAt")
   VALUES
    ('cpa_technical', 'technical', 'Technical Level', 'Lays the foundation of accounting knowledge and professional values.', 30000, 'RWF', 1, ARRAY['Financial Accounting','Management Accounting','Taxation','Audit and Assurance']::TEXT[], true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('cpa_operational', 'operational', 'Operational Level', 'Develops application skills and operational decision making.', 40000, 'RWF', 2, ARRAY['Ethics, Law and Governance','Digital Finance','Financial Management','Financial Reporting','Advanced Taxation']::TEXT[], true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('cpa_strategic', 'strategic', 'Strategic Level', 'Builds strategic insight, leadership, and sector-specific expertise.', 50000, 'RWF', 3, ARRAY['Strategic Management','Advanced Audit and Assurance','Advanced Financial Reporting','Advanced Financial Management']::TEXT[], true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('cpa_professional', 'professional', 'Professional Level', 'The final stage focuses on integrated, real-life decision-making.', 50000, 'RWF', 4, ARRAY['Public Sector Pathway','Private Sector Pathway']::TEXT[], true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
   ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "description" = EXCLUDED."description",
    "price" = EXCLUDED."price",
    "modules" = EXCLUDED."modules",
    "sortOrder" = EXCLUDED."sortOrder",
    "isActive" = true,
    "updatedAt" = CURRENT_TIMESTAMP`,
  `ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "cpaPlanId" TEXT`,
  `CREATE INDEX IF NOT EXISTS "payments_cpaPlanId_idx" ON "payments"("cpaPlanId")`,
  `DO $$
   BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'payments_cpaPlanId_fkey'
     ) THEN
       ALTER TABLE "payments"
         ADD CONSTRAINT "payments_cpaPlanId_fkey"
         FOREIGN KEY ("cpaPlanId") REFERENCES "cpa_plans"("id")
         ON DELETE SET NULL ON UPDATE CASCADE;
     END IF;
   END $$`,
];

export async function ensurePlatformSchema(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    for (const statement of STATEMENTS) {
      await prisma.$executeRawUnsafe(statement);
    }
    logger.info("Platform schema is ready");
  } finally {
    await prisma.$disconnect();
  }
}
