-- ============================================================================
-- Migration 009: Set default animationDurationMs = 1000 and enableSoundEffect = true
-- ============================================================================

UPDATE public.system_settings
SET value = value || '{"animationDurationMs": 1000, "enableSoundEffect": true}'::jsonb
WHERE key = 'draw_defaults';
