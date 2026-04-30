-- Remove OTP table (no longer used)
DROP TABLE IF EXISTS "otp_codes";

-- Add password for email/password auth; existing OTP-only users can complete signup again on this email
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_hash" TEXT;
