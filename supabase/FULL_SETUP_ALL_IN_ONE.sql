-- === 00001_create_initial_schema.sql ===
-- Create enums safely (idempotent)
DO $$ BEGIN CREATE TYPE public.user_role AS ENUM ('user', 'admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.farm_type AS ENUM ('rural', 'urban', 'both'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.growth_stage AS ENUM ('seedling', 'vegetative', 'flowering', 'harvest'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.order_status AS ENUM ('pending', 'confirmed', 'shipped', 'delivered'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.alert_type AS ENUM ('low_water', 'disease_detected', 'weather_warning', 'low_stock', 'maintenance_due'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Create profiles table
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  email text,
  gmail_id text,
  phone text,
  role user_role NOT NULL DEFAULT 'user',
  farm_type farm_type NOT NULL DEFAULT 'both',
  location text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create crops table
CREATE TABLE public.crops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  variety text,
  field_assigned text,
  planting_date date,
  expected_harvest_date date,
  actual_harvest_date date,
  growth_stage growth_stage DEFAULT 'seedling',
  expected_yield numeric,
  actual_yield numeric,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create livestock table
CREATE TABLE public.livestock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  animal_type text NOT NULL,
  breed text,
  count integer NOT NULL DEFAULT 1,
  date_acquired date,
  weight numeric,
  condition_notes text,
  last_vet_visit date,
  next_vaccination_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create inventory table
CREATE TABLE public.inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  item_name text NOT NULL,
  category text NOT NULL,
  quantity numeric NOT NULL DEFAULT 0,
  unit text NOT NULL,
  reorder_threshold numeric NOT NULL DEFAULT 10,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create equipment table
CREATE TABLE public.equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  equipment_type text NOT NULL,
  purchase_date date,
  last_maintenance_date date,
  next_maintenance_date date,
  condition text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create financial_records table
CREATE TABLE public.financial_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  record_type text NOT NULL CHECK (record_type IN ('income', 'expense')),
  amount numeric NOT NULL,
  category text NOT NULL,
  description text,
  record_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create products table
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  price numeric NOT NULL,
  quantity_available numeric NOT NULL DEFAULT 0,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create orders table
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  buyer_name text NOT NULL,
  buyer_contact text,
  quantity numeric NOT NULL,
  total_amount numeric NOT NULL,
  status order_status NOT NULL DEFAULT 'pending',
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('paid', 'unpaid')),
  order_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create alerts table
CREATE TABLE public.alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  alert_type alert_type NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Create farm_logs table
CREATE TABLE public.farm_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  activity_type text NOT NULL,
  description text NOT NULL,
  cost numeric DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create crop_plans table (urban)
CREATE TABLE public.crop_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  location text NOT NULL,
  season text NOT NULL,
  soil_type text NOT NULL,
  available_space numeric NOT NULL,
  recommended_crops jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Create irrigation_schedules table (urban)
CREATE TABLE public.irrigation_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plant_name text NOT NULL,
  zone text,
  watering_days text[] NOT NULL,
  watering_time time NOT NULL,
  daily_water_usage numeric DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create diagnoses table
CREATE TABLE public.diagnoses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plant_name text,
  symptoms text[],
  image_url text,
  diagnosis_result text,
  confidence_score numeric,
  treatment_suggestions text,
  diagnosis_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Create government_schemes table (static data)
CREATE TABLE public.government_schemes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_name text NOT NULL,
  scheme_type text NOT NULL CHECK (scheme_type IN ('subsidy', 'insurance', 'loan')),
  description text NOT NULL,
  eligibility text NOT NULL,
  application_deadline date,
  link text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Create crop_encyclopedia table (static data)
CREATE TABLE public.crop_encyclopedia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  image_url text,
  soil_type text NOT NULL,
  growing_season text NOT NULL,
  expected_yield text NOT NULL,
  recommended_fertilizers text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Create farm_mapping table
CREATE TABLE public.farm_mapping (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  grid_position text NOT NULL,
  crop_assigned text,
  crop_color text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id, grid_position)
);

