-- Add task tracking columns to messages table
ALTER TABLE public.messages
ADD COLUMN is_task boolean DEFAULT false,
ADD COLUMN is_important boolean DEFAULT false,
ADD COLUMN due_date timestamp with time zone,
ADD COLUMN is_resolved boolean DEFAULT false,
ADD COLUMN resolved_at timestamp with time zone,
ADD COLUMN resolved_by uuid;

-- Create index for task messages
CREATE INDEX idx_messages_is_task ON public.messages(is_task) WHERE is_task = true;
CREATE INDEX idx_messages_is_important ON public.messages(is_important) WHERE is_important = true;

-- Add policy for updating task status (anyone with thread access can resolve)
CREATE POLICY "Users can update task status in accessible threads"
ON public.messages
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM chat_threads ct
    WHERE ct.id = messages.thread_id
    AND (
      ct.doctor_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM caregiver_client_assignments
        WHERE caregiver_client_assignments.caregiver_id = auth.uid()
        AND caregiver_client_assignments.client_id = ct.client_id
      )
      OR has_role(auth.uid(), 'admin'::app_role)
    )
  )
);