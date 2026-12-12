-- AlterEnum
BEGIN;
CREATE TYPE "ReferralStatus_new" AS ENUM ('created', 'awaiting_acceptance', 'accepted', 'appointment_scheduled', 'patient_attended', 'feedback_pending', 'feedback_received', 'closed');
ALTER TABLE "public"."referrals" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "referrals" ALTER COLUMN "status" TYPE "ReferralStatus_new" USING ("status"::text::"ReferralStatus_new");
ALTER TYPE "ReferralStatus" RENAME TO "ReferralStatus_old";
ALTER TYPE "ReferralStatus_new" RENAME TO "ReferralStatus";
DROP TYPE "public"."ReferralStatus_old";
ALTER TABLE "referrals" ALTER COLUMN "status" SET DEFAULT 'created';
COMMIT;

-- AlterTable
ALTER TABLE "referrals" ADD COLUMN     "appointment_date" DATE,
ADD COLUMN     "feedback_notes" TEXT,
ALTER COLUMN "status" SET DEFAULT 'created';

-- CreateTable
CREATE TABLE "referral_status_history" (
    "id" UUID NOT NULL,
    "referral_id" UUID NOT NULL,
    "from_status" "ReferralStatus",
    "to_status" "ReferralStatus" NOT NULL,
    "changed_by_user_id" UUID NOT NULL,
    "changed_by_role" "UserRole" NOT NULL,
    "note" TEXT,
    "changed_at_server" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "in_app_notifications" (
    "id" UUID NOT NULL,
    "recipient_user_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "plain_message" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ(6),
    "created_at_server" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "in_app_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "referral_status_history_referral_id_changed_at_server_idx" ON "referral_status_history"("referral_id", "changed_at_server" ASC);

-- CreateIndex
CREATE INDEX "in_app_notifications_recipient_user_id_is_read_created_at_s_idx" ON "in_app_notifications"("recipient_user_id", "is_read", "created_at_server" DESC);

-- CreateIndex
CREATE INDEX "referrals_patient_id_status_idx" ON "referrals"("patient_id", "status");

-- AddForeignKey
ALTER TABLE "referral_status_history" ADD CONSTRAINT "referral_status_history_referral_id_fkey" FOREIGN KEY ("referral_id") REFERENCES "referrals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_status_history" ADD CONSTRAINT "referral_status_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

