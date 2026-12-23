ALTER TABLE public.menu_items
  ALTER COLUMN protein_g DROP NOT NULL,
  ALTER COLUMN fat_g DROP NOT NULL,
  ALTER COLUMN carbs_g DROP NOT NULL,
  ALTER COLUMN protein_g TYPE numeric,
  ALTER COLUMN fat_g TYPE numeric,
  ALTER COLUMN salt_equivalent_g TYPE numeric,
  ADD COLUMN fat_min_g numeric,
  ADD COLUMN fat_max_g numeric,
  ADD COLUMN salt_min_g numeric,
  ADD COLUMN salt_max_g numeric;
