CREATE EXTENSION IF NOT EXISTS "pg_graphql";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "plpgsql";
CREATE EXTENSION IF NOT EXISTS "supabase_vault";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";
BEGIN;

--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 18.1

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: app_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.app_role AS ENUM (
    'admin',
    'caregiver',
    'doctor',
    'patient'
);


--
-- Name: get_doctor_user_ids(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_doctor_user_ids() RETURNS TABLE(user_id uuid)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT ur.user_id
  FROM public.user_roles ur
  WHERE ur.role = 'doctor'
$$;


--
-- Name: get_user_role(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_user_role(_user_id uuid) RETURNS public.app_role
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
    SELECT role FROM public.user_roles WHERE user_id = _user_id LIMIT 1
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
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


--
-- Name: handle_new_user_role(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user_role() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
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


--
-- Name: has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND role = _role
    )
$$;


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


SET default_table_access_method = heap;

--
-- Name: caregiver_client_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.caregiver_client_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    caregiver_id uuid NOT NULL,
    client_id uuid NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    is_primary boolean DEFAULT false
);


--
-- Name: chat_threads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_threads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id uuid NOT NULL,
    doctor_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: clients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.clients (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    first_name text NOT NULL,
    last_name text NOT NULL,
    date_of_birth date,
    address text,
    phone text,
    email text,
    medical_notes text,
    status text DEFAULT 'active'::text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    avatar_url text,
    CONSTRAINT clients_status_check CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text, 'discharged'::text])))
);


--
-- Name: doctor_client_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.doctor_client_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    doctor_id uuid NOT NULL,
    client_id uuid NOT NULL,
    specialty text,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    is_primary boolean DEFAULT false
);


--
-- Name: medications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id uuid NOT NULL,
    name text NOT NULL,
    dosage text,
    frequency text NOT NULL,
    instructions text,
    prescribing_doctor_id uuid,
    start_date date,
    end_date date,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    thread_id uuid NOT NULL,
    sender_id uuid,
    sender_type public.app_role NOT NULL,
    message_type text DEFAULT 'text'::text,
    content text NOT NULL,
    file_url text,
    file_name text,
    form_data jsonb,
    email_metadata jsonb,
    is_read boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    is_task boolean DEFAULT false,
    is_important boolean DEFAULT false,
    due_date timestamp with time zone,
    is_resolved boolean DEFAULT false,
    resolved_at timestamp with time zone,
    resolved_by uuid,
    CONSTRAINT messages_message_type_check CHECK ((message_type = ANY (ARRAY['text'::text, 'file'::text, 'form'::text, 'email'::text])))
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    first_name text NOT NULL,
    last_name text NOT NULL,
    email text NOT NULL,
    phone text,
    avatar_url text,
    notification_preferences jsonb DEFAULT '{"sms": false, "push": true, "email": true}'::jsonb,
    doctor_email text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tasks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text,
    assigned_to uuid NOT NULL,
    client_id uuid,
    doctor_id uuid,
    thread_id uuid,
    status text DEFAULT 'open'::text,
    priority text DEFAULT 'medium'::text,
    due_date timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tasks_priority_check CHECK ((priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]))),
    CONSTRAINT tasks_status_check CHECK ((status = ANY (ARRAY['open'::text, 'in_progress'::text, 'completed'::text])))
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: visits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.visits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id uuid NOT NULL,
    caregiver_id uuid,
    doctor_id uuid,
    title text NOT NULL,
    description text,
    scheduled_at timestamp with time zone NOT NULL,
    duration_minutes integer DEFAULT 30,
    status text DEFAULT 'scheduled'::text,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT visits_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'in_progress'::text, 'completed'::text, 'cancelled'::text])))
);


--
-- Name: caregiver_client_assignments caregiver_client_assignments_caregiver_id_client_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_client_assignments
    ADD CONSTRAINT caregiver_client_assignments_caregiver_id_client_id_key UNIQUE (caregiver_id, client_id);


