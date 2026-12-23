-- CreateTable
CREATE TABLE "KeepAwakeRun" (
    "id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "restStatus" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "ranAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KeepAwakeRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KeepAwakeRun_ranAt_idx" ON "KeepAwakeRun"("ranAt");


-- Supabase exposes public tables through its REST API; lock this one down like the rest.
ALTER TABLE "KeepAwakeRun" ENABLE ROW LEVEL SECURITY;
