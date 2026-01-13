import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { User, Users, Mail, Phone } from 'lucide-react';

interface DoctorWithStats {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  patient_count: number;
}

export default function Doctors() {
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState<DoctorWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDoctors();
  }, []);

  const fetchDoctors = async () => {
    try {
      // Get all users with doctor role
      const { data: doctorRoles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'doctor');

      if (rolesError) throw rolesError;

      if (!doctorRoles || doctorRoles.length === 0) {
        setDoctors([]);
        setLoading(false);
        return;
      }

      const doctorUserIds = doctorRoles.map(r => r.user_id);

      // Get profiles for these doctors
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .in('user_id', doctorUserIds);

      if (profilesError) throw profilesError;

      // Get patient counts for each doctor
      const { data: assignments, error: assignmentsError } = await supabase
        .from('doctor_client_assignments')
        .select('doctor_id, client_id');

      if (assignmentsError) throw assignmentsError;

      // Count patients per doctor
      const patientCounts: Record<string, number> = {};
      assignments?.forEach(a => {
        patientCounts[a.doctor_id] = (patientCounts[a.doctor_id] || 0) + 1;
      });

      // Combine data
      const doctorsWithStats: DoctorWithStats[] = (profiles || []).map(p => ({
        id: p.id,
        user_id: p.user_id,
        first_name: p.first_name,
        last_name: p.last_name,
        email: p.email,
        phone: p.phone,
        avatar_url: p.avatar_url,
        patient_count: patientCounts[p.user_id] || 0,
      }));

      setDoctors(doctorsWithStats);
    } catch (error) {
      console.error('Error fetching doctors:', error);
    } finally {
      setLoading(false);
    }
  };

  const getInitials = (firstName: string, lastName: string) => {
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Physicians Directory</h1>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map(i => (
            <Card key={i}>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-16 w-16 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Physicians Directory</h1>
        <Badge variant="secondary" className="text-sm">
          {doctors.length} {doctors.length === 1 ? 'Physician' : 'Physicians'}
        </Badge>
      </div>

      {doctors.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <User className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground mb-2">No physicians found</p>
            <p className="text-sm text-muted-foreground text-center max-w-md">
              Physicians will appear here once they create an account with the "Doctor" role.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {doctors.map(doctor => (
            <Card 
              key={doctor.id} 
              className="cursor-pointer transition-all hover:shadow-md hover:border-primary/50"
              onClick={() => navigate(`/doctors/${doctor.user_id}`)}
            >
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  <Avatar className="h-16 w-16">
                    <AvatarImage src={doctor.avatar_url || undefined} />
                    <AvatarFallback className="text-lg bg-primary/10 text-primary">
                      {getInitials(doctor.first_name, doctor.last_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-lg truncate">
                      Dr. {doctor.first_name} {doctor.last_name}
                    </h3>
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-1">
                      <Mail className="h-3.5 w-3.5" />
                      <span className="truncate">{doctor.email}</span>
                    </div>
                    {doctor.phone && (
                      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-0.5">
                        <Phone className="h-3.5 w-3.5" />
                        <span>{doctor.phone}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Patients</span>
                  </div>
                  <Badge variant="outline" className="font-semibold">
                    {doctor.patient_count}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
