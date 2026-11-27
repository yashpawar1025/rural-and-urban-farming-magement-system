-- Safe starter inventory seeding helper (requires authenticated owner match)
CREATE OR REPLACE FUNCTION public.seed_starter_inventory(target_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  existing_count integer;
BEGIN
  IF (select auth.uid()) IS NULL OR target_user_id <> (select auth.uid()) THEN
    RAISE EXCEPTION 'Unauthorized inventory seed request';
  END IF;

  SELECT COUNT(*) INTO existing_count FROM public.inventory WHERE owner_id = target_user_id;
  IF existing_count > 0 THEN
    RETURN 0;
  END IF;

  INSERT INTO public.inventory (owner_id, item_name, category, quantity, unit, reorder_threshold) VALUES
    (target_user_id, 'Hybrid Tomato Seeds (F1)', 'Seeds', 25, 'kg', 50),
    (target_user_id, 'NPK 10-26-26 Fertilizer', 'Fertilizers', 150, 'kg', 100),
    (target_user_id, 'Urea (46% Nitrogen)', 'Fertilizers', 75, 'kg', 100),
    (target_user_id, 'Vermicompost', 'Fertilizers', 300, 'kg', 150),
    (target_user_id, 'Neem Oil (Bio-pesticide)', 'Pesticides', 35, 'liters', 40),
    (target_user_id, 'Drip Irrigation Tape', 'Irrigation', 250, 'meters', 200),
    (target_user_id, 'Pruning Shears', 'Tools', 10, 'units', 7),
    (target_user_id, 'Protective Gloves (Nitrile)', 'Safety', 500, 'pairs', 300);

  RETURN 8;
END;
$$;
