import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Calendar, MessageSquare, Users, Stethoscope } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';
import { useNavigate } from 'react-router-dom';

interface CareTeamMember {
  id: string;
  name: string;
  role: 'caregiver' | 'doctor';
  specialty?: string;
}

interface Appointment {
  id: string;
  title: string;
  scheduled_at: string;
  provider_name: string;
}

export function PatientDashboard() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [careTeam, setCareTeam] = useState<CareTeamMember[]>([]);
  const [upcomingAppointments, setUpcomingAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchDashboardData();
    }
  }, [user]);

  const fetchDashboardData = async () => {
    try {
      // Get patient's client record
      const { data: clientData } = await supabase
        .from('clients')
        .select('id')
        .eq('user_id', user!.id)
        .single();

      if (clientData) {
        // Fetch caregivers
        const { data: caregivers } = await supabase
          .from('caregiver_client_assignments')
          .select(`
            id,
            profiles:caregiver_id (first_name, last_name)
          `)
          .eq('client_id', clientData.id);

        // Fetch doctors
        const { data: doctors } = await supabase
          .from('doctor_client_assignments')
          .select(`
            id,
            specialty,
            profiles:doctor_id (first_name, last_name)
          `)
          .eq('client_id', clientData.id);

        // Fetch upcoming visits
        const { data: visits } = await supabase
          .from('visits')
          .select(`
            id,
            title,
            scheduled_at,
            caregiver_id,
            doctor_id
          `)
          .eq('client_id', clientData.id)
          .gte('scheduled_at', new Date().toISOString())
          .order('scheduled_at', { ascending: true })
          .limit(5);

        const team: CareTeamMember[] = [
          ...(caregivers?.map(c => ({
            id: c.id,
            name: c.profiles ? `${(c.profiles as any).first_name} ${(c.profiles as any).last_name}` : 'Unknown',
            role: 'caregiver' as const,
          })) || []),
          ...(doctors?.map(d => ({
            id: d.id,
            name: d.profiles ? `${(d.profiles as any).first_name} ${(d.profiles as any).last_name}` : 'Unknown',
            role: 'doctor' as const,
            specialty: d.specialty,
          })) || []),
        ];

        setCareTeam(team);
        setUpcomingAppointments(visits?.map(v => ({
          id: v.id,
          title: v.title,
          scheduled_at: v.scheduled_at,
          provider_name: 'Care Provider',
        })) || []);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Hello, {profile?.first_name}
        </h1>
        <p className="text-muted-foreground">Your care information at a glance</p>
      </div>

      {/* Quick Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Care Team</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{careTeam.length}</div>
            <p className="text-xs text-muted-foreground">Healthcare providers</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Upcoming Appointments</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{upcomingAppointments.length}</div>
            <p className="text-xs text-muted-foreground">Scheduled visits</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Messages</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">0</div>
            <p className="text-xs text-muted-foreground">Unread messages</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Care Team */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5" />
              Your Care Team
            </CardTitle>
            <CardDescription>Healthcare providers assigned to you</CardDescription>
          </CardHeader>
          <CardContent>
            {careTeam.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No care team assigned yet</p>
            ) : (
              <div className="space-y-3">
                {careTeam.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between p-3 rounded-lg border bg-card"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`flex h-10 w-10 items-center justify-center rounded-full ${
                        member.role === 'doctor' ? 'bg-accent/10' : 'bg-primary/10'
                      }`}>
                        {member.role === 'doctor' ? (
                          <Stethoscope className="h-5 w-5 text-accent" />
                        ) : (
                          <Users className="h-5 w-5 text-primary" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium">{member.name}</p>
                        <p className="text-sm text-muted-foreground capitalize">
                          {member.role}
                          {member.specialty && ` • ${member.specialty}`}
                        </p>
                      </div>
                    </div>
                    <Badge variant={member.role === 'doctor' ? 'default' : 'secondary'}>
                      {member.role}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
            <Button variant="outline" className="w-full mt-4" onClick={() => navigate('/care-team')}>
              View Full Care Team
            </Button>
          </CardContent>
        </Card>

        {/* Upcoming Appointments */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Upcoming Appointments
            </CardTitle>
            <CardDescription>Your scheduled visits</CardDescription>
          </CardHeader>
          <CardContent>
            {upcomingAppointments.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No upcoming appointments</p>
            ) : (
              <div className="space-y-3">
                {upcomingAppointments.map((apt) => (
                  <div
                    key={apt.id}
                    className="flex items-center justify-between p-3 rounded-lg border bg-card"
                  >
                    <div>
                      <p className="font-medium">{apt.title}</p>
                      <p className="text-sm text-muted-foreground">{apt.provider_name}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">
                        {format(parseISO(apt.scheduled_at), 'MMM d')}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {format(parseISO(apt.scheduled_at), 'h:mm a')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <Button variant="outline" className="w-full mt-4" onClick={() => navigate('/appointments')}>
              View All Appointments
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
