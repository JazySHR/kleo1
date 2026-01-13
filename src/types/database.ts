export type AppRole = 'admin' | 'caregiver' | 'doctor' | 'patient';

export interface Profile {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  avatar_url?: string;
  notification_preferences?: {
    email: boolean;
    push: boolean;
    sms: boolean;
  };
  doctor_email?: string;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
}

export interface Client {
  id: string;
  user_id?: string;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  address?: string;
  phone?: string;
  email?: string;
  medical_notes?: string;
  status: 'active' | 'inactive' | 'discharged';
  created_at: string;
  updated_at: string;
}

export interface CaregiverClientAssignment {
  id: string;
  caregiver_id: string;
  client_id: string;
  assigned_at: string;
  is_primary: boolean;
}

export interface DoctorClientAssignment {
  id: string;
  doctor_id: string;
  client_id: string;
  specialty?: string;
  assigned_at: string;
  is_primary: boolean;
}

export interface ChatThread {
  id: string;
  client_id: string;
  doctor_id: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  thread_id: string;
  sender_id?: string;
  sender_type: AppRole;
  message_type: 'text' | 'file' | 'form' | 'email';
  content: string;
  file_url?: string;
  file_name?: string;
  form_data?: Record<string, unknown>;
  email_metadata?: Record<string, unknown>;
  is_read: boolean;
  is_task?: boolean;
  is_important?: boolean;
  due_date?: string;
  is_resolved?: boolean;
  resolved_at?: string;
  resolved_by?: string;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  assigned_to: string;
  client_id?: string;
  doctor_id?: string;
  thread_id?: string;
  status: 'open' | 'in_progress' | 'completed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  due_date?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Visit {
  id: string;
  client_id: string;
  caregiver_id?: string;
  doctor_id?: string;
  title: string;
  description?: string;
  scheduled_at: string;
  duration_minutes: number;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  notes?: string;
  created_at: string;
  updated_at: string;
}

// Extended types with relations
export interface ClientWithAssignments extends Client {
  doctors?: (DoctorClientAssignment & { profile?: Profile })[];
  caregivers?: (CaregiverClientAssignment & { profile?: Profile })[];
  unread_count?: number;
}

export interface ChatThreadWithDetails extends ChatThread {
  client?: Client;
  doctor_profile?: Profile;
  last_message?: Message;
  unread_count?: number;
}

export interface TaskWithRelations extends Task {
  client?: Client;
  doctor_profile?: Profile;
  thread?: ChatThread;
}

export interface VisitWithRelations extends Visit {
  client?: Client;
  caregiver_profile?: Profile;
  doctor_profile?: Profile;
}
