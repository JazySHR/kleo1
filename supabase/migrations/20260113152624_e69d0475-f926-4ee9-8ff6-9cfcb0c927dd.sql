-- Add policy so admins can view all doctor assignments
CREATE POLICY "Admins can view all doctor assignments"
  ON public.doctor_client_assignments FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));