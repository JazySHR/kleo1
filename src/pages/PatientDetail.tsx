import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ArrowLeft, MessageSquare, Phone, Mail, MapPin, Calendar, Stethoscope, FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO, differenceInYears } from 'date-fns';
import { PatientDocuments } from '@/components/patients/PatientDocuments';
import { PatientMedications } from '@/components/patients/PatientMedications';
import { PatientTasks } from '@/components/patients/PatientTasks';
import { PatientChatAttachments } from '@/components/patients/PatientChatAttachments';
import { PatientVisitsTimeline } from '@/components/patients/PatientVisitsTimeline';
import { getPatientAvatar } from '@/lib/patientAvatars';

interface PatientDetails {
  id: string;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  address?: string;
  phone?: string;
  email?: string;
  status: string;
  medical_notes?: string;
}

interface AssignedDoctor {
  id: string;
  name: string;
  specialty?: string;
  thread_id?: string;
}

export default function PatientDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [patient, setPatient] = useState<PatientDetails | null>(null);
  const [doctors, setDoctors] = useState<AssignedDoctor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      fetchPatientDetails();
    }
  }, [id]);

  const fetchPatientDetails = async () => {
    try {
      // Fetch patient
      const { data: patientData, error: patientError } = await supabase
        .from('clients')
        .select('*')
        .eq('id', id)
        .single();

      if (patientError) throw patientError;

      if (patientData) {
        setPatient(patientData as PatientDetails);

        // Fetch assigned doctors (no FK relationship, so fetch profiles separately)
        const { data: doctorAssignments, error: doctorAssignmentsError } = await supabase
          .from('doctor_client_assignments')
          .select('doctor_id, assigned_at, specialty, is_primary')
          .eq('client_id', id);

        if (doctorAssignmentsError) throw doctorAssignmentsError;

        const doctorIds = (doctorAssignments || []).map((a) => a.doctor_id);

        const { data: doctorProfiles, error: doctorProfilesError } = doctorIds.length
          ? await supabase
              .from('profiles')
              .select('user_id, first_name, last_name')
              .in('user_id', doctorIds)
          : { data: [], error: null };

        if (doctorProfilesError) throw doctorProfilesError;

        const profileMap = new Map(
          (doctorProfiles || []).map((p: any) => [p.user_id, p])
        );

        // Fetch chat threads for this patient
        const { data: threads, error: threadsError } = await supabase
          .from('chat_threads')
          .select('id, doctor_id')
          .eq('client_id', id);

        if (threadsError) throw threadsError;

        const threadMap = new Map(threads?.map((t) => [t.doctor_id, t.id]) || []);

        setDoctors(
          (doctorAssignments || []).map((a: any) => {
            const prof = profileMap.get(a.doctor_id);
            const name = prof
              ? `Dr. ${prof.first_name} ${prof.last_name}`
              : 'Unknown physician';

            return {
              id: a.doctor_id,
              name,
              specialty: a.specialty,
              thread_id: threadMap.get(a.doctor_id),
            };
          })
        );
      }
    } catch (error) {
      console.error('Error fetching patient details:', error);
    } finally {
      setLoading(false);
    }
  };

  const startChat = async (doctorId: string) => {
    try {
      // Check if thread exists
      const { data: existingThread } = await supabase
        .from('chat_threads')
        .select('id')
        .eq('client_id', id)
        .eq('doctor_id', doctorId)
        .single();

      if (existingThread) {
        navigate(`/messages/${existingThread.id}`);
      } else {
        // Create new thread
        const { data: newThread } = await supabase
          .from('chat_threads')
          .insert({
            client_id: id,
            doctor_id: doctorId,
          })
          .select('id')
          .single();

        if (newThread) {
          navigate(`/messages/${newThread.id}`);
        }
      }
    } catch (error) {
      console.error('Error starting chat:', error);
    }
  };

  const calculateAge = (dateOfBirth: string) => {
    return differenceInYears(new Date(), parseISO(dateOfBirth));
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </AppLayout>
    );
  }

  if (!patient) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center h-64">
          <p className="text-muted-foreground mb-4">Patient not found</p>
          <Button onClick={() => navigate('/patients')}>Back to Patients</Button>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/patients')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarImage src={getPatientAvatar(patient.first_name)} alt={`${patient.first_name} ${patient.last_name}`} />
              <AvatarFallback className="bg-primary/10 text-primary text-xl">
                {patient.first_name[0]}{patient.last_name[0]}
              </AvatarFallback>
            </Avatar>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                {patient.first_name} {patient.last_name}
              </h1>
              <div className="flex items-center gap-2">
                <Badge variant={patient.status === 'active' ? 'default' : 'secondary'}>
                  {patient.status}
                </Badge>
                {patient.date_of_birth && (
                  <span className="text-sm text-muted-foreground">
                    {calculateAge(patient.date_of_birth)} years old
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Patient Information */}
          <Card>
            <CardHeader>
              <CardTitle>Patient Information</CardTitle>
              <CardDescription>Contact details and basic information</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {patient.date_of_birth && (
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Date of Birth</p>
                    <p className="font-medium">{format(parseISO(patient.date_of_birth), 'MMMM d, yyyy')}</p>
                  </div>
                </div>
              )}
              {patient.phone && (
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Phone</p>
                    <p className="font-medium">{patient.phone}</p>
                  </div>
                </div>
              )}
              {patient.email && (
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Email</p>
                    <p className="font-medium">{patient.email}</p>
                  </div>
                </div>
              )}
              {patient.address && (
                <div className="flex items-center gap-3">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Address</p>
                    <p className="font-medium">{patient.address}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Medical Notes */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Medical Notes
              </CardTitle>
              <CardDescription>Important medical information</CardDescription>
            </CardHeader>
            <CardContent>
              {patient.medical_notes ? (
                <p className="text-sm whitespace-pre-wrap">{patient.medical_notes}</p>
              ) : (
                <p className="text-sm text-muted-foreground">No medical notes recorded</p>
              )}
            </CardContent>
          </Card>

          {/* Assigned Doctors */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Stethoscope className="h-5 w-5" />
                Assigned Physicians
              </CardTitle>
              <CardDescription>Doctors responsible for this patient's care</CardDescription>
            </CardHeader>
            <CardContent>
              {doctors.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">No doctors assigned</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {doctors.map((doctor) => (
                    <div
                      key={doctor.id}
                      className="flex items-center justify-between p-4 rounded-lg border bg-card"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                          <Stethoscope className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium">{doctor.name}</p>
                          {doctor.specialty && (
                            <p className="text-sm text-muted-foreground">{doctor.specialty}</p>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => startChat(doctor.id)}
                      >
                        <MessageSquare className="h-4 w-4 mr-2" />
                        Chat
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Visit Timeline */}
          <PatientVisitsTimeline clientId={id!} />

          {/* Medications */}
          <PatientMedications clientId={id!} />

          {/* Tasks */}
          <PatientTasks clientId={id!} patientName={`${patient.first_name} ${patient.last_name}`} />

          {/* Documents */}
          <PatientDocuments clientId={id!} />

          {/* Chat Attachments */}
          <PatientChatAttachments clientId={id!} />
        </div>
      </div>
    </AppLayout>
  );
}
