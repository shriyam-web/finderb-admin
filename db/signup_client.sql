-- Mirror of FinderB/supabase/signup_client.sql
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "signupClient" TEXT;
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "signupClient" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_signup_client_check'
  ) THEN
    ALTER TABLE "User"
      ADD CONSTRAINT user_signup_client_check
      CHECK ("signupClient" IS NULL OR "signupClient" IN ('website', 'mobile'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'business_signup_client_check'
  ) THEN
    ALTER TABLE "Business"
      ADD CONSTRAINT business_signup_client_check
      CHECK ("signupClient" IS NULL OR "signupClient" IN ('website', 'mobile'));
  END IF;
END $$;