--
-- Name: caregiver_client_assignments caregiver_client_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_client_assignments
    ADD CONSTRAINT caregiver_client_assignments_pkey PRIMARY KEY (id);


--
-- Name: chat_threads chat_threads_client_id_doctor_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_client_id_doctor_id_key UNIQUE (client_id, doctor_id);


--
-- Name: chat_threads chat_threads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_pkey PRIMARY KEY (id);


--
-- Name: clients clients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_pkey PRIMARY KEY (id);


--
-- Name: doctor_client_assignments doctor_client_assignments_doctor_id_client_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctor_client_assignments
    ADD CONSTRAINT doctor_client_assignments_doctor_id_client_id_key UNIQUE (doctor_id, client_id);


--
-- Name: doctor_client_assignments doctor_client_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctor_client_assignments
    ADD CONSTRAINT doctor_client_assignments_pkey PRIMARY KEY (id);


--
-- Name: medications medications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_pkey PRIMARY KEY (id);


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_user_id_key UNIQUE (user_id);


--
-- Name: tasks tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_user_id_role_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);


--
-- Name: visits visits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_pkey PRIMARY KEY (id);


--
-- Name: idx_messages_is_important; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_messages_is_important ON public.messages USING btree (is_important) WHERE (is_important = true);


--
-- Name: idx_messages_is_task; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_messages_is_task ON public.messages USING btree (is_task) WHERE (is_task = true);


--
-- Name: chat_threads update_chat_threads_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_chat_threads_updated_at BEFORE UPDATE ON public.chat_threads FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: clients update_clients_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_clients_updated_at BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: medications update_medications_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_medications_updated_at BEFORE UPDATE ON public.medications FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: profiles update_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: tasks update_tasks_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: visits update_visits_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_visits_updated_at BEFORE UPDATE ON public.visits FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: caregiver_client_assignments caregiver_client_assignments_caregiver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_client_assignments
    ADD CONSTRAINT caregiver_client_assignments_caregiver_id_fkey FOREIGN KEY (caregiver_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: caregiver_client_assignments caregiver_client_assignments_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_client_assignments
    ADD CONSTRAINT caregiver_client_assignments_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;


--
-- Name: chat_threads chat_threads_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;


--
-- Name: chat_threads chat_threads_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: clients clients_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: doctor_client_assignments doctor_client_assignments_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctor_client_assignments
    ADD CONSTRAINT doctor_client_assignments_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;


--
-- Name: medications medications_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;


--
-- Name: messages messages_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: messages messages_thread_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES public.chat_threads(id) ON DELETE CASCADE;


--
-- Name: tasks tasks_assigned_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: tasks tasks_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;


--
-- Name: tasks tasks_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: tasks tasks_thread_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES public.chat_threads(id) ON DELETE SET NULL;


--
-- Name: visits visits_caregiver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_caregiver_id_fkey FOREIGN KEY (caregiver_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: visits visits_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;


--
-- Name: visits visits_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visits
    ADD CONSTRAINT visits_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: chat_threads Admins can access all threads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can access all threads" ON public.chat_threads TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: clients Admins can manage all clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can manage all clients" ON public.clients TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: medications Admins can manage all medications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can manage all medications" ON public.medications USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: user_roles Admins can manage all roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can manage all roles" ON public.user_roles TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: tasks Admins can manage all tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can manage all tasks" ON public.tasks TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: visits Admins can manage all visits; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can manage all visits" ON public.visits TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: caregiver_client_assignments Admins can manage caregiver assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can manage caregiver assignments" ON public.caregiver_client_assignments TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: doctor_client_assignments Admins can manage doctor assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can manage doctor assignments" ON public.doctor_client_assignments TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: doctor_client_assignments Admins can view all doctor assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can view all doctor assignments" ON public.doctor_client_assignments FOR SELECT USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: profiles Admins can view all profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: user_roles Authenticated users can view doctor roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Authenticated users can view doctor roles" ON public.user_roles FOR SELECT TO authenticated USING ((role = 'doctor'::public.app_role));


--
-- Name: tasks Caregivers and doctors can create tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers and doctors can create tasks" ON public.tasks FOR INSERT TO authenticated WITH CHECK ((public.has_role(auth.uid(), 'caregiver'::public.app_role) OR public.has_role(auth.uid(), 'doctor'::public.app_role) OR public.has_role(auth.uid(), 'admin'::public.app_role)));


--
-- Name: visits Caregivers and doctors can manage visits; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers and doctors can manage visits" ON public.visits TO authenticated USING (((caregiver_id = auth.uid()) OR (doctor_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));


--
-- Name: profiles Caregivers and doctors can view relevant profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers and doctors can view relevant profiles" ON public.profiles FOR SELECT TO authenticated USING ((public.has_role(auth.uid(), 'caregiver'::public.app_role) OR public.has_role(auth.uid(), 'doctor'::public.app_role)));


--
-- Name: chat_threads Caregivers can access threads for their clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can access threads for their clients" ON public.chat_threads TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.caregiver_client_assignments
  WHERE ((caregiver_client_assignments.caregiver_id = auth.uid()) AND (caregiver_client_assignments.client_id = chat_threads.client_id)))));


