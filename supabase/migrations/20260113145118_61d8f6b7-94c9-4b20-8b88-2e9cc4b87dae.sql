-- 1) Make role assignment trigger safe and non-privileged
--    (never block signup if something is wrong, and never allow self-assigned admin)
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role_text text;
  v_role app_role;
BEGIN
  v_role_text := NEW.raw_user_meta_data ->> 'role';

  -- Nothing to do
  IF v_role_text IS NULL OR btrim(v_role_text) = '' THEN
    RETURN NEW;
  END IF;

  -- Prevent privileged role assignment via metadata
  IF v_role_text = 'admin' THEN
    RETURN NEW;
  END IF;

  -- Try to cast; if invalid, ignore (do not block signup)
  BEGIN
    v_role := v_role_text::app_role;
  EXCEPTION WHEN others THEN
    RETURN NEW;
  END;

  -- Insert role if not already present
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, v_role)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2) Replace the overly-permissive insert policy with a safer one
DROP POLICY IF EXISTS "Users can insert their own role" ON public.user_roles;

CREATE POLICY "Users can set their initial role"
ON public.user_roles
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND role <> 'admin'::app_role
  AND public.get_user_role(auth.uid()) IS NULL
);