-- Indexes for ownership & query performance
CREATE INDEX IF NOT EXISTS idx_crops_owner_id ON public.crops(owner_id);
CREATE INDEX IF NOT EXISTS idx_livestock_owner_id ON public.livestock(owner_id);
CREATE INDEX IF NOT EXISTS idx_inventory_owner_id ON public.inventory(owner_id);
CREATE INDEX IF NOT EXISTS idx_equipment_owner_id ON public.equipment(owner_id);
CREATE INDEX IF NOT EXISTS idx_financial_records_owner_id ON public.financial_records(owner_id);
CREATE INDEX IF NOT EXISTS idx_products_owner_id ON public.products(owner_id);
CREATE INDEX IF NOT EXISTS idx_orders_seller_id ON public.orders(seller_id);
CREATE INDEX IF NOT EXISTS idx_orders_product_id ON public.orders(product_id);
CREATE INDEX IF NOT EXISTS idx_alerts_user_id ON public.alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_farm_logs_owner_id ON public.farm_logs(owner_id);
CREATE INDEX IF NOT EXISTS idx_crop_plans_owner_id ON public.crop_plans(owner_id);
CREATE INDEX IF NOT EXISTS idx_irrigation_schedules_owner_id ON public.irrigation_schedules(owner_id);
CREATE INDEX IF NOT EXISTS idx_diagnoses_owner_id ON public.diagnoses(owner_id);
CREATE INDEX IF NOT EXISTS idx_farm_mapping_owner_id ON public.farm_mapping(owner_id);

-- Create storage bucket for plant images
INSERT INTO storage.buckets (id, name, public)
VALUES ('avdw5t0e8yrl_plant_images', 'avdw5t0e8yrl_plant_images', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for plant images
DROP POLICY IF EXISTS "Anyone can view plant images" ON storage.objects;
CREATE POLICY "Anyone can view plant images"
ON storage.objects FOR SELECT
USING (bucket_id = 'avdw5t0e8yrl_plant_images');

DROP POLICY IF EXISTS "Authenticated users can upload plant images" ON storage.objects;
CREATE POLICY "Authenticated users can upload plant images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'avdw5t0e8yrl_plant_images');

DROP POLICY IF EXISTS "Users can update their own plant images" ON storage.objects;
CREATE POLICY "Users can update their own plant images"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'avdw5t0e8yrl_plant_images' AND owner = (select auth.uid()))
WITH CHECK (bucket_id = 'avdw5t0e8yrl_plant_images' AND owner = (select auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own plant images" ON storage.objects;
CREATE POLICY "Users can delete their own plant images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'avdw5t0e8yrl_plant_images' AND owner = (select auth.uid()));

-- Create helper function to check admin role
CREATE OR REPLACE FUNCTION is_admin(uid uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = uid AND p.role = 'admin'::public.user_role
  );
$$;

-- Profiles RLS policies
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins have full access to profiles" ON profiles FOR ALL TO authenticated USING (is_admin((select auth.uid()))) WITH CHECK (is_admin((select auth.uid())));
CREATE POLICY "Users can view their own profile" ON profiles FOR SELECT TO authenticated USING ((select auth.uid()) = id);
CREATE POLICY "Users can insert their own profile" ON profiles FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);
CREATE POLICY "Users can update their own profile" ON profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id AND role IS NOT DISTINCT FROM (SELECT role FROM profiles WHERE id = (select auth.uid())));

-- Crops RLS policies
ALTER TABLE crops ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own crops" ON crops FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Livestock RLS policies
ALTER TABLE livestock ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own livestock" ON livestock FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Inventory RLS policies
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own inventory" ON inventory FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Equipment RLS policies
ALTER TABLE equipment ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own equipment" ON equipment FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Financial records RLS policies
ALTER TABLE financial_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own financial records" ON financial_records FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Products RLS policies
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view products" ON products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can manage their own products" ON products FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = owner_id);
CREATE POLICY "Users can update their own products" ON products FOR UPDATE TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);
CREATE POLICY "Users can delete their own products" ON products FOR DELETE TO authenticated USING ((select auth.uid()) = owner_id);