--
-- Name: chat_threads Caregivers can create threads for their clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can create threads for their clients" ON public.chat_threads FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.caregiver_client_assignments
  WHERE ((caregiver_client_assignments.caregiver_id = auth.uid()) AND (caregiver_client_assignments.client_id = chat_threads.client_id)))));


--
-- Name: medications Caregivers can manage medications for assigned clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can manage medications for assigned clients" ON public.medications USING ((EXISTS ( SELECT 1
   FROM public.caregiver_client_assignments
  WHERE ((caregiver_client_assignments.caregiver_id = auth.uid()) AND (caregiver_client_assignments.client_id = medications.client_id)))));


--
-- Name: clients Caregivers can view assigned clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can view assigned clients" ON public.clients FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.caregiver_client_assignments
  WHERE ((caregiver_client_assignments.caregiver_id = auth.uid()) AND (caregiver_client_assignments.client_id = clients.id)))));


--
-- Name: doctor_client_assignments Caregivers can view doctor assignments for their clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can view doctor assignments for their clients" ON public.doctor_client_assignments FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.caregiver_client_assignments cca
  WHERE ((cca.caregiver_id = auth.uid()) AND (cca.client_id = doctor_client_assignments.client_id)))));


--
-- Name: profiles Caregivers can view doctor profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can view doctor profiles" ON public.profiles FOR SELECT USING ((public.has_role(auth.uid(), 'caregiver'::public.app_role) AND (user_id IN ( SELECT public.get_doctor_user_ids() AS get_doctor_user_ids))));


--
-- Name: medications Caregivers can view medications for assigned clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can view medications for assigned clients" ON public.medications FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.caregiver_client_assignments
  WHERE ((caregiver_client_assignments.caregiver_id = auth.uid()) AND (caregiver_client_assignments.client_id = medications.client_id)))));


--
-- Name: caregiver_client_assignments Caregivers can view their assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can view their assignments" ON public.caregiver_client_assignments FOR SELECT TO authenticated USING ((caregiver_id = auth.uid()));


--
-- Name: visits Caregivers can view their visits; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Caregivers can view their visits" ON public.visits FOR SELECT TO authenticated USING ((caregiver_id = auth.uid()));


--
-- Name: chat_threads Doctors can access their threads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Doctors can access their threads" ON public.chat_threads TO authenticated USING ((doctor_id = auth.uid()));


--
-- Name: medications Doctors can manage medications for assigned clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Doctors can manage medications for assigned clients" ON public.medications USING ((EXISTS ( SELECT 1
   FROM public.doctor_client_assignments
  WHERE ((doctor_client_assignments.doctor_id = auth.uid()) AND (doctor_client_assignments.client_id = medications.client_id)))));


--
-- Name: clients Doctors can view assigned clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Doctors can view assigned clients" ON public.clients FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.doctor_client_assignments
  WHERE ((doctor_client_assignments.doctor_id = auth.uid()) AND (doctor_client_assignments.client_id = clients.id)))));


