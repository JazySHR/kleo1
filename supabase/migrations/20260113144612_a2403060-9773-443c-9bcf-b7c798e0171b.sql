-- Create a trigger function to handle user role assignment on signup
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Insert the role from user metadata if provided
    IF NEW.raw_user_meta_data ->> 'role' IS NOT NULL THEN
        INSERT INTO public.user_roles (user_id, role)
        VALUES (NEW.id, (NEW.raw_user_meta_data ->> 'role')::app_role);
    END IF;
    RETURN NEW;
END;
$$;

-- Create trigger to automatically assign role on user creation
CREATE TRIGGER on_auth_user_created_role
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();