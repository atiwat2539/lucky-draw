-- ============================================================================
-- Migration 005: Mystery Prize Draw RPC & Enhanced User Permissions Management
-- ============================================================================

-- 1. Enhance prize_categories with optional prize value & festive icon
ALTER TABLE public.prize_categories
  ADD COLUMN IF NOT EXISTS prize_value text DEFAULT '',
  ADD COLUMN IF NOT EXISTS icon text DEFAULT '🎁';

-- 2. Cryptographically Secure Random Prize Draw RPC
-- Picks a random OPEN prize category for an active event using pgcrypto CSPRNG.
-- If p_participant_id is provided, atomically records draw_session + draw_winner.
CREATE OR REPLACE FUNCTION public.execute_random_prize_draw(
  p_event_id uuid,
  p_participant_id uuid DEFAULT NULL,
  p_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_event public.events%ROWTYPE;
  v_category public.prize_categories%ROWTYPE;
  v_participant public.participants%ROWTYPE;
  v_open_count integer;
  v_session_id uuid;
  v_drawn_at timestamptz := now();
  v_nonce text;
  v_commitment_hash text;
  v_rules_snapshot jsonb;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_authenticated_active() THEN
    RAISE EXCEPTION 'UNAUTHORIZED: กรุณาเข้าสู่ระบบก่อนดำเนินการสุ่ม';
  END IF;

  IF NOT public.can_manage_event(p_event_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: คุณไม่มีสิทธิ์ดำเนินการสุ่มสำหรับกิจกรรมนี้';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('lucky_draw_event:' || p_event_id::text));

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: ไม่พบกิจกรรมที่ระบุ';
  END IF;

  IF v_event.status <> 'active' THEN
    RAISE EXCEPTION 'EVENT_NOT_ACTIVE: กิจกรรมต้องอยู่ในสถานะกำลังดำเนินการ (Active) จึงจะสุ่มของรางวัลได้';
  END IF;

  SELECT count(*)::integer INTO v_open_count
  FROM public.prize_categories
  WHERE event_id = p_event_id AND status = 'open';

  IF v_open_count = 0 THEN
    RAISE EXCEPTION 'NO_OPEN_PRIZES: ไม่มีรายการของรางวัลที่เปิดให้สุ่มในกิจกรรมนี้';
  END IF;

  -- Pick 1 open prize category with CSPRNG
  SELECT * INTO v_category
  FROM public.prize_categories
  WHERE event_id = p_event_id AND status = 'open'
  ORDER BY extensions.gen_random_bytes(16)
  LIMIT 1;

  v_nonce := encode(extensions.gen_random_bytes(16), 'hex');
  v_commitment_hash := encode(
    extensions.digest(
      'prize_draw|' || p_event_id::text || '|' || v_category.id::text || '|' ||
      v_drawn_at::text || '|' || v_nonce,
      'sha256'
    ),
    'hex'
  );

  -- Mode A: Draw a mystery prize ONLY (no participant assigned yet)
  IF p_participant_id IS NULL THEN
    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      v_actor_id,
      'PRIZE_RANDOMIZED',
      'prize_category',
      v_category.id,
      jsonb_build_object(
        'event_id', p_event_id,
        'prize_name', v_category.name,
        'open_prize_count', v_open_count,
        'commitment_hash', v_commitment_hash
      )
    );

    RETURN jsonb_build_object(
      'mode', 'prize_only',
      'event_id', p_event_id,
      'open_prize_count', v_open_count,
      'drawn_at', v_drawn_at,
      'commitment_hash', v_commitment_hash,
      'prize', jsonb_build_object(
        'id', v_category.id,
        'name', v_category.name,
        'description', v_category.description,
        'prize_value', v_category.prize_value,
        'icon', coalesce(v_category.icon, '🎁'),
        'winner_count', v_category.winner_count,
        'repeat_policy', v_category.repeat_policy
      )
    );
  END IF;

  -- Mode B: Draw a mystery prize FOR a specific participant and record atomically
  SELECT * INTO v_participant
  FROM public.participants
  WHERE id = p_participant_id AND event_id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PARTICIPANT_NOT_FOUND: ไม่พบรายชื่อผู้เข้าร่วมในกิจกรรมนี้';
  END IF;

  IF NOT v_participant.is_eligible OR v_participant.attendance_status = 'disqualified' THEN
    RAISE EXCEPTION 'PARTICIPANT_NOT_ELIGIBLE: ผู้เข้าร่วมรายนี้ไม่มีสิทธิ์รับรางวัลในขณะนี้';
  END IF;

  v_rules_snapshot := jsonb_build_object(
    'draw_mode', 'mystery_prize_for_participant',
    'category_name', v_category.name,
    'repeat_policy', v_category.repeat_policy,
    'open_prize_count', v_open_count,
    'rng_source', 'pgcrypto:gen_random_bytes'
  );

  INSERT INTO public.draw_sessions (
    event_id,
    prize_category_id,
    drawn_by,
    eligible_count,
    winner_count,
    status,
    rules_snapshot,
    commitment_hash,
    note,
    drawn_at
  )
  VALUES (
    p_event_id,
    v_category.id,
    v_actor_id,
    v_open_count,
    1,
    'completed',
    v_rules_snapshot,
    v_commitment_hash,
    coalesce(p_note, 'สุ่มของรางวัล (Mystery Prize Draw)'),
    v_drawn_at
  )
  RETURNING id INTO v_session_id;

  INSERT INTO public.draw_winners (
    draw_session_id,
    event_id,
    prize_category_id,
    participant_id,
    draw_rank,
    is_active
  )
  VALUES (
    v_session_id,
    p_event_id,
    v_category.id,
    v_participant.id,
    1,
    true
  );

  IF v_category.repeat_policy = 'once_per_event' THEN
    UPDATE public.participants
    SET is_eligible = false
    WHERE id = v_participant.id;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor_id,
    'MYSTERY_PRIZE_AWARDED',
    'draw_session',
    v_session_id,
    jsonb_build_object(
      'event_id', p_event_id,
      'prize_category_id', v_category.id,
      'participant_id', v_participant.id,
      'commitment_hash', v_commitment_hash
    )
  );

  RETURN jsonb_build_object(
    'mode', 'prize_for_participant',
    'session_id', v_session_id,
    'event_id', p_event_id,
    'open_prize_count', v_open_count,
    'drawn_at', v_drawn_at,
    'commitment_hash', v_commitment_hash,
    'prize', jsonb_build_object(
      'id', v_category.id,
      'name', v_category.name,
      'description', v_category.description,
      'prize_value', v_category.prize_value,
      'icon', coalesce(v_category.icon, '🎁'),
      'winner_count', v_category.winner_count,
      'repeat_policy', v_category.repeat_policy
    ),
    'participant', jsonb_build_object(
      'id', v_participant.id,
      'participant_code', v_participant.participant_code,
      'full_name', v_participant.full_name,
      'department', v_participant.department
    )
  );
