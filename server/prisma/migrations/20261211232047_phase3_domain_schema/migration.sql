-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('patient', 'health_worker', 'doctor', 'admin');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "DoctorVerificationStatus" AS ENUM ('pending', 'verified', 'rejected');

-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('female', 'male', 'other', 'prefer_not_to_say');

-- CreateEnum
CREATE TYPE "ConsultationStatus" AS ENUM ('awaiting_doctor_review', 'in_consultation', 'completed', 'referred', 'cancelled');

-- CreateEnum
CREATE TYPE "ConsultationMode" AS ENUM ('video', 'audio', 'text', 'asynchronous');

-- CreateEnum
CREATE TYPE "NetworkHint" AS ENUM ('offline', 'slow', 'good');

-- CreateEnum
CREATE TYPE "ObservationType" AS ENUM ('blood_pressure', 'temperature_c', 'spo2_pct', 'heart_rate_bpm', 'resp_rate', 'blood_glucose_mgdl', 'symptoms');

-- CreateEnum
CREATE TYPE "ReferralFacilityType" AS ENUM ('CHC', 'District_Hospital', 'PHC', 'Emergency');

-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('pending', 'acknowledged', 'completed', 'missed');

-- CreateEnum
CREATE TYPE "FollowUpStatus" AS ENUM ('scheduled', 'completed', 'missed', 'rescheduled');

-- CreateEnum
CREATE TYPE "SyncConflictType" AS ENUM ('observation_disagreement', 'revision_mismatch');

-- CreateEnum
CREATE TYPE "SyncConflictStatus" AS ENUM ('open', 'resolved');

