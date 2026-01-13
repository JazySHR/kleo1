import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Search, Users, MessageSquare, Plus, MapPin, Phone } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { getPatientAvatar } from '@/lib/patientAvatars';

interface PatientListItem {
  id: string;
  first_name: string;
  last_name: string;
  status: string;
  address?: string;
  phone?: string;
  doctors: { name: string }[];
  unread_count: number;
}

export default function Patients() {
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const [patients, setPatients] = useState<PatientListItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchPatients();
    }
  }, [user, role]);

  const fetchPatients = async () => {
    try {
      let patientsData: PatientListItem[] = [];

      if (role === 'caregiver') {
        // Get patients assigned to this caregiver
        const { data: assignments } = await supabase
          .from('caregiver_client_assignments')
          .select(`
            client_id,
            clients:client_id (
              id,
              first_name,
              last_name,
              status,
              address,
              phone
            )
          `)
          .eq('caregiver_id', user!.id);

        if (assignments) {
          patientsData = assignments.map(a => ({
            id: (a.clients as any).id,
            first_name: (a.clients as any).first_name,
            last_name: (a.clients as any).last_name,
            status: (a.clients as any).status,
            address: (a.clients as any).address,
            phone: (a.clients as any).phone,
            doctors: [],
            unread_count: 0,
          }));
        }
      } else if (role === 'doctor') {
        // Get patients assigned to this doctor
        const { data: assignments } = await supabase
          .from('doctor_client_assignments')
          .select(`
            client_id,
            specialty,
            clients:client_id (
              id,
              first_name,
              last_name,
              status,
              address,
              phone
            )
          `)
          .eq('doctor_id', user!.id);

        if (assignments) {
          patientsData = assignments.map(a => ({
            id: (a.clients as any).id,
            first_name: (a.clients as any).first_name,
            last_name: (a.clients as any).last_name,
            status: (a.clients as any).status,
            address: (a.clients as any).address,
            phone: (a.clients as any).phone,
            doctors: [],
            unread_count: 0,
          }));
        }
      }

      setPatients(patientsData);
    } catch (error) {
      console.error('Error fetching patients:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredPatients = patients.filter(patient =>
    `${patient.first_name} ${patient.last_name}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
    patient.address?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'default';
      case 'inactive': return 'secondary';
      case 'discharged': return 'outline';
      default: return 'secondary';
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Patients</h1>
            <p className="text-muted-foreground">
              {role === 'doctor' ? 'Your assigned patients' : 'Manage your assigned patients'}
            </p>
          </div>
          {role === 'caregiver' && (
            <Button onClick={() => navigate('/patients/new')}>
              <Plus className="h-4 w-4 mr-2" />
              Add Patient
            </Button>
          )}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search patients by name or address..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Patient List */}
        <div className="grid gap-4">
          {loading ? (
            <Card>
              <CardContent className="py-8">
                <p className="text-center text-muted-foreground">Loading patients...</p>
              </CardContent>
            </Card>
          ) : filteredPatients.length === 0 ? (
            <Card>
              <CardContent className="py-8">
                <div className="text-center">
                  <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium">No patients found</h3>
                  <p className="text-muted-foreground">
                    {searchQuery ? 'Try adjusting your search' : 'You have no assigned patients yet'}
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            filteredPatients.map((patient) => (
              <Card
                key={patient.id}
                className="cursor-pointer hover:bg-accent/50 transition-colors"
                onClick={() => navigate(`/patients/${patient.id}`)}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <Avatar className="h-12 w-12">
                        <AvatarImage src={getPatientAvatar(patient.first_name)} alt={`${patient.first_name} ${patient.last_name}`} />
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {patient.first_name[0]}{patient.last_name[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <h3 className="font-medium">
                          {patient.first_name} {patient.last_name}
                        </h3>
                        <div className="flex items-center gap-4 mt-1">
                          <Badge variant={getStatusColor(patient.status) as any}>
                            {patient.status}
                          </Badge>
                          {patient.address && (
                            <span className="text-sm text-muted-foreground flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {patient.address.split(',')[0]}
                            </span>
                          )}
                        </div>
                        {patient.phone && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                            <Phone className="h-3 w-3" />
                            {patient.phone}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {patient.unread_count > 0 && (
                        <Badge variant="destructive" className="flex items-center gap-1">
                          <MessageSquare className="h-3 w-3" />
                          {patient.unread_count}
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </AppLayout>
  );
}