END;
$$;

-- 3. Admin-Only Update User Profile + Role + Active Status RPC
CREATE OR REPLACE FUNCTION public.admin_update_user_profile(
  p_user_id uuid,
  p_full_name text,
  p_new_role text,
  p_is_active boolean DEFAULT true
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_target public.profiles%ROWTYPE;
  v_admin_count integer;
  v_updated public.profiles%ROWTYPE;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN: เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขข้อมูลและสิทธิ์ผู้ใช้ได้';
  END IF;

  IF p_new_role NOT IN ('admin', 'staff', 'viewer') THEN
    RAISE EXCEPTION 'INVALID_ROLE: บทบาทต้องเป็น admin, staff หรือ viewer เท่านั้น';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USER_NOT_FOUND: ไม่พบผู้ใช้งานที่ระบุ';
  END IF;

  IF v_target.role = 'admin' AND (p_new_role <> 'admin' OR p_is_active = false) THEN
    SELECT count(*) INTO v_admin_count
    FROM public.profiles
    WHERE role = 'admin' AND is_active = true AND id <> p_user_id;

    IF v_admin_count = 0 THEN
      RAISE EXCEPTION 'LAST_ADMIN: ไม่สามารถลดสิทธิ์หรือปิดการใช้งานผู้ดูแลระบบคนสุดท้ายได้';
    END IF;
  END IF;

  UPDATE public.profiles
  SET
    full_name = coalesce(nullif(btrim(p_full_name), ''), full_name),
    role = p_new_role,
    is_active = p_is_active
  WHERE id = p_user_id
  RETURNING * INTO v_updated;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor_id,
    'USER_PERMISSION_UPDATED',
    'profile',
    p_user_id,
    jsonb_build_object(
      'full_name', v_updated.full_name,
      'previous_role', v_target.role,
      'new_role', p_new_role,
      'previous_active', v_target.is_active,
      'new_active', p_is_active
    )
  );

  RETURN v_updated;
END;
$$;

GRANT EXECUTE ON FUNCTION public.execute_random_prize_draw(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(uuid, text, text, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
