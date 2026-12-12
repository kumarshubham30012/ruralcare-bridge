-- CreateEnum
CREATE TYPE "DoctorAvailabilityStatus" AS ENUM ('available', 'busy', 'offline');

-- CreateEnum
CREATE TYPE "SimulatedSessionStatus" AS ENUM ('not_started', 'simulated_connected', 'simulated_on_hold', 'simulated_ended');

-- AlterTable
ALTER TABLE "consultation_requests" ADD COLUMN     "rejected_at" TIMESTAMPTZ(6),
ADD COLUMN     "rejected_by_doctor_id" UUID,
ADD COLUMN     "rejection_reason" TEXT,
ADD COLUMN     "simulated_session_status" "SimulatedSessionStatus" NOT NULL DEFAULT 'not_started';

-- AlterTable
ALTER TABLE "doctor_profiles" ADD COLUMN     "availability_status" "DoctorAvailabilityStatus" NOT NULL DEFAULT 'available',
ADD COLUMN     "availability_updated_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "demo_prescriptions" (
    "id" UUID NOT NULL,
    "consultation_request_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT true,
    "demo_label" TEXT NOT NULL DEFAULT 'DEMO — Fictional prototype prescription only. Not valid for dispensing.',
    "medications_json" JSONB NOT NULL DEFAULT '[]',
    "general_advice" TEXT NOT NULL DEFAULT '',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at_server" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at_server" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "demo_prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "demo_prescriptions_consultation_request_id_key" ON "demo_prescriptions"("consultation_request_id");

-- AddForeignKey
ALTER TABLE "consultation_requests" ADD CONSTRAINT "consultation_requests_rejected_by_doctor_id_fkey" FOREIGN KEY ("rejected_by_doctor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_prescriptions" ADD CONSTRAINT "demo_prescriptions_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_prescriptions" ADD CONSTRAINT "demo_prescriptions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_prescriptions" ADD CONSTRAINT "demo_prescriptions_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
