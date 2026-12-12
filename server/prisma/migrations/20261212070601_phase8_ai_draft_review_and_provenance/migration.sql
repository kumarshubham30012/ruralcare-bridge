-- CreateEnum
CREATE TYPE "AiDraftStatus" AS ENUM ('draft', 'approved', 'rejected');

-- AlterTable
ALTER TABLE "ai_drafts" ADD COLUMN     "is_simulated" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "review_notes" TEXT,
ADD COLUMN     "reviewed_at" TIMESTAMPTZ(6),
ADD COLUMN     "reviewed_by_doctor_id" UUID,
ADD COLUMN     "status" "AiDraftStatus" NOT NULL DEFAULT 'draft',
ALTER COLUMN "disclaimer" SET DEFAULT 'DRAFT (Simulated) — AI assistant intake summary for doctor review only. Not clinical advice.';

-- AlterTable
ALTER TABLE "doctor_notes" ADD COLUMN     "source_ai_draft_id" UUID;

-- AddForeignKey
ALTER TABLE "ai_drafts" ADD CONSTRAINT "ai_drafts_reviewed_by_doctor_id_fkey" FOREIGN KEY ("reviewed_by_doctor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_notes" ADD CONSTRAINT "doctor_notes_source_ai_draft_id_fkey" FOREIGN KEY ("source_ai_draft_id") REFERENCES "ai_drafts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
