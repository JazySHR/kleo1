import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ArrowLeft, Clock, Calendar, MapPin, Users, FileText, CheckCircle, XCircle, Play } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { VisitTasks } from '@/components/visits/VisitTasks';
import { VisitNotes } from '@/components/visits/VisitNotes';

interface VisitDetails {
  id: string;
  title: string;
  description?: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  notes?: string;
  patient: {
    id: string;
    first_name: string;
    last_name: string;
    address?: string;
    phone?: string;
  } | null;
}

export default function VisitDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [visit, setVisit] = useState<VisitDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      fetchVisitDetails();
    }
  }, [id]);

  const fetchVisitDetails = async () => {
    try {
      const { data, error } = await supabase
        .from('visits')
        .select(`
          id,
          title,
          description,
          scheduled_at,
          duration_minutes,
          status,
          notes,
          clients:client_id (
            id,
            first_name,
            last_name,
            address,
            phone
          )
        `)
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setVisit({
          id: data.id,
          title: data.title,
          description: data.description,
          scheduled_at: data.scheduled_at,
          duration_minutes: data.duration_minutes,
          status: data.status,
          notes: data.notes,
          patient: data.clients ? {
            id: (data.clients as any).id,
            first_name: (data.clients as any).first_name,
            last_name: (data.clients as any).last_name,
            address: (data.clients as any).address,
            phone: (data.clients as any).phone,
          } : null,
        });
      }
    } catch (error) {
      console.error('Error fetching visit details:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateVisitStatus = async (newStatus: string) => {
    try {
      const { error } = await supabase
        .from('visits')
        .update({ status: newStatus })
        .eq('id', id);

      if (error) throw error;

      setVisit(prev => prev ? { ...prev, status: newStatus } : null);
      toast({ title: `Visit marked as ${newStatus}` });
    } catch (error) {
      console.error('Error updating visit:', error);
      toast({ title: 'Failed to update visit', variant: 'destructive' });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'default';
      case 'in_progress': return 'secondary';
      case 'cancelled': return 'destructive';
      default: return 'outline';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle className="h-4 w-4" />;
      case 'in_progress': return <Play className="h-4 w-4" />;
      case 'cancelled': return <XCircle className="h-4 w-4" />;
      default: return <Clock className="h-4 w-4" />;
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">Loading visit details...</p>
        </div>
      </AppLayout>
    );
  }

  if (!visit) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center h-64">
          <p className="text-muted-foreground mb-4">Visit not found</p>
          <Button onClick={() => navigate('/calendar')}>Back to Calendar</Button>
        </div>
      </AppLayout>
    );
  }

  const handleNotesUpdated = (newNotes: string) => {
    setVisit(prev => prev ? { ...prev, notes: newNotes } : null);
  };

  const scheduledDate = parseISO(visit.scheduled_at);
  const endTime = new Date(scheduledDate.getTime() + visit.duration_minutes * 60000);

  return (
    <AppLayout>
      <div className="space-y-6 max-w-4xl">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-foreground">{visit.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant={getStatusColor(visit.status) as any} className="flex items-center gap-1">
                {getStatusIcon(visit.status)}
                {visit.status}
              </Badge>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Visit Details */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                Visit Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Date</p>
                    <p className="font-medium">{format(scheduledDate, 'EEEE, MMMM d, yyyy')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Time</p>
                    <p className="font-medium">
                      {format(scheduledDate, 'h:mm a')} - {format(endTime, 'h:mm a')}
                      <span className="text-muted-foreground ml-2">({visit.duration_minutes} min)</span>
                    </p>
                  </div>
                </div>
              </div>

              {visit.description && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-muted-foreground mb-1">Description</p>
                  <p className="text-sm">{visit.description}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Patient Information */}
          {visit.patient && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Patient
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div 
                  className="flex items-center gap-4 p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
                  onClick={() => navigate(`/patients/${visit.patient!.id}`)}
                >
                  <Avatar className="h-12 w-12">
                    <AvatarFallback className="bg-primary/10 text-primary">
                      {visit.patient.first_name[0]}{visit.patient.last_name[0]}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <p className="font-medium">{visit.patient.first_name} {visit.patient.last_name}</p>
                    {visit.patient.address && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <MapPin className="h-3 w-3" />
                        {visit.patient.address}
                      </p>
                    )}
                    {visit.patient.phone && (
                      <p className="text-sm text-muted-foreground mt-1">{visit.patient.phone}</p>
                    )}
                  </div>
                  <Button variant="outline" size="sm">View</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Visit Notes with Audio Recording */}
          <VisitNotes 
            visitId={visit.id} 
            initialNotes={visit.notes} 
            onNotesUpdated={handleNotesUpdated}
          />

          {/* Patient Tasks */}
          {visit.patient && (
            <VisitTasks 
              visitId={visit.id}
              clientId={visit.patient.id}
              patientName={`${visit.patient.first_name} ${visit.patient.last_name}`}
            />
          )}

          {/* Actions */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Actions</CardTitle>
              <CardDescription>Update visit status</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3">
                {visit.status === 'scheduled' && (
                  <>
                    <Button onClick={() => updateVisitStatus('in_progress')}>
                      <Play className="h-4 w-4 mr-2" />
                      Start Visit
                    </Button>
                    <Button variant="outline" onClick={() => updateVisitStatus('cancelled')}>
                      <XCircle className="h-4 w-4 mr-2" />
                      Cancel Visit
                    </Button>
                  </>
                )}
                {visit.status === 'in_progress' && (
                  <Button onClick={() => updateVisitStatus('completed')}>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Complete Visit
                  </Button>
                )}
                {(visit.status === 'completed' || visit.status === 'cancelled') && (
                  <Button variant="outline" onClick={() => updateVisitStatus('scheduled')}>
                    <Clock className="h-4 w-4 mr-2" />
                    Reschedule
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}
