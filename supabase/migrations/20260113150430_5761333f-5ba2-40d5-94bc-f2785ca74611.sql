-- Drop foreign key constraints that reference auth.users to allow mock data
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_user_id_fkey;
ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_fkey;
ALTER TABLE public.doctor_client_assignments DROP CONSTRAINT IF EXISTS doctor_client_assignments_doctor_id_fkey;