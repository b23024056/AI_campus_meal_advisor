ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS nutrition_reference_sex text
  CHECK (nutrition_reference_sex IN ('male', 'female'));
