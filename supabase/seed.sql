-- ============================================================================
-- Seed Data for Testing (Synthetic / Non-Real Personal Data ONLY)
-- ============================================================================
-- Run AFTER 001_initial_schema.sql and 002_rls_and_functions.sql in a
-- Development Supabase project. Do NOT run in Production with real attendees.

DO $$
DECLARE
  v_event_id uuid;
  v_event2_id uuid;
BEGIN
  -- 1. Create sample Active Event
  INSERT INTO public.events (event_code, name, description, start_at, end_at, status, note)
  VALUES (
    'EVT-2026-NEWYEAR',
    'งานเลี้ยงปีใหม่และจับรางวัลประจำปี 2569',
    'กิจกรรมจับฉลากมอบของรางวัลสำหรับบุคลากรทุกหน่วยงาน (ข้อมูลทดสอบ)',
    now() - interval '1 day',
    now() + interval '7 days',
    'active',
    'ข้อมูลจำลองสำหรับทดสอบระบบ'
  )
  ON CONFLICT (event_code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_event_id;

  -- 2. Create sample Draft Event
  INSERT INTO public.events (event_code, name, description, start_at, end_at, status, note)
  VALUES (
    'EVT-2026-TECHDAY',
    'กิจกรรม Tech Innovation Day 2569',
    'สุ่มแจกของที่ระลึกสำหรับผู้ลงทะเบียนเข้าร่วมงานสัมมนา',
    now() + interval '14 days',
    now() + interval '15 days',
    'draft',
    'อยู่ระหว่างเตรียมรายชื่อ'
  )
  ON CONFLICT (event_code) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_event2_id;

  -- 3. Create sample Prize Categories for Active Event
  IF NOT EXISTS (SELECT 1 FROM public.prize_categories WHERE event_id = v_event_id) THEN
    INSERT INTO public.prize_categories (
      event_id, name, description, winner_count, draw_order, repeat_policy, max_wins_per_participant, eligibility_filter, status
    )
    VALUES
      (v_event_id, 'รางวัลที่ 1 ทองคำหนัก 1 บาท', 'รางวัลใหญ่ประจำปี สุ่มจากผู้มีสิทธิ์ทั้งหมด', 1, 1, 'once_per_event', 1, '{}'::jsonb, 'open'),
      (v_event_id, 'รางวัลที่ 2 แท็บเล็ตระดับโปร', 'สุ่มผู้โชคดีจำนวน 2 ท่าน', 2, 2, 'once_per_event', 1, '{}'::jsonb, 'open'),
      (v_event_id, 'รางวัลพิเศษ บัตรกำนัลช้อปปิ้ง 3,000 บาท', 'สุ่มผู้โชคดีจำนวน 3 ท่าน (ห้ามซ้ำเฉพาะหมวดนี้)', 3, 3, 'once_per_category', 2, '{}'::jsonb, 'open'),
      (v_event_id, 'รางวัลเฉพาะฝ่ายเทคโนโลยีสารสนเทศ', 'สุ่มเฉพาะผู้เข้าร่วมสังกัดฝ่ายเทคโนโลยีสารสนเทศ', 1, 4, 'once_per_event', 1, '{"departments": ["ฝ่ายเทคโนโลยีสารสนเทศ"]}'::jsonb, 'open'),
      (v_event_id, 'รางวัลปลอบใจ Gift Voucher 500 บาท', 'สุ่มครั้งละ 5 ท่าน', 5, 5, 'once_per_event', 1, '{}'::jsonb, 'open');
  END IF;

  -- 4. Insert 20 synthetic participants (fictional names & example.test emails)
  INSERT INTO public.participants (event_id, participant_code, full_name, department, email, phone, note, attendance_status, is_eligible)
  VALUES
    (v_event_id, 'DEMO-001', 'ทดสอบ ใจดี', 'ฝ่ายเทคโนโลยีสารสนเทศ', 'demo001@example.test', '080-000-0001', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-002', 'สมมติ รักเรียน', 'ฝ่ายเทคโนโลยีสารสนเทศ', 'demo002@example.test', '080-000-0002', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-003', 'ตัวอย่าง สุขสันต์', 'ฝ่ายทรัพยากรบุคคล', 'demo003@example.test', '080-000-0003', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-004', 'จำลอง พัฒนา', 'ฝ่ายทรัพยากรบุคคล', 'demo004@example.test', '080-000-0004', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-005', 'สาธิต มั่นคง', 'ฝ่ายบัญชีและการเงิน', 'demo005@example.test', '080-000-0005', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-006', 'สมหญิง ทดลอง', 'ฝ่ายบัญชีและการเงิน', 'demo006@example.test', '080-000-0006', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-007', 'สมชาย ตัวอย่าง', 'ฝ่ายการตลาด', 'demo007@example.test', '080-000-0007', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-008', 'มานะ จำลอง', 'ฝ่ายการตลาด', 'demo008@example.test', '080-000-0008', 'ข้อมูลทดสอบ', 'registered', true),
    (v_event_id, 'DEMO-009', 'มานี สาธิต', 'ฝ่ายปฏิบัติการ', 'demo009@example.test', '080-000-0009', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-010', 'ปิติ ทดสอบ', 'ฝ่ายปฏิบัติการ', 'demo010@example.test', '080-000-0010', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-011', 'ชูใจ สมมติ', 'ฝ่ายเทคโนโลยีสารสนเทศ', 'demo011@example.test', '080-000-0011', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-012', 'วีระ ตัวอย่าง', 'ฝ่ายเทคโนโลยีสารสนเทศ', 'demo012@example.test', '080-000-0012', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-013', 'สุดา จำลอง', 'ฝ่ายทรัพยากรบุคคล', 'demo013@example.test', '080-000-0013', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-014', 'ประยุทธ์ สาธิต', 'ฝ่ายบัญชีและการเงิน', 'demo014@example.test', '080-000-0014', 'ข้อมูลทดสอบ', 'registered', true),
    (v_event_id, 'DEMO-015', 'กานดา ทดสอบ', 'ฝ่ายการตลาด', 'demo015@example.test', '080-000-0015', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-016', 'ณัฐพล สมมติ', 'ฝ่ายปฏิบัติการ', 'demo016@example.test', '080-000-0016', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-017', 'พิมพ์ชนก ตัวอย่าง', 'ฝ่ายเทคโนโลยีสารสนเทศ', 'demo017@example.test', '080-000-0017', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-018', 'ธนากร จำลอง', 'ฝ่ายการตลาด', 'demo018@example.test', '080-000-0018', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-019', 'ศิริพร สาธิต', 'ฝ่ายปฏิบัติการ', 'demo019@example.test', '080-000-0019', 'ข้อมูลทดสอบ', 'checked_in', true),
    (v_event_id, 'DEMO-020', 'อนุชา ทดสอบ', 'ฝ่ายบัญชีและการเงิน', 'demo020@example.test', '080-000-0020', 'ข้อมูลทดสอบ', 'absent', false)
  ON CONFLICT DO NOTHING;
END $$;
