import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { 
  Calendar, 
  Clock, 
  FileText, 
  ChevronRight,
  CheckCircle2,
  XCircle,
  PlayCircle,
  CalendarClock
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';

interface Visit {
  id: string;
  title: string;
  scheduled_at: string;
  status: string;
  notes: string | null;
  description: string | null;
  duration_minutes: number | null;
  caregiver_name?: string;
}

interface PatientVisitsTimelineProps {
  clientId: string;
}

export function PatientVisitsTimeline({ clientId }: PatientVisitsTimelineProps) {
  const navigate = useNavigate();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchVisits();
  }, [clientId]);

  const fetchVisits = async () => {
    try {
      const { data: visitsData, error: visitsError } = await supabase
        .from('visits')
        .select('id, title, scheduled_at, status, notes, description, duration_minutes, caregiver_id')
        .eq('client_id', clientId)
        .order('scheduled_at', { ascending: false });

      if (visitsError) throw visitsError;

      // Fetch caregiver profiles
      const caregiverIds = [...new Set((visitsData || []).map(v => v.caregiver_id).filter(Boolean))];
      
      let caregiverMap = new Map<string, string>();
      if (caregiverIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('user_id, first_name, last_name')
          .in('user_id', caregiverIds);

        if (profiles) {
          caregiverMap = new Map(
            profiles.map(p => [p.user_id, `${p.first_name} ${p.last_name}`])
          );
        }
      }

      setVisits(
        (visitsData || []).map(v => ({
          ...v,
          caregiver_name: v.caregiver_id ? caregiverMap.get(v.caregiver_id) : undefined,
        }))
      );
    } catch (error) {
      console.error('Error fetching visits:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusConfig = (status: string, scheduledAt: string) => {
    const visitDate = parseISO(scheduledAt);
    const now = new Date();
    
    // Compare only dates (year, month, day) ignoring time
    const visitDateOnly = new Date(visitDate.getFullYear(), visitDate.getMonth(), visitDate.getDate());
    const todayDateOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    const isVisitToday = visitDateOnly.getTime() === todayDateOnly.getTime();
    const isVisitFuture = visitDateOnly.getTime() > todayDateOnly.getTime();
    
    if (status === 'completed') {
      return { 
        icon: CheckCircle2, 
        color: 'text-green-600', 
        bgColor: 'bg-green-100',
        badge: 'default' as const,
        label: 'Completed'
      };
    }
    if (status === 'cancelled') {
      return { 
        icon: XCircle, 
        color: 'text-destructive', 
        bgColor: 'bg-destructive/10',
        badge: 'destructive' as const,
        label: 'Cancelled'
      };
    }
    if (status === 'in_progress') {
      return { 
        icon: PlayCircle, 
        color: 'text-blue-600', 
        bgColor: 'bg-blue-100',
        badge: 'secondary' as const,
        label: 'In Progress'
      };
    }
    if (isVisitToday) {
      return { 
        icon: CalendarClock, 
        color: 'text-primary', 
        bgColor: 'bg-primary/10',
        badge: 'default' as const,
        label: 'Today'
      };
    }
    if (isVisitFuture) {
      return { 
        icon: Calendar, 
        color: 'text-muted-foreground', 
        bgColor: 'bg-muted',
        badge: 'outline' as const,
        label: 'Upcoming'
      };
    }
    // Past but not completed
    return { 
      icon: Clock, 
      color: 'text-amber-600', 
      bgColor: 'bg-amber-100',
      badge: 'secondary' as const,
      label: 'Missed'
    };
  };

  const now = new Date();
  const todayDateOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  const upcomingVisits = visits.filter(v => {
    const visitDate = parseISO(v.scheduled_at);
    const visitDateOnly = new Date(visitDate.getFullYear(), visitDate.getMonth(), visitDate.getDate());
    return visitDateOnly.getTime() >= todayDateOnly.getTime(); // Today or future
  });
  const pastVisits = visits.filter(v => {
    const visitDate = parseISO(v.scheduled_at);
    const visitDateOnly = new Date(visitDate.getFullYear(), visitDate.getMonth(), visitDate.getDate());
    return visitDateOnly.getTime() < todayDateOnly.getTime(); // Before today
  });

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="h-5 w-5" />
          Visit Timeline
        </CardTitle>
        <CardDescription>
          Past and upcoming visits with notes
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-4">Loading visits...</p>
        ) : visits.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No visits recorded</p>
        ) : (
          <div className="space-y-6">
            {/* Upcoming Visits */}
            {upcomingVisits.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                  <CalendarClock className="h-4 w-4" />
                  Upcoming Visits ({upcomingVisits.length})
                </h4>
                <ScrollArea className={upcomingVisits.length > 3 ? 'h-[280px]' : ''}>
                  <div className="space-y-3 pr-4">
                    {upcomingVisits.map((visit) => {
                      const config = getStatusConfig(visit.status, visit.scheduled_at);
                      const StatusIcon = config.icon;
                      
                      return (
                        <div
                          key={visit.id}
                          className="relative pl-8 pb-4 last:pb-0"
                        >
                          {/* Timeline line */}
                          <div className="absolute left-3 top-6 bottom-0 w-px bg-border last:hidden" />
                          
                          {/* Timeline dot */}
                          <div className={`absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full ${config.bgColor}`}>
                            <StatusIcon className={`h-3.5 w-3.5 ${config.color}`} />
                          </div>
                          
                          <div className="rounded-lg border bg-card p-3 hover:bg-muted/50 transition-colors">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-medium truncate">{visit.title}</p>
                                  <Badge variant={config.badge}>{config.label}</Badge>
                                </div>
                                <p className="text-sm text-muted-foreground mt-1">
                                  {format(parseISO(visit.scheduled_at), 'EEEE, MMM d, yyyy • h:mm a')}
                                </p>
                                {visit.caregiver_name && (
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    Caregiver: {visit.caregiver_name}
                                  </p>
                                )}
                              </div>
                              <Button 
                                variant="ghost" 
                                size="icon"
                                onClick={() => navigate(`/visits/${visit.id}`)}
                              >
                                <ChevronRight className="h-4 w-4" />
                              </Button>
                            </div>
                            
                            {visit.description && (
                              <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                                {visit.description}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              </div>
            )}

            {upcomingVisits.length > 0 && pastVisits.length > 0 && (
              <Separator />
            )}

            {/* Past Visits */}
            {pastVisits.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  Past Visits ({pastVisits.length})
                </h4>
                <ScrollArea className={pastVisits.length > 3 ? 'h-[350px]' : ''}>
                  <div className="space-y-3 pr-4">
                    {pastVisits.map((visit) => {
                      const config = getStatusConfig(visit.status, visit.scheduled_at);
                      const StatusIcon = config.icon;
                      
                      return (
                        <div
                          key={visit.id}
                          className="relative pl-8 pb-4 last:pb-0"
                        >
                          {/* Timeline line */}
                          <div className="absolute left-3 top-6 bottom-0 w-px bg-border last:hidden" />
                          
                          {/* Timeline dot */}
                          <div className={`absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full ${config.bgColor}`}>
                            <StatusIcon className={`h-3.5 w-3.5 ${config.color}`} />
                          </div>
                          
                          <div className="rounded-lg border bg-card p-3 hover:bg-muted/50 transition-colors">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-medium truncate">{visit.title}</p>
                                  <Badge variant={config.badge}>{config.label}</Badge>
                                </div>
                                <p className="text-sm text-muted-foreground mt-1">
                                  {format(parseISO(visit.scheduled_at), 'EEEE, MMM d, yyyy • h:mm a')}
                                </p>
                                {visit.caregiver_name && (
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    Caregiver: {visit.caregiver_name}
                                  </p>
                                )}
                              </div>
                              <Button 
                                variant="ghost" 
                                size="icon"
                                onClick={() => navigate(`/visits/${visit.id}`)}
                              >
                                <ChevronRight className="h-4 w-4" />
                              </Button>
                            </div>
                            
                            {/* Visit Notes */}
                            {visit.notes && (
                              <div className="mt-3 p-2 rounded bg-muted/50 border-l-2 border-primary">
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                                  <FileText className="h-3 w-3" />
                                  <span>Visit Notes</span>
                                </div>
                                <p className="text-sm whitespace-pre-wrap line-clamp-3">
                                  {visit.notes}
                                </p>
                              </div>
                            )}
                            
                            {visit.description && !visit.notes && (
                              <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                                {visit.description}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
