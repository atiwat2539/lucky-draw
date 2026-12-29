-- ============================================================================
-- Migration 006: Gift Items (prize_items) inside each Prize Category
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.prize_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  prize_category_id uuid NOT NULL REFERENCES public.prize_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text DEFAULT '',
  item_value text DEFAULT '',
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  remaining_quantity integer NOT NULL DEFAULT 1 CHECK (remaining_quantity >= 0),
  icon text DEFAULT '🎁',
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'claimed', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prize_items_category ON public.prize_items(prize_category_id, created_at);
CREATE INDEX IF NOT EXISTS idx_prize_items_event ON public.prize_items(event_id);

DROP TRIGGER IF EXISTS trg_prize_items_updated_at ON public.prize_items;
CREATE TRIGGER trg_prize_items_updated_at BEFORE UPDATE ON public.prize_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable RLS
ALTER TABLE public.prize_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "prize_items_select_authenticated" ON public.prize_items;
CREATE POLICY "prize_items_select_authenticated" ON public.prize_items
  FOR SELECT TO authenticated
  USING (public.is_authenticated_active());

DROP POLICY IF EXISTS "prize_items_insert_manager" ON public.prize_items;
CREATE POLICY "prize_items_insert_manager" ON public.prize_items
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_event(event_id));

DROP POLICY IF EXISTS "prize_items_update_manager" ON public.prize_items;
CREATE POLICY "prize_items_update_manager" ON public.prize_items
  FOR UPDATE TO authenticated
  USING (public.can_manage_event(event_id))
  WITH CHECK (public.can_manage_event(event_id));

DROP POLICY IF EXISTS "prize_items_delete_manager" ON public.prize_items;
CREATE POLICY "prize_items_delete_manager" ON public.prize_items
  FOR DELETE TO authenticated
  USING (public.can_manage_event(event_id));

-- Explicit table grants for authenticated role
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prize_items TO authenticated;

-- Add to realtime publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.prize_items; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