--
-- Name: medications Doctors can view medications for assigned clients; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Doctors can view medications for assigned clients" ON public.medications FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.doctor_client_assignments
  WHERE ((doctor_client_assignments.doctor_id = auth.uid()) AND (doctor_client_assignments.client_id = medications.client_id)))));


--
-- Name: doctor_client_assignments Doctors can view their assignments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Doctors can view their assignments" ON public.doctor_client_assignments FOR SELECT TO authenticated USING ((doctor_id = auth.uid()));


--
-- Name: visits Doctors can view their visits; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Doctors can view their visits" ON public.visits FOR SELECT TO authenticated USING ((doctor_id = auth.uid()));


--
-- Name: clients Patients can view their own client record; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Patients can view their own client record" ON public.clients FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: medications Patients can view their own medications; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Patients can view their own medications" ON public.medications FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.clients
  WHERE ((clients.id = medications.client_id) AND (clients.user_id = auth.uid())))));


--
-- Name: visits Patients can view their own visits; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Patients can view their own visits" ON public.visits FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.clients
  WHERE ((clients.id = visits.client_id) AND (clients.user_id = auth.uid())))));


--
-- Name: tasks Users can delete their own tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can delete their own tasks" ON public.tasks FOR DELETE USING ((assigned_to = auth.uid()));


--
-- Name: profiles Users can insert their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id));


--
-- Name: messages Users can send messages to accessible threads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can send messages to accessible threads" ON public.messages FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM public.chat_threads ct
  WHERE ((ct.id = messages.thread_id) AND ((ct.doctor_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.caregiver_client_assignments
          WHERE ((caregiver_client_assignments.caregiver_id = auth.uid()) AND (caregiver_client_assignments.client_id = ct.client_id)))))))));


--
-- Name: user_roles Users can set their initial role; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can set their initial role" ON public.user_roles FOR INSERT WITH CHECK (((auth.uid() = user_id) AND (role <> 'admin'::public.app_role) AND (public.get_user_role(auth.uid()) IS NULL)));


--
-- Name: messages Users can update task status in accessible threads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update task status in accessible threads" ON public.messages FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM public.chat_threads ct
  WHERE ((ct.id = messages.thread_id) AND ((ct.doctor_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.caregiver_client_assignments
          WHERE ((caregiver_client_assignments.caregiver_id = auth.uid()) AND (caregiver_client_assignments.client_id = ct.client_id)))) OR public.has_role(auth.uid(), 'admin'::public.app_role))))));


--
-- Name: messages Users can update their own messages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update their own messages" ON public.messages FOR UPDATE TO authenticated USING ((sender_id = auth.uid()));


--
-- Name: profiles Users can update their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE TO authenticated USING ((auth.uid() = user_id));


--
-- Name: tasks Users can update their own tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update their own tasks" ON public.tasks FOR UPDATE TO authenticated USING ((assigned_to = auth.uid()));


--
-- Name: messages Users can view messages in accessible threads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view messages in accessible threads" ON public.messages FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.chat_threads ct
  WHERE ((ct.id = messages.thread_id) AND ((ct.doctor_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.caregiver_client_assignments
          WHERE ((caregiver_client_assignments.caregiver_id = auth.uid()) AND (caregiver_client_assignments.client_id = ct.client_id)))) OR public.has_role(auth.uid(), 'admin'::public.app_role))))));


--
-- Name: profiles Users can view their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT TO authenticated USING ((auth.uid() = user_id));


--
-- Name: user_roles Users can view their own roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT TO authenticated USING ((auth.uid() = user_id));


--
-- Name: tasks Users can view their own tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own tasks" ON public.tasks FOR SELECT TO authenticated USING ((assigned_to = auth.uid()));


--
-- Name: caregiver_client_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.caregiver_client_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: chat_threads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;

--
-- Name: clients; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

--
-- Name: doctor_client_assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.doctor_client_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: medications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;

--
-- Name: messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

--
-- Name: visits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--




COMMIT;