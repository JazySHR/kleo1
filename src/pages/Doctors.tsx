import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { User, Users, Mail, Phone, Search, Stethoscope } from 'lucide-react';
import { getDoctorAvatar } from '@/lib/doctorAvatars';

interface DoctorWithStats {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  patient_count: number;
  specialties: string[];
}

export default function Doctors() {
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState<DoctorWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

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

      // Get assignments with specialties for each doctor
      const { data: assignments, error: assignmentsError } = await supabase
        .from('doctor_client_assignments')
        .select('doctor_id, client_id, specialty');

      if (assignmentsError) throw assignmentsError;

      // Count patients and collect specialties per doctor
      const doctorStats: Record<string, { count: number; specialties: Set<string> }> = {};
      assignments?.forEach(a => {
        if (!doctorStats[a.doctor_id]) {
          doctorStats[a.doctor_id] = { count: 0, specialties: new Set() };
        }
        doctorStats[a.doctor_id].count++;
        if (a.specialty) {
          doctorStats[a.doctor_id].specialties.add(a.specialty);
        }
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
        patient_count: doctorStats[p.user_id]?.count || 0,
        specialties: Array.from(doctorStats[p.user_id]?.specialties || []),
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

  const filteredDoctors = doctors.filter(doctor =>
    `${doctor.first_name} ${doctor.last_name}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
    doctor.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    doctor.specialties.some(s => s.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  if (loading) {
    return (
      <AppLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Physicians</h1>
            <p className="text-muted-foreground">View all physicians in the system</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map(i => (
              <Card key={i}>
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <Skeleton className="h-14 w-14 rounded-full" />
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
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Physicians</h1>
            <p className="text-muted-foreground">
              {doctors.length} {doctors.length === 1 ? 'physician' : 'physicians'} in the system
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, email, or specialty..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {filteredDoctors.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Stethoscope className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground mb-2">No physicians found</p>
              <p className="text-sm text-muted-foreground text-center max-w-md">
                {searchQuery 
                  ? 'Try adjusting your search criteria' 
                  : 'Physicians will appear here once they create an account with the "Doctor" role.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredDoctors.map(doctor => (
              <Card 
                key={doctor.id} 
                className="cursor-pointer transition-all hover:bg-accent/50 hover:border-primary/50"
                onClick={() => navigate(`/doctors/${doctor.user_id}`)}
              >
                <CardContent className="p-5">
                  <div className="flex items-start gap-4">
                    <Avatar className="h-14 w-14">
                      <AvatarImage src={getDoctorAvatar(doctor.first_name) || doctor.avatar_url || undefined} />
                      <AvatarFallback className="text-lg bg-primary/10 text-primary">
                        {getInitials(doctor.first_name, doctor.last_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-lg truncate">
                        Dr. {doctor.first_name} {doctor.last_name}
                      </h3>
                      {doctor.specialties.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {doctor.specialties.slice(0, 2).map(specialty => (
                            <Badge key={specialty} variant="secondary" className="text-xs">
                              {specialty}
                            </Badge>
                          ))}
                          {doctor.specialties.length > 2 && (
                            <Badge variant="outline" className="text-xs">
                              +{doctor.specialties.length - 2}
                            </Badge>
                          )}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-2">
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
                  <div className="mt-4 pt-3 border-t flex items-center justify-between">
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
    </AppLayout>
  );
}
