import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, Plus, Stethoscope, Mail, Phone, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getDoctorAvatar } from '@/lib/doctorAvatars';

interface Doctor {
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

export function AdminDoctorsTab() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  
  // New doctor form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [creating, setCreating] = useState(false);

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
      const doctorsWithStats: Doctor[] = (profiles || []).map(p => ({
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

  const createDoctor = async () => {
    if (!email.trim() || !password.trim() || !firstName.trim() || !lastName.trim()) {
      toast({ title: 'Please fill in all required fields', variant: 'destructive' });
      return;
    }

    setCreating(true);
    try {
      // Create user via Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: firstName,
            last_name: lastName,
            role: 'doctor',
          },
        },
      });

      if (authError) throw authError;

      if (authData.user) {
        // Update profile with phone if provided
        if (phone) {
          await supabase
            .from('profiles')
            .update({ phone })
            .eq('user_id', authData.user.id);
        }
      }

      toast({ title: 'Doctor account created successfully' });
      setDialogOpen(false);
      resetForm();
      // Wait a bit for trigger to create profile
      setTimeout(() => fetchDoctors(), 1000);
    } catch (error: any) {
      console.error('Error creating doctor:', error);
      toast({ title: error.message || 'Failed to create doctor', variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  const resetForm = () => {
    setEmail('');
    setPassword('');
    setFirstName('');
    setLastName('');
    setPhone('');
  };

  const filteredDoctors = doctors.filter(doctor =>
    `${doctor.first_name} ${doctor.last_name}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
    doctor.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    doctor.specialties.some(s => s.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Stethoscope className="h-5 w-5" />
          All Doctors ({doctors.length})
        </CardTitle>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Doctor
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Doctor</DialogTitle>
              <DialogDescription>Create a new doctor account in the system</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="firstName">First Name *</Label>
                  <Input
                    id="firstName"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="John"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Last Name *</Label>
                  <Input
                    id="lastName"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Smith"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="doctor@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password *</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input
                  id="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 234 567 890"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button onClick={createDoctor} disabled={creating}>
                {creating ? 'Creating...' : 'Create Doctor'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search doctors..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          {loading ? (
            <p className="text-center text-muted-foreground py-8">Loading doctors...</p>
          ) : filteredDoctors.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No doctors found</p>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Specialties</TableHead>
                    <TableHead>Patients</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDoctors.map((doctor) => (
                    <TableRow 
                      key={doctor.id} 
                      className="cursor-pointer hover:bg-accent/50"
                      onClick={() => navigate(`/doctors/${doctor.user_id}`)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={getDoctorAvatar(doctor.first_name) || doctor.avatar_url || undefined} />
                            <AvatarFallback className="bg-primary/10 text-primary text-xs">
                              {doctor.first_name[0]}{doctor.last_name[0]}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-medium">Dr. {doctor.first_name} {doctor.last_name}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <p className="text-sm flex items-center gap-1">
                            <Mail className="h-3 w-3" />
                            {doctor.email}
                          </p>
                          {doctor.phone && (
                            <p className="text-sm text-muted-foreground flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {doctor.phone}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {doctor.specialties.length > 0 ? (
                            doctor.specialties.slice(0, 2).map(s => (
                              <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>
                            ))
                          ) : (
                            <span className="text-sm text-muted-foreground">None assigned</span>
                          )}
                          {doctor.specialties.length > 2 && (
                            <Badge variant="outline" className="text-xs">+{doctor.specialties.length - 2}</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-muted-foreground" />
                          <span>{doctor.patient_count}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
