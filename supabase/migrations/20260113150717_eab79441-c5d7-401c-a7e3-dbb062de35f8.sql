-- Allow authenticated users to view doctor roles (for physician directory)
CREATE POLICY "Authenticated users can view doctor roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (role = 'doctor'::app_role);