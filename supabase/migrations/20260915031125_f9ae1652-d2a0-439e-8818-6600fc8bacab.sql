REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.current_owner_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_employee_name() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_owner_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_employee_name() TO authenticated;