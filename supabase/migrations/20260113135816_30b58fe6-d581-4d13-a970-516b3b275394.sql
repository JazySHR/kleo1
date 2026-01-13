-- Create roles enum
CREATE TYPE public.app_role AS ENUM ('admin', 'caregiver', 'doctor', 'patient');

-- Create user_roles table (security requirement: roles separate from profiles)
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (user_id, role)
);

-- Create profiles table
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    avatar_url TEXT,
    notification_preferences JSONB DEFAULT '{"email": true, "push": true, "sms": false}'::jsonb,
    doctor_email TEXT, -- For doctors: email used for chat sync
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create clients (patients) table
CREATE TABLE public.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL, -- Optional: patient may have login
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    date_of_birth DATE,
    address TEXT,
    phone TEXT,
    email TEXT,
    medical_notes TEXT,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'discharged')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create caregiver-client assignments
CREATE TABLE public.caregiver_client_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    caregiver_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE NOT NULL,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    is_primary BOOLEAN DEFAULT false,
    UNIQUE (caregiver_id, client_id)
);

-- Create doctor-client assignments
CREATE TABLE public.doctor_client_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE NOT NULL,
    specialty TEXT,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    is_primary BOOLEAN DEFAULT false,
    UNIQUE (doctor_id, client_id)
);

-- Create chat threads (one per client-doctor pair)
CREATE TABLE public.chat_threads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE NOT NULL,
    doctor_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (client_id, doctor_id)
);

-- Create messages
CREATE TABLE public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    thread_id UUID REFERENCES public.chat_threads(id) ON DELETE CASCADE NOT NULL,
    sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    sender_type app_role NOT NULL,
    message_type TEXT DEFAULT 'text' CHECK (message_type IN ('text', 'file', 'form', 'email')),
    content TEXT NOT NULL,
    file_url TEXT,
    file_name TEXT,
    form_data JSONB,
    email_metadata JSONB, -- For email ↔ chat sync
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create tasks
CREATE TABLE public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    assigned_to UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
    doctor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    thread_id UUID REFERENCES public.chat_threads(id) ON DELETE SET NULL,
    status TEXT DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed')),
    priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    due_date TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create visits/appointments
CREATE TABLE public.visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE NOT NULL,
    caregiver_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    doctor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT,
    scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
    duration_minutes INTEGER DEFAULT 30,
    status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caregiver_client_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_client_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;

-- Security definer function to check roles (prevents recursive RLS)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND role = _role
    )
$$;

-- Function to get user's role
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.user_roles WHERE user_id = _user_id LIMIT 1
$$;

-- Profiles policies
CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Caregivers and doctors can view relevant profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (
    public.has_role(auth.uid(), 'caregiver') OR
    public.has_role(auth.uid(), 'doctor')
);

-- User roles policies
CREATE POLICY "Users can view their own roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage all roles"
ON public.user_roles FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Clients policies
CREATE POLICY "Admins can manage all clients"
ON public.clients FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Caregivers can view assigned clients"
ON public.clients FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.caregiver_client_assignments
        WHERE caregiver_id = auth.uid() AND client_id = clients.id
    )
);

CREATE POLICY "Doctors can view assigned clients"
ON public.clients FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.doctor_client_assignments
        WHERE doctor_id = auth.uid() AND client_id = clients.id
    )
);

CREATE POLICY "Patients can view their own client record"
ON public.clients FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- Caregiver assignments policies
CREATE POLICY "Admins can manage caregiver assignments"
ON public.caregiver_client_assignments FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Caregivers can view their assignments"
ON public.caregiver_client_assignments FOR SELECT
TO authenticated
USING (caregiver_id = auth.uid());

-- Doctor assignments policies
CREATE POLICY "Admins can manage doctor assignments"
ON public.doctor_client_assignments FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Doctors can view their assignments"
ON public.doctor_client_assignments FOR SELECT
TO authenticated
USING (doctor_id = auth.uid());

CREATE POLICY "Caregivers can view doctor assignments for their clients"
ON public.doctor_client_assignments FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.caregiver_client_assignments cca
        WHERE cca.caregiver_id = auth.uid() 
        AND cca.client_id = doctor_client_assignments.client_id
    )
);

-- Chat threads policies
CREATE POLICY "Doctors can access their threads"
ON public.chat_threads FOR ALL
TO authenticated
USING (doctor_id = auth.uid());

CREATE POLICY "Caregivers can access threads for their clients"
ON public.chat_threads FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.caregiver_client_assignments
        WHERE caregiver_id = auth.uid() AND client_id = chat_threads.client_id
    )
);

CREATE POLICY "Admins can access all threads"
ON public.chat_threads FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Messages policies
CREATE POLICY "Users can send messages to accessible threads"
ON public.messages FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.chat_threads ct
        WHERE ct.id = thread_id
        AND (
            ct.doctor_id = auth.uid()
            OR EXISTS (
                SELECT 1 FROM public.caregiver_client_assignments
                WHERE caregiver_id = auth.uid() AND client_id = ct.client_id
            )
        )
    )
);

CREATE POLICY "Users can view messages in accessible threads"
ON public.messages FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.chat_threads ct
        WHERE ct.id = thread_id
        AND (
            ct.doctor_id = auth.uid()
            OR EXISTS (
                SELECT 1 FROM public.caregiver_client_assignments
                WHERE caregiver_id = auth.uid() AND client_id = ct.client_id
            )
            OR public.has_role(auth.uid(), 'admin')
        )
    )
);

CREATE POLICY "Users can update their own messages"
ON public.messages FOR UPDATE
TO authenticated
USING (sender_id = auth.uid());

-- Tasks policies
CREATE POLICY "Users can view their own tasks"
ON public.tasks FOR SELECT
TO authenticated
USING (assigned_to = auth.uid());

CREATE POLICY "Users can update their own tasks"
ON public.tasks FOR UPDATE
TO authenticated
USING (assigned_to = auth.uid());

CREATE POLICY "Caregivers and doctors can create tasks"
ON public.tasks FOR INSERT
TO authenticated
WITH CHECK (
    public.has_role(auth.uid(), 'caregiver') OR
    public.has_role(auth.uid(), 'doctor') OR
    public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Admins can manage all tasks"
ON public.tasks FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Visits policies
CREATE POLICY "Caregivers can view their visits"
ON public.visits FOR SELECT
TO authenticated
USING (caregiver_id = auth.uid());

CREATE POLICY "Doctors can view their visits"
ON public.visits FOR SELECT
TO authenticated
USING (doctor_id = auth.uid());

CREATE POLICY "Patients can view their own visits"
ON public.visits FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.clients
        WHERE clients.id = visits.client_id AND clients.user_id = auth.uid()
    )
);

CREATE POLICY "Caregivers and doctors can manage visits"
ON public.visits FOR ALL
TO authenticated
USING (
    caregiver_id = auth.uid() OR
    doctor_id = auth.uid() OR
    public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Admins can manage all visits"
ON public.visits FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create triggers for updated_at
CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_clients_updated_at
    BEFORE UPDATE ON public.clients
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_chat_threads_updated_at
    BEFORE UPDATE ON public.chat_threads
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_tasks_updated_at
    BEFORE UPDATE ON public.tasks
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_visits_updated_at
    BEFORE UPDATE ON public.visits
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Function to create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (user_id, first_name, last_name, email)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data ->> 'first_name', ''),
        COALESCE(NEW.raw_user_meta_data ->> 'last_name', ''),
        NEW.email
    );
    RETURN NEW;
END;
$$;

-- Trigger to create profile on signup
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enable realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;