-- ============================================================================
-- Migration 002: RLS Policies, Auth Triggers & Atomic Cryptographic Draw RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Auth profile creation trigger & privilege escalation guard
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, is_active)
  VALUES (
    NEW.id,
    NEW.email,
    coalesce(NEW.raw_user_meta_data->>'full_name', split_part(coalesce(NEW.email, ''), '@', 1)),
    'viewer', -- Always default to least-privileged role
    true
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Role helper functions (SECURITY DEFINER to avoid recursive RLS lookups)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(public.current_user_role() = 'admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(public.current_user_role() = 'staff', false);
$$;

CREATE OR REPLACE FUNCTION public.is_authenticated_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_event(p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_admin()
    OR (
      public.is_staff()
      AND (
        EXISTS (
          SELECT 1 FROM public.event_staff es
          WHERE es.event_id = p_event_id AND es.user_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.events e
          WHERE e.id = p_event_id AND e.created_by = auth.uid()
        )
      )
    );
$$;

-- Guard: prevent non-admin users from altering their own role or is_active flag
CREATE OR REPLACE FUNCTION public.prevent_self_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'PERMISSION_DENIED: เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขบทบาทหรือสถานะบัญชีได้';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_self_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_self_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_role_escalation();

-- ----------------------------------------------------------------------------
-- 2. Enable Row Level Security on ALL tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prize_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draw_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draw_winners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. RLS Policies
-- ----------------------------------------------------------------------------

-- profiles
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin() OR public.is_authenticated_active());

DROP POLICY IF EXISTS "profiles_update_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_self_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- events
DROP POLICY IF EXISTS "events_select_authenticated" ON public.events;
CREATE POLICY "events_select_authenticated" ON public.events
  FOR SELECT TO authenticated
  USING (public.is_authenticated_active());

DROP POLICY IF EXISTS "events_insert_admin_or_staff" ON public.events;
CREATE POLICY "events_insert_admin_or_staff" ON public.events
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR (public.is_staff() AND created_by = auth.uid()));

DROP POLICY IF EXISTS "events_update_manager" ON public.events;
CREATE POLICY "events_update_manager" ON public.events
  FOR UPDATE TO authenticated
  USING (public.can_manage_event(id))
  WITH CHECK (public.can_manage_event(id));

DROP POLICY IF EXISTS "events_delete_admin" ON public.events;
CREATE POLICY "events_delete_admin" ON public.events
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- event_staff
DROP POLICY IF EXISTS "event_staff_select_authenticated" ON public.event_staff;
CREATE POLICY "event_staff_select_authenticated" ON public.event_staff
  FOR SELECT TO authenticated
  USING (public.is_admin() OR user_id = auth.uid());

DROP POLICY IF EXISTS "event_staff_manage_admin" ON public.event_staff;
CREATE POLICY "event_staff_manage_admin" ON public.event_staff
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- participants
DROP POLICY IF EXISTS "participants_select_authenticated" ON public.participants;
CREATE POLICY "participants_select_authenticated" ON public.participants
  FOR SELECT TO authenticated
  USING (public.is_authenticated_active());

DROP POLICY IF EXISTS "participants_insert_manager" ON public.participants;
CREATE POLICY "participants_insert_manager" ON public.participants
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_event(event_id));

DROP POLICY IF EXISTS "participants_update_manager" ON public.participants;
CREATE POLICY "participants_update_manager" ON public.participants
  FOR UPDATE TO authenticated
  USING (public.can_manage_event(event_id))
  WITH CHECK (public.can_manage_event(event_id));

DROP POLICY IF EXISTS "participants_delete_manager" ON public.participants;
CREATE POLICY "participants_delete_manager" ON public.participants
  FOR DELETE TO authenticated
  USING (public.can_manage_event(event_id));

-- prize_categories
DROP POLICY IF EXISTS "prize_categories_select_authenticated" ON public.prize_categories;
CREATE POLICY "prize_categories_select_authenticated" ON public.prize_categories
  FOR SELECT TO authenticated
  USING (public.is_authenticated_active());

DROP POLICY IF EXISTS "prize_categories_insert_manager" ON public.prize_categories;
CREATE POLICY "prize_categories_insert_manager" ON public.prize_categories
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_event(event_id));

