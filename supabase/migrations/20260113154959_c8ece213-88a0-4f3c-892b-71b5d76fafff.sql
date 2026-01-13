-- Allow caregivers to insert chat threads for their assigned clients
CREATE POLICY "Caregivers can create threads for their clients"
ON public.chat_threads
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM caregiver_client_assignments
    WHERE caregiver_client_assignments.caregiver_id = auth.uid()
    AND caregiver_client_assignments.client_id = chat_threads.client_id
  )
);