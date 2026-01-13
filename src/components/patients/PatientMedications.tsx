import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Pill, Plus, Trash2, Loader2, Clock } from 'lucide-react';

interface Medication {
  id: string;
  name: string;
  dosage: string | null;
  frequency: string;
  instructions: string | null;
  is_active: boolean;
  start_date: string | null;
}

interface PatientMedicationsProps {
  clientId: string;
}

const FREQUENCY_OPTIONS = [
  { value: 'once_daily', label: 'Once daily' },
  { value: 'twice_daily', label: 'Twice daily' },
  { value: 'three_times_daily', label: 'Three times daily' },
  { value: 'four_times_daily', label: 'Four times daily' },
  { value: 'every_morning', label: 'Every morning' },
  { value: 'every_evening', label: 'Every evening' },
  { value: 'with_meals', label: 'With meals' },
  { value: 'before_bed', label: 'Before bed' },
  { value: 'as_needed', label: 'As needed' },
  { value: 'weekly', label: 'Weekly' },
];

export function PatientMedications({ clientId }: PatientMedicationsProps) {
  const [medications, setMedications] = useState<Medication[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newMed, setNewMed] = useState({
    name: '',
    dosage: '',
    frequency: '',
    instructions: '',
  });

  useEffect(() => {
    fetchMedications();
  }, [clientId]);

  const fetchMedications = async () => {
    try {
      const { data, error } = await supabase
        .from('medications')
        .select('*')
        .eq('client_id', clientId)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setMedications(data || []);
    } catch (error) {
      console.error('Error fetching medications:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddMedication = async () => {
    if (!newMed.name || !newMed.frequency) {
      toast.error('Please fill in medication name and frequency');
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from('medications')
        .insert({
          client_id: clientId,
          name: newMed.name,
          dosage: newMed.dosage || null,
          frequency: newMed.frequency,
          instructions: newMed.instructions || null,
          start_date: new Date().toISOString().split('T')[0],
        });

      if (error) throw error;

      toast.success('Medication added');
      setNewMed({ name: '', dosage: '', frequency: '', instructions: '' });
      setDialogOpen(false);
      fetchMedications();
    } catch (error: any) {
      console.error('Error adding medication:', error);
      toast.error(error.message || 'Failed to add medication');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMedication = async (id: string) => {
    try {
      const { error } = await supabase
        .from('medications')
        .update({ is_active: false, end_date: new Date().toISOString().split('T')[0] })
        .eq('id', id);

      if (error) throw error;

      toast.success('Medication removed');
      fetchMedications();
    } catch (error: any) {
      console.error('Error removing medication:', error);
      toast.error('Failed to remove medication');
    }
  };

  const getFrequencyLabel = (value: string) => {
    return FREQUENCY_OPTIONS.find(f => f.value === value)?.label || value;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Pill className="h-5 w-5" />
              Medications
            </CardTitle>
            <CardDescription>Current medications and dosages</CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-2" />
                Add
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Medication</DialogTitle>
                <DialogDescription>
                  Add a new medication to the patient's list
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="med-name">Medication Name *</Label>
                  <Input
                    id="med-name"
                    placeholder="e.g., Lisinopril"
                    value={newMed.name}
                    onChange={(e) => setNewMed({ ...newMed, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="med-dosage">Dosage</Label>
                  <Input
                    id="med-dosage"
                    placeholder="e.g., 10mg"
                    value={newMed.dosage}
                    onChange={(e) => setNewMed({ ...newMed, dosage: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="med-frequency">Frequency *</Label>
                  <Select
                    value={newMed.frequency}
                    onValueChange={(value) => setNewMed({ ...newMed, frequency: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select frequency" />
                    </SelectTrigger>
                    <SelectContent>
                      {FREQUENCY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="med-instructions">Instructions</Label>
                  <Textarea
                    id="med-instructions"
                    placeholder="e.g., Take with food"
                    value={newMed.instructions}
                    onChange={(e) => setNewMed({ ...newMed, instructions: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAddMedication} disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Add Medication
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : medications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Pill className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">No active medications</p>
            <p className="text-xs text-muted-foreground mt-1">
              Click Add to record medications
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {medications.map((med) => (
              <div
                key={med.id}
                className="flex items-start justify-between p-4 rounded-lg border bg-card"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{med.name}</p>
                    {med.dosage && (
                      <Badge variant="secondary" className="text-xs">
                        {med.dosage}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{getFrequencyLabel(med.frequency)}</span>
                  </div>
                  {med.instructions && (
                    <p className="text-sm text-muted-foreground mt-1">
                      {med.instructions}
                    </p>
                  )}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => handleRemoveMedication(med.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}