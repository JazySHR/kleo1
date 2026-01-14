import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Link2, Plus, Trash2, Stethoscope, UserCheck, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Client {
  id: string;
  first_name: string;
  last_name: string;
}

interface Profile {
  user_id: string;
  first_name: string;
  last_name: string;
}

interface DoctorAssignment {
  id: string;
  client_id: string;
  doctor_id: string;
  specialty: string | null;
  is_primary: boolean | null;
  client?: Client;
  doctor?: Profile;
}

interface CaregiverAssignment {
  id: string;
  client_id: string;
  caregiver_id: string;
  is_primary: boolean | null;
  client?: Client;
  caregiver?: Profile;
}

export function AdminAssignmentsTab() {
  const { toast } = useToast();
  const [doctorAssignments, setDoctorAssignments] = useState<DoctorAssignment[]>([]);
  const [caregiverAssignments, setCaregiverAssignments] = useState<CaregiverAssignment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [doctors, setDoctors] = useState<Profile[]>([]);
  const [caregivers, setCaregivers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  // Doctor assignment dialog
  const [doctorDialogOpen, setDoctorDialogOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<string>('');
  const [selectedDoctor, setSelectedDoctor] = useState<string>('');
  const [specialty, setSpecialty] = useState<string>('');

  // Caregiver assignment dialog
  const [caregiverDialogOpen, setCaregiverDialogOpen] = useState(false);
  const [selectedClientForCaregiver, setSelectedClientForCaregiver] = useState<string>('');
  const [selectedCaregiver, setSelectedCaregiver] = useState<string>('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      // Fetch clients
      const { data: clientsData } = await supabase
        .from('clients')
        .select('id, first_name, last_name')
        .order('last_name', { ascending: true });
      setClients(clientsData || []);

      // Fetch doctor user_ids
      const { data: doctorRoles } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'doctor');
      
      if (doctorRoles && doctorRoles.length > 0) {
        const { data: doctorProfiles } = await supabase
          .from('profiles')
          .select('user_id, first_name, last_name')
          .in('user_id', doctorRoles.map(r => r.user_id));
        setDoctors(doctorProfiles || []);
      }

      // Fetch caregiver user_ids
      const { data: caregiverRoles } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'caregiver');
      
      if (caregiverRoles && caregiverRoles.length > 0) {
        const { data: caregiverProfiles } = await supabase
          .from('profiles')
          .select('user_id, first_name, last_name')
          .in('user_id', caregiverRoles.map(r => r.user_id));
        setCaregivers(caregiverProfiles || []);
      }

      // Fetch doctor assignments
      const { data: docAssignments } = await supabase
        .from('doctor_client_assignments')
        .select('*');
      
      // Fetch caregiver assignments
      const { data: careAssignments } = await supabase
        .from('caregiver_client_assignments')
        .select('*');

      // Map client and doctor/caregiver info
      const clientMap = new Map((clientsData || []).map(c => [c.id, c]));
      const doctorMap = new Map((doctorRoles && doctorRoles.length > 0 ? (await supabase.from('profiles').select('user_id, first_name, last_name').in('user_id', doctorRoles.map(r => r.user_id))).data || [] : []).map((d: Profile) => [d.user_id, d]));
      const caregiverMap = new Map((caregiverRoles && caregiverRoles.length > 0 ? (await supabase.from('profiles').select('user_id, first_name, last_name').in('user_id', caregiverRoles.map(r => r.user_id))).data || [] : []).map((c: Profile) => [c.user_id, c]));

      setDoctorAssignments((docAssignments || []).map(a => ({
        ...a,
        client: clientMap.get(a.client_id),
        doctor: doctorMap.get(a.doctor_id),
      })));

      setCaregiverAssignments((careAssignments || []).map(a => ({
        ...a,
        client: clientMap.get(a.client_id),
        caregiver: caregiverMap.get(a.caregiver_id),
      })));

    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const assignDoctor = async () => {
    if (!selectedClient || !selectedDoctor) {
      toast({ title: 'Please select both a patient and a doctor', variant: 'destructive' });
      return;
    }

    try {
      const { error } = await supabase
        .from('doctor_client_assignments')
        .insert({
          client_id: selectedClient,
          doctor_id: selectedDoctor,
          specialty: specialty || null,
        });

      if (error) throw error;

      toast({ title: 'Doctor assigned successfully' });
      setDoctorDialogOpen(false);
      setSelectedClient('');
      setSelectedDoctor('');
      setSpecialty('');
      fetchData();
    } catch (error: any) {
      console.error('Error assigning doctor:', error);
      toast({ title: error.message || 'Failed to assign doctor', variant: 'destructive' });
    }
  };

  const assignCaregiver = async () => {
    if (!selectedClientForCaregiver || !selectedCaregiver) {
      toast({ title: 'Please select both a patient and a caregiver', variant: 'destructive' });
      return;
    }

    try {
      const { error } = await supabase
        .from('caregiver_client_assignments')
        .insert({
          client_id: selectedClientForCaregiver,
          caregiver_id: selectedCaregiver,
        });

      if (error) throw error;

      toast({ title: 'Caregiver assigned successfully' });
      setCaregiverDialogOpen(false);
      setSelectedClientForCaregiver('');
      setSelectedCaregiver('');
      fetchData();
    } catch (error: any) {
      console.error('Error assigning caregiver:', error);
      toast({ title: error.message || 'Failed to assign caregiver', variant: 'destructive' });
    }
  };

  const removeDoctorAssignment = async (id: string) => {
    try {
      const { error } = await supabase
        .from('doctor_client_assignments')
        .delete()
        .eq('id', id);

      if (error) throw error;
      toast({ title: 'Assignment removed' });
      fetchData();
    } catch (error) {
      console.error('Error removing assignment:', error);
      toast({ title: 'Failed to remove assignment', variant: 'destructive' });
    }
  };

  const removeCaregiverAssignment = async (id: string) => {
    try {
      const { error } = await supabase
        .from('caregiver_client_assignments')
        .delete()
        .eq('id', id);

      if (error) throw error;
      toast({ title: 'Assignment removed' });
      fetchData();
    } catch (error) {
      console.error('Error removing assignment:', error);
      toast({ title: 'Failed to remove assignment', variant: 'destructive' });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Link2 className="h-5 w-5" />
          Assignments
        </CardTitle>
        <CardDescription>Manage doctor and caregiver assignments to patients</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="doctors" className="space-y-4">
          <TabsList>
            <TabsTrigger value="doctors" className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4" />
              Doctor Assignments ({doctorAssignments.length})
            </TabsTrigger>
            <TabsTrigger value="caregivers" className="flex items-center gap-2">
              <UserCheck className="h-4 w-4" />
              Caregiver Assignments ({caregiverAssignments.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="doctors" className="space-y-4">
            <div className="flex justify-end">
              <Dialog open={doctorDialogOpen} onOpenChange={setDoctorDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Assign Doctor
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Assign Doctor to Patient</DialogTitle>
                    <DialogDescription>Select a patient and doctor to create an assignment</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label>Patient</Label>
                      <Select value={selectedClient} onValueChange={setSelectedClient}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a patient..." />
                        </SelectTrigger>
                        <SelectContent>
                          {clients.map(c => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.first_name} {c.last_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Doctor</Label>
                      <Select value={selectedDoctor} onValueChange={setSelectedDoctor}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a doctor..." />
                        </SelectTrigger>
                        <SelectContent>
                          {doctors.map(d => (
                            <SelectItem key={d.user_id} value={d.user_id}>
                              Dr. {d.first_name} {d.last_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Specialty (optional)</Label>
                      <Input
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        placeholder="e.g., Cardiology, Neurology"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setDoctorDialogOpen(false)}>Cancel</Button>
                    <Button onClick={assignDoctor}>Assign</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            {loading ? (
              <p className="text-center text-muted-foreground py-8">Loading...</p>
            ) : doctorAssignments.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No doctor assignments yet</p>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Patient</TableHead>
                      <TableHead>Doctor</TableHead>
                      <TableHead>Specialty</TableHead>
                      <TableHead className="w-20">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {doctorAssignments.map((assignment) => (
                      <TableRow key={assignment.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-muted-foreground" />
                            {assignment.client?.first_name} {assignment.client?.last_name}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Stethoscope className="h-4 w-4 text-muted-foreground" />
                            Dr. {assignment.doctor?.first_name} {assignment.doctor?.last_name}
                          </div>
                        </TableCell>
                        <TableCell>
                          {assignment.specialty ? (
                            <Badge variant="secondary">{assignment.specialty}</Badge>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeDoctorAssignment(assignment.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="caregivers" className="space-y-4">
            <div className="flex justify-end">
              <Dialog open={caregiverDialogOpen} onOpenChange={setCaregiverDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Assign Caregiver
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Assign Caregiver to Patient</DialogTitle>
                    <DialogDescription>Select a patient and caregiver to create an assignment</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label>Patient</Label>
                      <Select value={selectedClientForCaregiver} onValueChange={setSelectedClientForCaregiver}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a patient..." />
                        </SelectTrigger>
                        <SelectContent>
                          {clients.map(c => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.first_name} {c.last_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Caregiver</Label>
                      <Select value={selectedCaregiver} onValueChange={setSelectedCaregiver}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a caregiver..." />
                        </SelectTrigger>
                        <SelectContent>
                          {caregivers.map(c => (
                            <SelectItem key={c.user_id} value={c.user_id}>
                              {c.first_name} {c.last_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setCaregiverDialogOpen(false)}>Cancel</Button>
                    <Button onClick={assignCaregiver}>Assign</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            {loading ? (
              <p className="text-center text-muted-foreground py-8">Loading...</p>
            ) : caregiverAssignments.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No caregiver assignments yet</p>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Patient</TableHead>
                      <TableHead>Caregiver</TableHead>
                      <TableHead className="w-20">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {caregiverAssignments.map((assignment) => (
                      <TableRow key={assignment.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-muted-foreground" />
                            {assignment.client?.first_name} {assignment.client?.last_name}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <UserCheck className="h-4 w-4 text-muted-foreground" />
                            {assignment.caregiver?.first_name} {assignment.caregiver?.last_name}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeCaregiverAssignment(assignment.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
