ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS salt_equivalent_g numeric(6, 2)
  CHECK (salt_equivalent_g >= 0);
