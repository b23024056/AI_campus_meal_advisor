ALTER TABLE public.meal_logs
  ALTER COLUMN menu_item_id DROP NOT NULL,
  ADD COLUMN manual_food jsonb,
  ADD CONSTRAINT meal_logs_food_source CHECK (
    (menu_item_id IS NOT NULL AND manual_food IS NULL)
    OR (
      menu_item_id IS NULL AND manual_food IS NOT NULL
      AND jsonb_typeof(manual_food) = 'object'
      AND manual_food ?& ARRAY['name', 'calories', 'protein_g', 'fat_g', 'carbs_g']
      AND jsonb_typeof(manual_food->'name') = 'string'
      AND length(btrim(manual_food->>'name')) BETWEEN 1 AND 100
      AND jsonb_typeof(manual_food->'calories') = 'number' AND (manual_food->>'calories')::numeric >= 0
      AND jsonb_typeof(manual_food->'protein_g') = 'number' AND (manual_food->>'protein_g')::numeric >= 0
      AND jsonb_typeof(manual_food->'fat_g') = 'number' AND (manual_food->>'fat_g')::numeric >= 0
      AND jsonb_typeof(manual_food->'carbs_g') = 'number' AND (manual_food->>'carbs_g')::numeric >= 0
      AND CASE WHEN manual_food->>'salt_equivalent_g' IS NULL THEN true
        ELSE jsonb_typeof(manual_food->'salt_equivalent_g') = 'number'
          AND (manual_food->>'salt_equivalent_g')::numeric >= 0 END
    )
  );