-- Orders RLS policies
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Sellers can manage their orders" ON orders FOR ALL TO authenticated USING ((select auth.uid()) = seller_id) WITH CHECK ((select auth.uid()) = seller_id);

-- Alerts RLS policies
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own alerts" ON alerts FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users can insert their own alerts" ON alerts FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can update their own alerts" ON alerts FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can delete their own alerts" ON alerts FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- Farm logs RLS policies
ALTER TABLE farm_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own farm logs" ON farm_logs FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Crop plans RLS policies
ALTER TABLE crop_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own crop plans" ON crop_plans FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Irrigation schedules RLS policies
ALTER TABLE irrigation_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own irrigation schedules" ON irrigation_schedules FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Diagnoses RLS policies
ALTER TABLE diagnoses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own diagnoses" ON diagnoses FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Government schemes RLS policies (read-only for all)
ALTER TABLE government_schemes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view government schemes" ON government_schemes FOR SELECT TO anon, authenticated USING (true);

-- Crop encyclopedia RLS policies (read-only for all)
ALTER TABLE crop_encyclopedia ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view crop encyclopedia" ON crop_encyclopedia FOR SELECT TO anon, authenticated USING (true);

-- Farm mapping RLS policies
ALTER TABLE farm_mapping ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own farm mapping" ON farm_mapping FOR ALL TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

-- Auto-sync users to profiles
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  user_count int;
  extracted_username text;
  meta_farm_type public.farm_type;
  meta_gmail_id text;
