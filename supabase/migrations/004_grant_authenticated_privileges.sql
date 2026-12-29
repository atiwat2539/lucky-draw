-- ============================================================================
-- Migration 004: Grant Explicit Schema, Table & Function Privileges to authenticated
-- ============================================================================
-- Ensures the `authenticated` role has SQL-level privileges on all public tables
-- and RLS helper functions. Fine-grained row access remains strictly enforced
-- by Row Level Security (RLS) policies defined in Migration 002.

GRANT USAGE ON SCHEMA public TO authenticated;

-- Table-level privileges matching RLS policies
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_staff TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.participants TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prize_categories TO authenticated;
GRANT SELECT ON public.draw_sessions TO authenticated;
GRANT SELECT ON public.draw_winners TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.system_settings TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Ensure RLS helper functions and RPCs are executable by authenticated
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_authenticated_active() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_event(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_eligible_participants_count(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.execute_lucky_draw(uuid, uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_draw_session(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user_role(uuid, text, boolean) TO authenticated;

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
