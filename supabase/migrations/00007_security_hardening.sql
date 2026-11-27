-- Security hardening: restrict SECURITY DEFINER functions from public/anon RPC execution
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_low_stock() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_equipment_maintenance() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.seed_starter_inventory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_starter_inventory(uuid) TO authenticated;
