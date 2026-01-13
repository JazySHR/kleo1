-- Create medications table for tracking patient medications
CREATE TABLE public.medications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  dosage TEXT,
  frequency TEXT NOT NULL,
  instructions TEXT,
  prescribing_doctor_id UUID,
  start_date DATE,
  end_date DATE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;

-- RLS Policies for medications
CREATE POLICY "Admins can manage all medications"
  ON public.medications FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Caregivers can view medications for assigned clients"
  ON public.medications FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM caregiver_client_assignments
    WHERE caregiver_client_assignments.caregiver_id = auth.uid()
    AND caregiver_client_assignments.client_id = medications.client_id
  ));

CREATE POLICY "Caregivers can manage medications for assigned clients"
  ON public.medications FOR ALL
  USING (EXISTS (
    SELECT 1 FROM caregiver_client_assignments
    WHERE caregiver_client_assignments.caregiver_id = auth.uid()
    AND caregiver_client_assignments.client_id = medications.client_id
  ));

CREATE POLICY "Doctors can view medications for assigned clients"
  ON public.medications FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM doctor_client_assignments
    WHERE doctor_client_assignments.doctor_id = auth.uid()
    AND doctor_client_assignments.client_id = medications.client_id
  ));

CREATE POLICY "Doctors can manage medications for assigned clients"
  ON public.medications FOR ALL
  USING (EXISTS (
    SELECT 1 FROM doctor_client_assignments
    WHERE doctor_client_assignments.doctor_id = auth.uid()
    AND doctor_client_assignments.client_id = medications.client_id
  ));

CREATE POLICY "Patients can view their own medications"
  ON public.medications FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM clients
    WHERE clients.id = medications.client_id
    AND clients.user_id = auth.uid()
  ));

-- Create patient-documents storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('patient-documents', 'patient-documents', false);

-- Storage policies for patient documents
CREATE POLICY "Admins can manage all patient documents"
  ON storage.objects FOR ALL
  USING (bucket_id = 'patient-documents' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Caregivers can access documents for assigned clients"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'patient-documents' 
    AND EXISTS (
      SELECT 1 FROM caregiver_client_assignments
      WHERE caregiver_client_assignments.caregiver_id = auth.uid()
      AND caregiver_client_assignments.client_id::text = (storage.foldername(name))[1]
    )
  );

CREATE POLICY "Doctors can access documents for assigned clients"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'patient-documents' 
    AND EXISTS (
      SELECT 1 FROM doctor_client_assignments
      WHERE doctor_client_assignments.doctor_id = auth.uid()
      AND doctor_client_assignments.client_id::text = (storage.foldername(name))[1]
    )
  );

-- Create trigger for updated_at
CREATE TRIGGER update_medications_updated_at
  BEFORE UPDATE ON public.medications
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();