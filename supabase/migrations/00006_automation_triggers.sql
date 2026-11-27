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
