-- Create a security definer function to get all doctor user IDs
-- This bypasses RLS to allow anyone to see which users are doctors
CREATE OR REPLACE FUNCTION public.get_doctor_user_ids()
RETURNS TABLE(user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ur.user_id
  FROM public.user_roles ur
  WHERE ur.role = 'doctor'
$$;

-- Add RLS policy to allow caregivers to view doctor profiles
CREATE POLICY "Caregivers can view doctor profiles"
ON public.profiles
FOR SELECT
USING (
  has_role(auth.uid(), 'caregiver'::app_role) 
  AND user_id IN (SELECT get_doctor_user_ids())
);