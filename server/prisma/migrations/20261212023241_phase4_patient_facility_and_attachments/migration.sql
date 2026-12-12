-- AlterTable
ALTER TABLE "consultation_requests" ADD COLUMN     "simulated_attachments_json" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "facility_id" UUID;

-- CreateIndex
CREATE INDEX "patients_facility_id_idx" ON "patients"("facility_id");

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
