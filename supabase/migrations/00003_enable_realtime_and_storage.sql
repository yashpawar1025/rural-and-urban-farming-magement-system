-- Safely enable Realtime for all SmartFarm tables
DO $$
DECLARE
  tbl text;
  realtime_tables text[] := ARRAY[
    'crops',
    'orders',
    'alerts',
    'livestock',
    'products',
    'inventory',
    'financial_records',
    'farm_logs',
    'equipment',
    'diagnoses',
    'crop_plans',
    'irrigation_schedules',
    'farm_mapping'
  ];
BEGIN
  FOREACH tbl IN ARRAY realtime_tables LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

-- Create storage bucket for images (idempotent)
INSERT INTO storage.buckets (id, name, public)
VALUES ('app-avdw5t0e8yrl-images', 'app-avdw5t0e8yrl-images', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for image uploads (idempotent, using TO authenticated & owner check)
DROP POLICY IF EXISTS "Anyone can view images" ON storage.objects;
CREATE POLICY "Anyone can view images"
ON storage.objects FOR SELECT
USING (bucket_id = 'app-avdw5t0e8yrl-images');

DROP POLICY IF EXISTS "Authenticated users can upload images" ON storage.objects;
CREATE POLICY "Authenticated users can upload images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'app-avdw5t0e8yrl-images');

DROP POLICY IF EXISTS "Users can update their own images" ON storage.objects;
CREATE POLICY "Users can update their own images"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'app-avdw5t0e8yrl-images' AND owner = (select auth.uid()))
WITH CHECK (bucket_id = 'app-avdw5t0e8yrl-images' AND owner = (select auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own images" ON storage.objects;
CREATE POLICY "Users can delete their own images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'app-avdw5t0e8yrl-images' AND owner = (select auth.uid()));
