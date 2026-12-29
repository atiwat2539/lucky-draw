-- ============================================================================
-- Migration 003: Backfill missing profiles for existing auth.users
-- ============================================================================
-- Ensures any auth.users created before Migration 002 have a matching row
-- in public.profiles (defaults safely to 'viewer').

INSERT INTO public.profiles (id, email, full_name, role, is_active)
SELECT
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data->>'full_name', split_part(coalesce(u.email, ''), '@', 1)),
  'viewer',
  true
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;
