import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { 
  ArrowLeft, Clock, Calendar, MapPin, Users, CheckCircle, XCircle, Play, 
  Pause, Phone, MessageSquare, CalendarClock, Smile, Meh, Frown, 
  ThumbsUp, ThumbsDown
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { VisitTasks } from '@/components/visits/VisitTasks';
import { VisitNotes } from '@/components/visits/VisitNotes';
import { cn } from '@/lib/utils';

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

type MoodType = 'great' | 'good' | 'neutral' | 'poor' | 'bad' | null;

const moodOptions: { value: MoodType; icon: React.ReactNode; label: string; color: string }[] = [
  { value: 'great', icon: <ThumbsUp className="h-5 w-5" />, label: 'Great', color: 'text-green-500 bg-green-500/10 border-green-500/30' },
  { value: 'good', icon: <Smile className="h-5 w-5" />, label: 'Good', color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30' },
  { value: 'neutral', icon: <Meh className="h-5 w-5" />, label: 'Neutral', color: 'text-yellow-500 bg-yellow-500/10 border-yellow-500/30' },
  { value: 'poor', icon: <Frown className="h-5 w-5" />, label: 'Poor', color: 'text-orange-500 bg-orange-500/10 border-orange-500/30' },
  { value: 'bad', icon: <ThumbsDown className="h-5 w-5" />, label: 'Bad', color: 'text-red-500 bg-red-500/10 border-red-500/30' },
];

export default function VisitDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [visit, setVisit] = useState<VisitDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [patientMood, setPatientMood] = useState<MoodType>(null);
  
  // Time tracking state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (id) {
      fetchVisitDetails();
    }
  }, [id]);

  // Timer effect
  useEffect(() => {
    if (isTimerRunning) {
      startTimeRef.current = Date.now() - elapsedTime * 1000;
      timerRef.current = setInterval(() => {
        if (startTimeRef.current) {
          setElapsedTime(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [isTimerRunning]);

  // Auto-start timer when visit is in progress
  useEffect(() => {
    if (visit?.status === 'in_progress' && !isTimerRunning) {
      setIsTimerRunning(true);
    }
  }, [visit?.status]);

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
      
      // Handle timer based on status
      if (newStatus === 'in_progress') {
        setIsTimerRunning(true);
      } else if (newStatus === 'completed' || newStatus === 'cancelled') {
        setIsTimerRunning(false);
      }
      
      toast({ title: `Visit marked as ${newStatus}` });
    } catch (error) {
      console.error('Error updating visit:', error);
      toast({ title: 'Failed to update visit', variant: 'destructive' });
    }
  };

  const handleRescheduleRequest = () => {
    if (visit?.patient?.phone) {
      toast({ 
        title: 'Reschedule request sent',
        description: `Patient ${visit.patient.first_name} will be notified about rescheduling.`
      });
    } else {
      toast({ 
        title: 'No phone number',
        description: 'Patient has no phone number on file.',
        variant: 'destructive'
      });
    }
  };

  const handleCall = () => {
    if (visit?.patient?.phone) {
      window.location.href = `tel:${visit.patient.phone}`;
    }
  };

  const handleMessage = () => {
    if (visit?.patient?.phone) {
      window.location.href = `sms:${visit.patient.phone}`;
    } else {
      toast({ 
        title: 'No phone number',
        description: 'Patient has no phone number on file.',
        variant: 'destructive'
      });
    }
  };

  const formatElapsedTime = useCallback((seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }, []);

  const toggleTimer = () => {
    setIsTimerRunning(prev => !prev);
  };

  const resetTimer = () => {
    setIsTimerRunning(false);
    setElapsedTime(0);
    startTimeRef.current = null;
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
        {/* Header with Actions */}
        <div className="flex flex-col gap-4">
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

          {/* Top Action Bar */}
          <Card className="border-primary/20 bg-gradient-to-r from-primary/5 to-transparent">
            <CardContent className="p-4">
              <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                {/* Time Tracker */}
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2 bg-background rounded-lg px-4 py-2 border">
                    <Clock className="h-5 w-5 text-primary" />
                    <span className="font-mono text-xl font-bold text-foreground">
                      {formatElapsedTime(elapsedTime)}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      variant={isTimerRunning ? "secondary" : "default"} 
                      size="sm"
                      onClick={toggleTimer}
                    >
                      {isTimerRunning ? (
                        <>
                          <Pause className="h-4 w-4 mr-1" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 mr-1" />
                          Start
                        </>
                      )}
                    </Button>
                    <Button variant="outline" size="sm" onClick={resetTimer}>
                      Reset
                    </Button>
                  </div>
                </div>

                {/* Patient Mood */}
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground mr-2">Patient Mood:</span>
                  <div className="flex gap-1">
                    {moodOptions.map((mood) => (
                      <button
                        key={mood.value}
                        onClick={() => setPatientMood(mood.value)}
                        className={cn(
                          "p-2 rounded-lg border-2 transition-all hover:scale-110",
                          patientMood === mood.value 
                            ? mood.color
                            : "border-transparent text-muted-foreground hover:text-foreground"
                        )}
                        title={mood.label}
                      >
                        {mood.icon}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap gap-2">
                  {visit.status === 'scheduled' && (
                    <>
                      <Button onClick={() => updateVisitStatus('in_progress')} size="sm">
                        <Play className="h-4 w-4 mr-1" />
                        Start Visit
                      </Button>
                      <Button variant="outline" size="sm" onClick={handleRescheduleRequest}>
                        <CalendarClock className="h-4 w-4 mr-1" />
                        Ask to Reschedule
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => updateVisitStatus('cancelled')}>
                        <XCircle className="h-4 w-4 mr-1" />
                        Cancel
                      </Button>
                    </>
                  )}
                  {visit.status === 'in_progress' && (
                    <>
                      <Button onClick={() => updateVisitStatus('completed')} size="sm">
                        <CheckCircle className="h-4 w-4 mr-1" />
                        Complete Visit
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => updateVisitStatus('cancelled')}>
                        <XCircle className="h-4 w-4 mr-1" />
                        Cancel
                      </Button>
                    </>
                  )}
                  {(visit.status === 'completed' || visit.status === 'cancelled') && (
                    <Button variant="outline" size="sm" onClick={() => updateVisitStatus('scheduled')}>
                      <Clock className="h-4 w-4 mr-1" />
                      Reschedule
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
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

          {/* Patient Information with Contact Options */}
          {visit.patient && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Patient
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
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

                {/* Contact Actions */}
                <div className="flex gap-2 pt-2">
                  <Button 
                    variant="outline" 
                    className="flex-1"
                    onClick={handleCall}
                    disabled={!visit.patient.phone}
                  >
                    <Phone className="h-4 w-4 mr-2" />
                    Call
                  </Button>
                  <Button 
                    variant="outline" 
                    className="flex-1"
                    onClick={handleMessage}
                    disabled={!visit.patient.phone}
                  >
                    <MessageSquare className="h-4 w-4 mr-2" />
                    Message
                  </Button>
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
        </div>
      </div>
    </AppLayout>
  );
}