BEGIN
  SELECT COUNT(*) INTO user_count FROM public.profiles;

  extracted_username := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'username', ''),
    REPLACE(COALESCE(NEW.email, NEW.id::text), '@miaoda.com', '')
  );

  meta_farm_type := CASE
    WHEN (NEW.raw_user_meta_data->>'farm_type') IN ('rural', 'urban', 'both')
      THEN (NEW.raw_user_meta_data->>'farm_type')::public.farm_type
    ELSE 'both'::public.farm_type
  END;

  meta_gmail_id := NULLIF(NEW.raw_user_meta_data->>'gmail_id', '');

  INSERT INTO public.profiles (id, username, email, gmail_id, phone, role, farm_type)
  VALUES (
    NEW.id,
    extracted_username,
    NEW.email,
    meta_gmail_id,
    NEW.phone,
    CASE WHEN user_count = 0 THEN 'admin'::public.user_role ELSE 'user'::public.user_role END,
    meta_farm_type
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

DROP TRIGGER IF EXISTS on_auth_user_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_confirmed
  AFTER UPDATE ON auth.users
  FOR EACH ROW
  WHEN (OLD.confirmed_at IS NULL AND NEW.confirmed_at IS NOT NULL)
  EXECUTE FUNCTION handle_new_user();


-- === 00002_insert_seed_data.sql ===
-- Insert crop encyclopedia data (idempotent)
INSERT INTO crop_encyclopedia (name, image_url, soil_type, growing_season, expected_yield, recommended_fertilizers, description)
SELECT v.name, v.image_url, v.soil_type, v.growing_season, v.expected_yield, v.recommended_fertilizers, v.description
FROM (VALUES
  ('Wheat', 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=400', 'Loamy', 'Winter/Spring', '3-4 tons/hectare', 'NPK 20-20-20, Urea', 'Wheat is a staple cereal grain grown worldwide. Requires well-drained loamy soil and moderate rainfall.'),
  ('Rice', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400', 'Clay', 'Summer/Monsoon', '4-5 tons/hectare', 'NPK 15-15-15, Organic compost', 'Rice is a primary food crop requiring flooded fields and warm temperatures.'),
  ('Corn', 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?w=400', 'Sandy Loam', 'Spring/Summer', '8-10 tons/hectare', 'NPK 18-46-0, Potash', 'Corn thrives in warm weather with adequate moisture and well-drained soil.'),
  ('Tomato', 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400', 'Loamy', 'Spring/Summer', '50-60 tons/hectare', 'NPK 10-10-10, Calcium nitrate', 'Tomatoes require full sun, consistent watering, and support structures.'),
  ('Potato', 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=400', 'Sandy Loam', 'Spring/Fall', '20-25 tons/hectare', 'NPK 5-10-10, Sulfur', 'Potatoes grow best in cool weather with loose, well-drained soil.'),
  ('Lettuce', 'https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?w=400', 'Loamy', 'Spring/Fall', '15-20 tons/hectare', 'NPK 10-5-5, Fish emulsion', 'Lettuce is a cool-season crop ideal for urban gardens and small spaces.'),
  ('Carrot', 'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?w=400', 'Sandy', 'Spring/Fall', '30-40 tons/hectare', 'NPK 5-10-10, Bone meal', 'Carrots need deep, loose soil free of rocks for straight root development.'),
  ('Spinach', 'https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=400', 'Loamy', 'Spring/Fall', '10-15 tons/hectare', 'NPK 10-10-10, Compost', 'Spinach is a fast-growing leafy green rich in nutrients.'),
  ('Cucumber', 'https://images.unsplash.com/photo-1604977042946-1eecc30f269e?w=400', 'Loamy', 'Summer', '40-50 tons/hectare', 'NPK 10-10-10, Manure', 'Cucumbers require warm temperatures, full sun, and consistent moisture.'),
  ('Bell Pepper', 'https://images.unsplash.com/photo-1563565375-f3fdfdbefa83?w=400', 'Loamy', 'Summer', '25-30 tons/hectare', 'NPK 5-10-10, Calcium', 'Bell peppers need warm weather and well-drained soil with regular feeding.')
) AS v(name, image_url, soil_type, growing_season, expected_yield, recommended_fertilizers, description)
WHERE NOT EXISTS (SELECT 1 FROM crop_encyclopedia c WHERE c.name = v.name);

-- Insert government schemes data (idempotent)
INSERT INTO government_schemes (scheme_name, scheme_type, description, eligibility, application_deadline, link)
SELECT v.scheme_name, v.scheme_type, v.description, v.eligibility, v.application_deadline::date, v.link
FROM (VALUES
  ('National Agricultural Insurance Scheme', 'insurance', 'Comprehensive crop insurance covering yield losses due to natural calamities, pests, and diseases.', 'All farmers owning agricultural land', '2026-06-30', 'https://agriculture.gov/insurance'),
  ('Farm Mechanization Subsidy', 'subsidy', 'Financial assistance for purchasing tractors, harvesters, and other farm equipment.', 'Small and marginal farmers with landholding up to 5 hectares', '2026-08-15', 'https://agriculture.gov/mechanization'),
  ('Organic Farming Promotion Grant', 'subsidy', 'Grants for farmers transitioning to organic farming practices and certification.', 'Farmers committed to organic farming for minimum 3 years', '2026-07-20', 'https://agriculture.gov/organic'),
  ('Agricultural Credit Facility', 'loan', 'Low-interest loans for crop production, equipment purchase, and farm infrastructure development.', 'All registered farmers with valid land documents', '2026-12-31', 'https://agriculture.gov/credit'),
  ('Drip Irrigation Subsidy', 'subsidy', 'Financial support for installing drip irrigation systems to conserve water.', 'Farmers in water-scarce regions', '2026-09-30', 'https://agriculture.gov/irrigation'),
  ('Livestock Insurance Program', 'insurance', 'Insurance coverage for cattle, poultry, and other livestock against death and disease.', 'Farmers owning livestock', '2026-10-15', 'https://agriculture.gov/livestock-insurance'),
  ('Seed Subsidy Scheme', 'subsidy', 'Subsidized high-quality seeds for major crops to improve productivity.', 'All farmers', '2026-05-31', 'https://agriculture.gov/seeds'),
  ('Farm Storage Infrastructure Loan', 'loan', 'Loans for building warehouses and cold storage facilities.', 'Farmers and farmer cooperatives', '2026-11-30', 'https://agriculture.gov/storage'),
  ('Solar Pump Subsidy', 'subsidy', 'Financial assistance for installing solar-powered water pumps.', 'Farmers in areas with unreliable electricity', '2026-08-31', 'https://agriculture.gov/solar'),
  ('Crop Diversification Support', 'subsidy', 'Incentives for farmers diversifying from traditional crops to high-value crops.', 'Farmers willing to adopt new crops', '2026-07-15', 'https://agriculture.gov/diversification')
) AS v(scheme_name, scheme_type, description, eligibility, application_deadline, link)
WHERE NOT EXISTS (SELECT 1 FROM government_schemes g WHERE g.scheme_name = v.scheme_name);


-- === 00003_enable_realtime_and_storage.sql ===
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


-- === 00004_add_image_url_columns.sql ===
-- Add image_url columns to tables
ALTER TABLE crops ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE livestock ADD COLUMN IF NOT EXISTS image_url TEXT;

-- === 00005_insert_inventory_data.sql ===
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


-- === 00006_automation_triggers.sql ===
-- Automated PostgreSQL triggers & helper functions for SmartFarm

-- 1. Automatic updated_at timestamp maintenance
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl text;
  timestamp_tables text[] := ARRAY[
    'profiles',
    'crops',
    'livestock',
    'inventory',
    'equipment',
    'financial_records',
    'products',
    'orders',
    'farm_logs',
    'irrigation_schedules',
    'farm_mapping'
  ];
BEGIN
  FOREACH tbl IN ARRAY timestamp_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at_%I ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER set_updated_at_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()',
      tbl, tbl
    );
  END LOOP;
END $$;

-- 2. Automatic low-stock alert creation when inventory drops to or below threshold
CREATE OR REPLACE FUNCTION public.notify_low_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.quantity <= NEW.reorder_threshold THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.alerts
      WHERE user_id = NEW.owner_id
        AND alert_type = 'low_stock'
        AND title = ('Low stock: ' || NEW.item_name)
        AND is_read = false
    ) THEN
      INSERT INTO public.alerts (user_id, alert_type, title, message, is_read)
      VALUES (
        NEW.owner_id,
        'low_stock',
        'Low stock: ' || NEW.item_name,
        format('Only %s %s remaining (reorder threshold: %s).', NEW.quantity, NEW.unit, NEW.reorder_threshold),
        false
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_inventory_low_stock ON public.inventory;
CREATE TRIGGER trigger_inventory_low_stock
  AFTER INSERT OR UPDATE OF quantity, reorder_threshold ON public.inventory
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_low_stock();

-- 3. Automatic maintenance alert creation when equipment maintenance is due/overdue
CREATE OR REPLACE FUNCTION public.notify_equipment_maintenance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.next_maintenance_date IS NOT NULL AND NEW.next_maintenance_date <= (CURRENT_DATE + 14) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.alerts
      WHERE user_id = NEW.owner_id
        AND alert_type = 'maintenance_due'
        AND title LIKE ('%' || NEW.name || '%')
        AND is_read = false
    ) THEN
      INSERT INTO public.alerts (user_id, alert_type, title, message, is_read)
      VALUES (
        NEW.owner_id,
        'maintenance_due',
        'Maintenance due: ' || NEW.name,
        format('Scheduled service date: %s.', NEW.next_maintenance_date),
        false
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_equipment_maintenance_due ON public.equipment;
CREATE TRIGGER trigger_equipment_maintenance_due
  AFTER INSERT OR UPDATE OF next_maintenance_date ON public.equipment
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_equipment_maintenance();


-- === 00007_security_hardening.sql ===
-- Security hardening: restrict SECURITY DEFINER functions from public/anon RPC execution
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_low_stock() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_equipment_maintenance() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.seed_starter_inventory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_starter_inventory(uuid) TO authenticated;