DROP POLICY IF EXISTS "prize_categories_update_manager" ON public.prize_categories;
CREATE POLICY "prize_categories_update_manager" ON public.prize_categories
  FOR UPDATE TO authenticated
  USING (public.can_manage_event(event_id))
  WITH CHECK (public.can_manage_event(event_id));

DROP POLICY IF EXISTS "prize_categories_delete_manager" ON public.prize_categories;
CREATE POLICY "prize_categories_delete_manager" ON public.prize_categories
  FOR DELETE TO authenticated
  USING (public.can_manage_event(event_id));

-- draw_sessions (Direct INSERT/UPDATE/DELETE blocked for clients; MUST go through atomic RPCs)
DROP POLICY IF EXISTS "draw_sessions_select_authenticated" ON public.draw_sessions;
CREATE POLICY "draw_sessions_select_authenticated" ON public.draw_sessions
  FOR SELECT TO authenticated
  USING (public.is_authenticated_active());

-- draw_winners (Direct INSERT/UPDATE/DELETE blocked for clients; MUST go through atomic RPCs)
DROP POLICY IF EXISTS "draw_winners_select_authenticated" ON public.draw_winners;
CREATE POLICY "draw_winners_select_authenticated" ON public.draw_winners
  FOR SELECT TO authenticated
  USING (public.is_authenticated_active());

-- audit_logs (Read-only for authenticated; inserts via RPCs or authenticated audit helper)
DROP POLICY IF EXISTS "audit_logs_select_authenticated" ON public.audit_logs;
CREATE POLICY "audit_logs_select_authenticated" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin() OR actor_id = auth.uid());

DROP POLICY IF EXISTS "audit_logs_insert_authenticated" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_authenticated" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_authenticated_active() AND actor_id = auth.uid());

-- system_settings
DROP POLICY IF EXISTS "system_settings_select_authenticated" ON public.system_settings;
CREATE POLICY "system_settings_select_authenticated" ON public.system_settings
  FOR SELECT TO authenticated
  USING (public.is_authenticated_active());