-- CreateTable
CREATE TABLE "facilities" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "facility_type" TEXT NOT NULL,
    "locality" TEXT NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "approval_status" "ApprovalStatus" NOT NULL DEFAULT 'pending',
    "display_name" TEXT NOT NULL,
    "facility_id" UUID,
    "preferred_language" TEXT NOT NULL DEFAULT 'en',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_profiles" (
    "user_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "qualification" TEXT NOT NULL,
    "registration_number" TEXT NOT NULL,
    "registration_council" TEXT NOT NULL,
    "verification_status" "DoctorVerificationStatus" NOT NULL DEFAULT 'pending',
    "is_demo_credential" BOOLEAN NOT NULL DEFAULT true,
    "reviewed_by_admin_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "review_notes" TEXT,

    CONSTRAINT "doctor_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" UUID NOT NULL,
    "linked_user_id" UUID,
    "patient_code" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "age_years" INTEGER NOT NULL,
    "sex" "Sex" NOT NULL,
    "village_locality" TEXT NOT NULL,
    "phone_number" TEXT,
    "preferred_language" TEXT NOT NULL DEFAULT 'en',
    "created_by" UUID NOT NULL,
    "device_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "has_unresolved_conflict" BOOLEAN NOT NULL DEFAULT false,
    "server_seq" BIGSERIAL NOT NULL,
    "client_created_at" TIMESTAMPTZ(6) NOT NULL,
    "server_received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at_server" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "consent_version" TEXT NOT NULL,
    "consent_given" BOOLEAN NOT NULL,
    "assisted_by_user_id" UUID,
    "notice_language" TEXT NOT NULL DEFAULT 'en',
    "created_by" UUID NOT NULL,
    "device_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "client_created_at" TIMESTAMPTZ(6) NOT NULL,
    "server_received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultation_requests" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "consent_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "assigned_doctor_id" UUID,
    "status" "ConsultationStatus" NOT NULL DEFAULT 'awaiting_doctor_review',
    "chief_complaint_summary" TEXT NOT NULL,
    "client_network_hint" "NetworkHint",
    "suggested_mode" "ConsultationMode",
    "selected_mode" "ConsultationMode",
    "mode_selected_by_doctor_id" UUID,
    "mode_selected_at" TIMESTAMPTZ(6),
    "emergency_warning_shown" BOOLEAN NOT NULL DEFAULT false,
    "device_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "has_unresolved_conflict" BOOLEAN NOT NULL DEFAULT false,
    "server_seq" BIGSERIAL NOT NULL,
    "client_created_at" TIMESTAMPTZ(6) NOT NULL,
    "server_received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at_server" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "consultation_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_observations" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "consultation_request_id" UUID NOT NULL,
    "observation_type" "ObservationType" NOT NULL,
    "value_json" JSONB NOT NULL,
    "created_by" UUID NOT NULL,
    "device_id" TEXT NOT NULL,
    "supersedes_observation_id" UUID,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "client_created_at" TIMESTAMPTZ(6) NOT NULL,
    "server_received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "server_seq" BIGSERIAL NOT NULL,

    CONSTRAINT "clinical_observations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_drafts" (
    "id" UUID NOT NULL,
    "consultation_request_id" UUID NOT NULL,
    "adapter_name" TEXT NOT NULL,
    "is_draft" BOOLEAN NOT NULL DEFAULT true,
    "disclaimer" TEXT NOT NULL DEFAULT 'DRAFT — AI assistant output for doctor review only. Not a diagnosis, triage, or prescription.',
    "structured_summary" TEXT NOT NULL,
    "missing_info_json" JSONB NOT NULL DEFAULT '[]',
    "warning_flags_json" JSONB NOT NULL DEFAULT '[]',
    "source_observation_ids" UUID[],
    "generated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_notes" (
    "id" UUID NOT NULL,
    "consultation_request_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "assessment_notes" TEXT NOT NULL,
    "advice_and_prescription" TEXT NOT NULL,
    "is_simulated_session" BOOLEAN NOT NULL DEFAULT true,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "finalized_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at_server" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "doctor_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultation_messages" (
    "id" UUID NOT NULL,
    "consultation_request_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "sender_role" "UserRole" NOT NULL,
    "message_text" TEXT NOT NULL,
    "is_simulated_context" BOOLEAN NOT NULL DEFAULT true,
    "device_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "client_created_at" TIMESTAMPTZ(6) NOT NULL,
    "server_received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "server_seq" BIGSERIAL NOT NULL,

    CONSTRAINT "consultation_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referrals" (
    "id" UUID NOT NULL,
    "consultation_request_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "target_facility_type" "ReferralFacilityType" NOT NULL,
    "target_facility_name" TEXT NOT NULL,
    "reason_category" TEXT NOT NULL,
    "clinical_summary" TEXT NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'pending',
    "device_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "client_created_at" TIMESTAMPTZ(6) NOT NULL,
    "server_received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "server_seq" BIGSERIAL NOT NULL,
    "updated_at_server" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_ups" (
    "id" UUID NOT NULL,
    "consultation_request_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "scheduled_date" DATE NOT NULL,
    "instructions" TEXT NOT NULL,
    "status" "FollowUpStatus" NOT NULL DEFAULT 'scheduled',
    "device_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "client_created_at" TIMESTAMPTZ(6) NOT NULL,
    "server_received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "server_seq" BIGSERIAL NOT NULL,
    "updated_at_server" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_events" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "idempotency_key" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "device_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "response_status" INTEGER NOT NULL,
    "response_body_json" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_conflicts" (
    "id" UUID NOT NULL,
    "conflict_type" "SyncConflictType" NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "consultation_request_id" UUID,
    "observation_a_id" UUID,
    "observation_b_id" UUID,
    "base_revision" INTEGER,
    "server_revision" INTEGER,
    "server_snapshot_json" JSONB NOT NULL,
    "incoming_payload_json" JSONB NOT NULL,
    "incoming_device_id" TEXT NOT NULL,
    "incoming_user_id" UUID NOT NULL,
    "status" "SyncConflictStatus" NOT NULL DEFAULT 'open',
    "resolved_by_user_id" UUID,
    "resolution_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "sync_conflicts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_user_id" UUID,
    "actor_role" TEXT,
    "action" TEXT NOT NULL,
    "target_type" TEXT,
    "target_id" UUID,
    "metadata_json" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "patients_patient_code_key" ON "patients"("patient_code");

-- CreateIndex
CREATE INDEX "patients_server_seq_idx" ON "patients"("server_seq");

-- CreateIndex
CREATE INDEX "patients_created_by_idx" ON "patients"("created_by");

-- CreateIndex
CREATE INDEX "consultation_requests_status_server_received_at_idx" ON "consultation_requests"("status", "server_received_at");

-- CreateIndex
CREATE INDEX "consultation_requests_patient_id_idx" ON "consultation_requests"("patient_id");

-- CreateIndex
CREATE INDEX "consultation_requests_server_seq_idx" ON "consultation_requests"("server_seq");

-- CreateIndex
CREATE INDEX "clinical_observations_consultation_request_id_observation_t_idx" ON "clinical_observations"("consultation_request_id", "observation_type", "client_created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ai_drafts_consultation_request_id_key" ON "ai_drafts"("consultation_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "doctor_notes_consultation_request_id_key" ON "doctor_notes"("consultation_request_id");

-- CreateIndex
CREATE INDEX "follow_ups_patient_id_scheduled_date_status_idx" ON "follow_ups"("patient_id", "scheduled_date", "status");

-- CreateIndex
CREATE UNIQUE INDEX "sync_events_idempotency_key_key" ON "sync_events"("idempotency_key");

-- CreateIndex
CREATE INDEX "sync_conflicts_status_consultation_request_id_idx" ON "sync_conflicts"("status", "consultation_request_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_actor_user_id_idx" ON "audit_logs"("created_at" DESC, "actor_user_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_profiles" ADD CONSTRAINT "doctor_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_profiles" ADD CONSTRAINT "doctor_profiles_reviewed_by_admin_id_fkey" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_linked_user_id_fkey" FOREIGN KEY ("linked_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_assisted_by_user_id_fkey" FOREIGN KEY ("assisted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_requests" ADD CONSTRAINT "consultation_requests_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_requests" ADD CONSTRAINT "consultation_requests_consent_id_fkey" FOREIGN KEY ("consent_id") REFERENCES "consent_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_requests" ADD CONSTRAINT "consultation_requests_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_requests" ADD CONSTRAINT "consultation_requests_assigned_doctor_id_fkey" FOREIGN KEY ("assigned_doctor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_requests" ADD CONSTRAINT "consultation_requests_mode_selected_by_doctor_id_fkey" FOREIGN KEY ("mode_selected_by_doctor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_observations" ADD CONSTRAINT "clinical_observations_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_observations" ADD CONSTRAINT "clinical_observations_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_observations" ADD CONSTRAINT "clinical_observations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_observations" ADD CONSTRAINT "clinical_observations_supersedes_observation_id_fkey" FOREIGN KEY ("supersedes_observation_id") REFERENCES "clinical_observations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_drafts" ADD CONSTRAINT "ai_drafts_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_notes" ADD CONSTRAINT "doctor_notes_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_notes" ADD CONSTRAINT "doctor_notes_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_messages" ADD CONSTRAINT "consultation_messages_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_messages" ADD CONSTRAINT "consultation_messages_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_events" ADD CONSTRAINT "sync_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_conflicts" ADD CONSTRAINT "sync_conflicts_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_conflicts" ADD CONSTRAINT "sync_conflicts_observation_a_id_fkey" FOREIGN KEY ("observation_a_id") REFERENCES "clinical_observations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_conflicts" ADD CONSTRAINT "sync_conflicts_observation_b_id_fkey" FOREIGN KEY ("observation_b_id") REFERENCES "clinical_observations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_conflicts" ADD CONSTRAINT "sync_conflicts_incoming_user_id_fkey" FOREIGN KEY ("incoming_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_conflicts" ADD CONSTRAINT "sync_conflicts_resolved_by_user_id_fkey" FOREIGN KEY ("resolved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- CheckConstraints
ALTER TABLE "doctor_profiles" ADD CONSTRAINT "doctor_profiles_is_demo_credential_check" CHECK ("is_demo_credential" = true);
ALTER TABLE "patients" ADD CONSTRAINT "patients_age_years_check" CHECK ("age_years" >= 0 AND "age_years" <= 120);
ALTER TABLE "ai_drafts" ADD CONSTRAINT "ai_drafts_is_draft_check" CHECK ("is_draft" = true);
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_clinical_summary_check" CHECK (char_length(trim("clinical_summary")) >= 15);

-- InsertOnlyTrigger: reject UPDATE and DELETE on clinical_observations
CREATE OR REPLACE FUNCTION prevent_clinical_observations_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'clinical_observations is insert-only; % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_clinical_observations_insert_only
BEFORE UPDATE OR DELETE ON "clinical_observations"
FOR EACH ROW
EXECUTE FUNCTION prevent_clinical_observations_mutation();
