-- ============================================================================
-- Migration 001: Initial Schema for Lucky Draw Management System
-- ============================================================================
-- Run this script in Supabase SQL Editor (Development project first).
-- Requires PostgreSQL 15+ (default on Supabase) with pgcrypto extension.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 1. profiles (linked 1:1 with auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'staff', 'viewer')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- ----------------------------------------------------------------------------
-- 2. events
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text DEFAULT '',
  start_at timestamptz,
  end_at timestamptz,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed', 'archived')),
  note text DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_events_dates CHECK (end_at IS NULL OR start_at IS NULL OR end_at >= start_at)
);

CREATE INDEX IF NOT EXISTS idx_events_status ON public.events(status);
CREATE INDEX IF NOT EXISTS idx_events_created_at ON public.events(created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. event_staff (assigns staff members to specific events)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.event_staff (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_staff_user ON public.event_staff(user_id);

-- ----------------------------------------------------------------------------
-- 4. participants
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  participant_code text,
  full_name text NOT NULL,
  department text DEFAULT '',
  email text,
  phone text DEFAULT '',
  note text DEFAULT '',
  attendance_status text NOT NULL DEFAULT 'registered'
    CHECK (attendance_status IN ('registered', 'checked_in', 'absent', 'disqualified')),
  is_eligible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_participants_event_id ON public.participants(event_id);
CREATE INDEX IF NOT EXISTS idx_participants_event_eligible ON public.participants(event_id, is_eligible);
CREATE INDEX IF NOT EXISTS idx_participants_department ON public.participants(event_id, department);

-- Prevent duplicate participant_code within the same event (case-insensitive, non-empty)
CREATE UNIQUE INDEX IF NOT EXISTS uq_participants_event_code
  ON public.participants (event_id, lower(btrim(participant_code)))
  WHERE participant_code IS NOT NULL AND btrim(participant_code) <> '';

-- Prevent duplicate email within the same event (case-insensitive, non-empty)
CREATE UNIQUE INDEX IF NOT EXISTS uq_participants_event_email
  ON public.participants (event_id, lower(btrim(email)))
  WHERE email IS NOT NULL AND btrim(email) <> '';

-- ----------------------------------------------------------------------------
-- 5. prize_categories
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.prize_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text DEFAULT '',
  winner_count integer NOT NULL CHECK (winner_count > 0),
  draw_order integer NOT NULL DEFAULT 1,
  repeat_policy text NOT NULL DEFAULT 'once_per_event'
    CHECK (repeat_policy IN ('once_per_event', 'once_per_category', 'allow_repeat')),
  max_wins_per_participant integer NOT NULL DEFAULT 1 CHECK (max_wins_per_participant > 0),
  eligibility_filter jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prize_categories_event_id ON public.prize_categories(event_id, draw_order);

-- ----------------------------------------------------------------------------
-- 6. draw_sessions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.draw_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE RESTRICT,
  prize_category_id uuid NOT NULL REFERENCES public.prize_categories(id) ON DELETE RESTRICT,
  drawn_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  eligible_count integer NOT NULL CHECK (eligible_count >= 0),
  winner_count integer NOT NULL CHECK (winner_count > 0),
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled')),
  rules_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  commitment_hash text,
  note text DEFAULT '',
  drawn_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  cancelled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  cancellation_reason text,
  CONSTRAINT chk_draw_sessions_cancel CHECK (
    (status = 'completed' AND cancelled_at IS NULL)
    OR (status = 'cancelled' AND cancelled_at IS NOT NULL AND btrim(coalesce(cancellation_reason, '')) <> '')
  )
);

CREATE INDEX IF NOT EXISTS idx_draw_sessions_event_id ON public.draw_sessions(event_id, drawn_at DESC);
CREATE INDEX IF NOT EXISTS idx_draw_sessions_category_id ON public.draw_sessions(prize_category_id);
CREATE INDEX IF NOT EXISTS idx_draw_sessions_status ON public.draw_sessions(status);

-- ----------------------------------------------------------------------------
-- 7. draw_winners
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.draw_winners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draw_session_id uuid NOT NULL REFERENCES public.draw_sessions(id) ON DELETE RESTRICT,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE RESTRICT,
  prize_category_id uuid NOT NULL REFERENCES public.prize_categories(id) ON DELETE RESTRICT,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE RESTRICT,
  draw_rank integer NOT NULL DEFAULT 1 CHECK (draw_rank > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_draw_winners_session_participant UNIQUE (draw_session_id, participant_id)
);

CREATE INDEX IF NOT EXISTS idx_draw_winners_event_active ON public.draw_winners(event_id, participant_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_draw_winners_category_active ON public.draw_winners(prize_category_id, participant_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_draw_winners_participant ON public.draw_winners(participant_id);

-- ----------------------------------------------------------------------------
-- 8. audit_logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);

-- ----------------------------------------------------------------------------
-- 9. system_settings
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed default system settings
INSERT INTO public.system_settings (key, value)
VALUES
  ('general', '{
    "systemName": "Lucky Draw Management System",
    "organizationName": "องค์กรของคุณ",
    "logoUrl": "/logo.svg",
    "primaryColor": "#4f46e5",
    "theme": "light",
    "timezone": "Asia/Bangkok",
    "dateFormat": "dd/MM/yyyy HH:mm"
  }'::jsonb),
  ('privacy', '{
    "showEmailOnStage": false,
    "showPhoneOnStage": false,
    "showCodeOnStage": true,
    "showDepartmentOnStage": true,
    "maskSensitiveInExport": true
  }'::jsonb),
  ('draw_defaults', '{
    "defaultRepeatPolicy": "once_per_event",
    "defaultMaxWinsPerParticipant": 1,
    "enableAnimation": true,
    "animationDurationMs": 3200,
    "enableSoundEffect": false,
    "dataRetentionDays": 365
  }'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Updated-at trigger helper
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_participants_updated_at ON public.participants;
CREATE TRIGGER trg_participants_updated_at BEFORE UPDATE ON public.participants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_prize_categories_updated_at ON public.prize_categories;
CREATE TRIGGER trg_prize_categories_updated_at BEFORE UPDATE ON public.prize_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_system_settings_updated_at ON public.system_settings;
CREATE TRIGGER trg_system_settings_updated_at BEFORE UPDATE ON public.system_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Realtime publication (enable live Dashboard & Draw updates)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.events; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.participants; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.prize_categories; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.draw_sessions; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.draw_winners; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.system_settings; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;