DROP POLICY IF EXISTS "system_settings_manage_admin" ON public.system_settings;
CREATE POLICY "system_settings_manage_admin" ON public.system_settings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. Eligible Participant Count RPC (Exact same rules as execute_lucky_draw)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_eligible_participants_count(
  p_event_id uuid,
  p_prize_category_id uuid
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_category public.prize_categories%ROWTYPE;
  v_departments text[];
  v_require_checked_in boolean := false;
  v_count integer := 0;
BEGIN
  IF NOT public.is_authenticated_active() THEN
    RAISE EXCEPTION 'UNAUTHORIZED: กรุณาเข้าสู่ระบบ';
  END IF;

  SELECT * INTO v_category
  FROM public.prize_categories
  WHERE id = p_prize_category_id AND event_id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CATEGORY_NOT_FOUND: ไม่พบประเภทรางวัลในกิจกรรมนี้';
  END IF;

  v_require_checked_in := coalesce((v_category.eligibility_filter->>'require_checked_in')::boolean, false);

  IF jsonb_typeof(v_category.eligibility_filter->'departments') = 'array'
     AND jsonb_array_length(v_category.eligibility_filter->'departments') > 0 THEN
    SELECT array_agg(elem)
    INTO v_departments
    FROM jsonb_array_elements_text(v_category.eligibility_filter->'departments') AS elem;
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.participants p
  WHERE p.event_id = p_event_id
    AND p.is_eligible = true
    AND p.attendance_status <> 'disqualified'
    AND (NOT v_require_checked_in OR p.attendance_status = 'checked_in')
    AND (v_departments IS NULL OR p.department = ANY(v_departments))
    AND (
      CASE v_category.repeat_policy
        WHEN 'once_per_event' THEN NOT EXISTS (
          SELECT 1 FROM public.draw_winners dw
          WHERE dw.event_id = p_event_id
            AND dw.participant_id = p.id
            AND dw.is_active = true
        )
        WHEN 'once_per_category' THEN NOT EXISTS (
          SELECT 1 FROM public.draw_winners dw
          WHERE dw.prize_category_id = p_prize_category_id
            AND dw.participant_id = p.id
            AND dw.is_active = true
        )
        WHEN 'allow_repeat' THEN (
          SELECT count(*) FROM public.draw_winners dw
          WHERE dw.event_id = p_event_id
            AND dw.participant_id = p.id
            AND dw.is_active = true
        ) < v_category.max_wins_per_participant
        ELSE false
      END
    );

  RETURN v_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Atomic Cryptographically Secure Lucky Draw RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.execute_lucky_draw(
  p_event_id uuid,
  p_prize_category_id uuid,
  p_draw_count integer DEFAULT NULL,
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
  v_target_count integer;
  v_departments text[];
  v_require_checked_in boolean := false;
  v_eligible_ids uuid[];
  v_eligible_count integer;
  v_session_id uuid;
  v_drawn_at timestamptz := now();
  v_nonce text;
  v_commitment_hash text;
  v_rules_snapshot jsonb;
  v_winners_json jsonb;
  v_winner_rec record;
  v_rank integer := 0;
BEGIN
  -- 1. Verify authentication & role permission
  IF v_actor_id IS NULL OR NOT public.is_authenticated_active() THEN
    RAISE EXCEPTION 'UNAUTHORIZED: กรุณาเข้าสู่ระบบก่อนดำเนินการสุ่ม';
  END IF;

  IF NOT public.can_manage_event(p_event_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: คุณไม่มีสิทธิ์ดำเนินการสุ่มสำหรับกิจกรรมนี้';
  END IF;

  -- 2. Acquire transaction-scoped advisory lock per event to prevent race conditions
  PERFORM pg_advisory_xact_lock(hashtext('lucky_draw_event:' || p_event_id::text));

  -- 3. Re-verify event status
  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND: ไม่พบกิจกรรมที่ระบุ';
  END IF;

  IF v_event.status <> 'active' THEN
    RAISE EXCEPTION 'EVENT_NOT_ACTIVE: กิจกรรมต้องอยู่ในสถานะกำลังดำเนินการ (Active) จึงจะสุ่มรางวัลได้';
  END IF;

  -- 4. Re-verify prize category
  SELECT * INTO v_category
  FROM public.prize_categories
  WHERE id = p_prize_category_id AND event_id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CATEGORY_NOT_FOUND: ไม่พบประเภทรางวัลในกิจกรรมนี้';
  END IF;

  IF v_category.status <> 'open' THEN
    RAISE EXCEPTION 'CATEGORY_CLOSED: ประเภทรางวัลนี้ถูกปิดการจับรางวัลแล้ว';
  END IF;

  v_target_count := coalesce(p_draw_count, v_category.winner_count);
  IF v_target_count IS NULL OR v_target_count <= 0 THEN
    RAISE EXCEPTION 'INVALID_DRAW_COUNT: จำนวนผู้ได้รับรางวัลต้องมากกว่า 0';
  END IF;

  -- 5. Extract eligibility filter
  v_require_checked_in := coalesce((v_category.eligibility_filter->>'require_checked_in')::boolean, false);

  IF jsonb_typeof(v_category.eligibility_filter->'departments') = 'array'
     AND jsonb_array_length(v_category.eligibility_filter->'departments') > 0 THEN
    SELECT array_agg(elem)
    INTO v_departments
    FROM jsonb_array_elements_text(v_category.eligibility_filter->'departments') AS elem;
  END IF;

  -- 6. Collect eligible participants from DB at draw time (ordered deterministically for commitment hash)
  SELECT array_agg(p.id ORDER BY p.id)
  INTO v_eligible_ids
  FROM public.participants p
  WHERE p.event_id = p_event_id
    AND p.is_eligible = true
    AND p.attendance_status <> 'disqualified'
    AND (NOT v_require_checked_in OR p.attendance_status = 'checked_in')
    AND (v_departments IS NULL OR p.department = ANY(v_departments))
    AND (
      CASE v_category.repeat_policy
        WHEN 'once_per_event' THEN NOT EXISTS (
          SELECT 1 FROM public.draw_winners dw
          WHERE dw.event_id = p_event_id
            AND dw.participant_id = p.id
            AND dw.is_active = true
        )
        WHEN 'once_per_category' THEN NOT EXISTS (
          SELECT 1 FROM public.draw_winners dw
          WHERE dw.prize_category_id = p_prize_category_id
            AND dw.participant_id = p.id
            AND dw.is_active = true
        )
        WHEN 'allow_repeat' THEN (
          SELECT count(*) FROM public.draw_winners dw
          WHERE dw.event_id = p_event_id
            AND dw.participant_id = p.id
            AND dw.is_active = true
        ) < v_category.max_wins_per_participant
        ELSE false
      END
    );

  v_eligible_count := coalesce(array_length(v_eligible_ids, 1), 0);

  IF v_eligible_count = 0 THEN
    RAISE EXCEPTION 'NO_ELIGIBLE_PARTICIPANTS: ไม่มีผู้เข้าร่วมที่มีสิทธิ์ลุ้นรางวัลในเงื่อนไขนี้';
  END IF;

  IF v_eligible_count < v_target_count THEN
    RAISE EXCEPTION 'INSUFFICIENT_ELIGIBLE_PARTICIPANTS: จำนวนผู้มีสิทธิ์คงเหลือ (% คน) น้อยกว่าจำนวนที่ต้องการสุ่ม (% คน)',
      v_eligible_count, v_target_count;
  END IF;

  -- 7. Generate CSPRNG commitment hash & rules snapshot
  v_nonce := encode(extensions.gen_random_bytes(16), 'hex');
  v_commitment_hash := encode(
    extensions.digest(
      p_event_id::text || '|' || p_prize_category_id::text || '|' ||
      v_drawn_at::text || '|' || v_nonce || '|' || array_to_string(v_eligible_ids, ','),
      'sha256'
    ),
    'hex'
  );

  v_rules_snapshot := jsonb_build_object(
    'category_name', v_category.name,
    'repeat_policy', v_category.repeat_policy,
    'max_wins_per_participant', v_category.max_wins_per_participant,
    'eligibility_filter', v_category.eligibility_filter,
    'requested_winner_count', v_target_count,
    'rng_source', 'pgcrypto:gen_random_bytes'
  );

  -- 8. Insert draw_session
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
    p_prize_category_id,
    v_actor_id,
    v_eligible_count,
    v_target_count,
    'completed',
    v_rules_snapshot,
    v_commitment_hash,
    coalesce(p_note, ''),
    v_drawn_at
  )
  RETURNING id INTO v_session_id;

  -- 9. Cryptographically secure selection using pgcrypto gen_random_bytes(16)
  FOR v_winner_rec IN
    SELECT pid
    FROM unnest(v_eligible_ids) AS pid
    ORDER BY extensions.gen_random_bytes(16)
    LIMIT v_target_count
  LOOP
    v_rank := v_rank + 1;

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
      p_prize_category_id,
      v_winner_rec.pid,
      v_rank,
      true
    );

    -- Disqualify participant globally in this event when repeat_policy is once_per_event
    IF v_category.repeat_policy = 'once_per_event' THEN
      UPDATE public.participants
      SET is_eligible = false
      WHERE id = v_winner_rec.pid;
    END IF;
  END LOOP;

  -- 10. Collect winners payload
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'draw_winner_id', dw.id,
      'draw_rank', dw.draw_rank,
      'participant_id', p.id,
      'participant_code', p.participant_code,
      'full_name', p.full_name,
      'department', p.department,
      'email', p.email,
      'phone', p.phone
    ) ORDER BY dw.draw_rank
  ), '[]'::jsonb)
  INTO v_winners_json
  FROM public.draw_winners dw
  JOIN public.participants p ON p.id = dw.participant_id
  WHERE dw.draw_session_id = v_session_id;

  -- 11. Write audit log
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor_id,
    'DRAW_EXECUTED',
    'draw_session',
    v_session_id,
    jsonb_build_object(
      'event_id', p_event_id,
      'prize_category_id', p_prize_category_id,
      'eligible_count', v_eligible_count,
      'winner_count', v_target_count,
      'commitment_hash', v_commitment_hash
    )
  );

  RETURN jsonb_build_object(
    'session_id', v_session_id,
    'event_id', p_event_id,
    'prize_category_id', p_prize_category_id,
    'eligible_count', v_eligible_count,
    'winner_count', v_target_count,
    'drawn_at', v_drawn_at,
    'commitment_hash', v_commitment_hash,
    'rules_snapshot', v_rules_snapshot,
    'winners', v_winners_json
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Admin-Only Cancel Draw Session RPC (Preserves history + Audit Log)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_draw_session(
  p_session_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_session public.draw_sessions%ROWTYPE;
  v_affected_ids uuid[];
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN: เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถยกเลิกผลการสุ่มได้';
  END IF;

  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RAISE EXCEPTION 'REASON_REQUIRED: กรุณาระบุเหตุผลในการยกเลิกผลการสุ่ม';
  END IF;

  SELECT * INTO v_session
  FROM public.draw_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND: ไม่พบประวัติการสุ่มที่ระบุ';
  END IF;

  IF v_session.status = 'cancelled' THEN
    RAISE EXCEPTION 'ALREADY_CANCELLED: ผลการสุ่มรอบนี้ถูกยกเลิกไปแล้ว';
  END IF;

  -- Lock event to prevent concurrent draws while restoring eligibility
  PERFORM pg_advisory_xact_lock(hashtext('lucky_draw_event:' || v_session.event_id::text));

  -- Mark session as cancelled (never delete)
  UPDATE public.draw_sessions
  SET
    status = 'cancelled',
    cancelled_at = now(),
    cancelled_by = v_actor_id,
    cancellation_reason = btrim(p_reason)
  WHERE id = p_session_id;

  -- Deactivate draw_winners for this session
  SELECT array_agg(participant_id)
  INTO v_affected_ids
  FROM public.draw_winners
  WHERE draw_session_id = p_session_id;

  UPDATE public.draw_winners
  SET is_active = false
  WHERE draw_session_id = p_session_id;

  -- Restore eligibility for affected participants if they have no other active once_per_event wins
  IF v_affected_ids IS NOT NULL THEN
    UPDATE public.participants p
    SET is_eligible = true
    WHERE p.id = ANY(v_affected_ids)
      AND p.attendance_status <> 'disqualified'
      AND NOT EXISTS (
        SELECT 1
        FROM public.draw_winners dw
        JOIN public.prize_categories pc ON pc.id = dw.prize_category_id
        WHERE dw.participant_id = p.id
          AND dw.event_id = v_session.event_id
          AND dw.is_active = true
          AND pc.repeat_policy = 'once_per_event'
      );
  END IF;

  -- Write audit log
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor_id,
    'DRAW_CANCELLED',
    'draw_session',
    p_session_id,
    jsonb_build_object(
      'event_id', v_session.event_id,
      'prize_category_id', v_session.prize_category_id,
      'reason', btrim(p_reason),
      'restored_participant_count', coalesce(array_length(v_affected_ids, 1), 0)
    )
  );

  RETURN jsonb_build_object(
    'session_id', p_session_id,
    'status', 'cancelled',
    'cancelled_at', now(),
    'reason', btrim(p_reason)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Admin-Only Update User Role RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_user_role(
  p_user_id uuid,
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
    RAISE EXCEPTION 'FORBIDDEN: เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขบทบาทผู้ใช้ได้';
  END IF;

  IF p_new_role NOT IN ('admin', 'staff', 'viewer') THEN
    RAISE EXCEPTION 'INVALID_ROLE: บทบาทต้องเป็น admin, staff หรือ viewer เท่านั้น';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USER_NOT_FOUND: ไม่พบผู้ใช้งานที่ระบุ';
  END IF;

  -- Prevent removing or deactivating the last active admin
  IF v_target.role = 'admin' AND (p_new_role <> 'admin' OR p_is_active = false) THEN
    SELECT count(*) INTO v_admin_count
    FROM public.profiles
    WHERE role = 'admin' AND is_active = true AND id <> p_user_id;

    IF v_admin_count = 0 THEN
      RAISE EXCEPTION 'LAST_ADMIN: ไม่สามารถลดสิทธิ์หรือปิดการใช้งานผู้ดูแลระบบคนสุดท้ายได้';
    END IF;
  END IF;

  UPDATE public.profiles
  SET role = p_new_role, is_active = p_is_active
  WHERE id = p_user_id
  RETURNING * INTO v_updated;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor_id,
    'USER_ROLE_UPDATED',
    'profile',
    p_user_id,
    jsonb_build_object(
      'previous_role', v_target.role,
      'new_role', p_new_role,
      'previous_active', v_target.is_active,
      'new_active', p_is_active
    )
  );

  RETURN v_updated;
END;
$$;

-- Grant execute permissions to authenticated role
GRANT EXECUTE ON FUNCTION public.get_eligible_participants_count(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.execute_lucky_draw(uuid, uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_draw_session(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user_role(uuid, text, boolean) TO authenticated;
