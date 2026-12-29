-- ============================================================================
-- Migration 008: Add explicit WHERE clauses to Admin Reset RPCs (pg_safeupdate)
-- ============================================================================
-- Supabase enables pg_safeupdate which raises SQLSTATE 21000 on DELETE/UPDATE
-- without a WHERE clause. This migration updates both reset RPCs accordingly.

CREATE OR REPLACE FUNCTION public.admin_reset_draw_results(
  p_event_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_deleted_winners integer := 0;
  v_deleted_sessions integer := 0;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN: เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถรีเซ็ตผลการสุ่มได้';
  END IF;

  IF p_event_id IS NOT NULL THEN
    DELETE FROM public.draw_winners WHERE event_id = p_event_id;
    GET DIAGNOSTICS v_deleted_winners = ROW_COUNT;

    DELETE FROM public.draw_sessions WHERE event_id = p_event_id;
    GET DIAGNOSTICS v_deleted_sessions = ROW_COUNT;

    UPDATE public.participants
    SET is_eligible = true
    WHERE event_id = p_event_id AND attendance_status <> 'disqualified';

    UPDATE public.prize_items
    SET remaining_quantity = quantity, status = 'available'
    WHERE event_id = p_event_id AND status <> 'disabled';
  ELSE
    DELETE FROM public.draw_winners WHERE id IS NOT NULL;
    GET DIAGNOSTICS v_deleted_winners = ROW_COUNT;

    DELETE FROM public.draw_sessions WHERE id IS NOT NULL;
    GET DIAGNOSTICS v_deleted_sessions = ROW_COUNT;

    UPDATE public.participants
    SET is_eligible = true
    WHERE id IS NOT NULL AND attendance_status <> 'disqualified';

    UPDATE public.prize_items
    SET remaining_quantity = quantity, status = 'available'
    WHERE id IS NOT NULL AND status <> 'disabled';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor_id,
    'RESET_DRAW_RESULTS',
    'system',
    p_event_id,
    jsonb_build_object(
      'scope', CASE WHEN p_event_id IS NULL THEN 'all_events' ELSE 'single_event' END,
      'deleted_sessions', v_deleted_sessions,
      'deleted_winners', v_deleted_winners
    )
  );

  RETURN jsonb_build_object(
    'deleted_sessions', v_deleted_sessions,
    'deleted_winners', v_deleted_winners
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reset_all_data(
  p_confirm_phrase text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_events_deleted integer := 0;
  v_participants_deleted integer := 0;
  v_sessions_deleted integer := 0;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN: เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถรีเซ็ตข้อมูลทั้งหมดได้';
  END IF;

  IF coalesce(btrim(p_confirm_phrase), '') <> 'RESET' THEN
    RAISE EXCEPTION 'CONFIRM_REQUIRED: กรุณาพิมพ์คำว่า RESET เพื่อยืนยันการล้างข้อมูลทั้งหมด';
  END IF;

  DELETE FROM public.draw_winners WHERE id IS NOT NULL;

  DELETE FROM public.draw_sessions WHERE id IS NOT NULL;
  GET DIAGNOSTICS v_sessions_deleted = ROW_COUNT;

  DELETE FROM public.prize_items WHERE id IS NOT NULL;
  DELETE FROM public.prize_categories WHERE id IS NOT NULL;

  DELETE FROM public.participants WHERE id IS NOT NULL;
  GET DIAGNOSTICS v_participants_deleted = ROW_COUNT;

  DELETE FROM public.event_staff WHERE event_id IS NOT NULL;

  DELETE FROM public.events WHERE id IS NOT NULL;
  GET DIAGNOSTICS v_events_deleted = ROW_COUNT;

  DELETE FROM public.audit_logs WHERE id IS NOT NULL;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, details)
  VALUES (
    v_actor_id,
    'SYSTEM_FULL_RESET',
    'system',
    jsonb_build_object(
      'events_deleted', v_events_deleted,
      'participants_deleted', v_participants_deleted,
      'sessions_deleted', v_sessions_deleted
    )
  );

  RETURN jsonb_build_object(
    'events_deleted', v_events_deleted,
    'participants_deleted', v_participants_deleted,
    'sessions_deleted', v_sessions_deleted
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
