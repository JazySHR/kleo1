import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ChevronLeft, ChevronRight, Plus, Clock, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, startOfWeek, endOfWeek, eachDayOfInterval, isSameDay, parseISO, addWeeks, subWeeks, isToday } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface CalendarVisit {
  id: string;
  title: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  client_name: string;
}

export default function CalendarView() {
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [visits, setVisits] = useState<CalendarVisit[]>([]);
  const [loading, setLoading] = useState(true);

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
  const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd });

  useEffect(() => {
    if (user) {
      fetchVisits();
    }
  }, [user, currentDate]);

  const fetchVisits = async () => {
    try {
      let query = supabase
        .from('visits')
        .select(`
          id,
          title,
          scheduled_at,
          duration_minutes,
          status,
          clients:client_id (first_name, last_name)
        `)
        .gte('scheduled_at', weekStart.toISOString())
        .lte('scheduled_at', weekEnd.toISOString())
        .order('scheduled_at', { ascending: true });

      if (role === 'caregiver') {
        query = query.eq('caregiver_id', user!.id);
      } else if (role === 'doctor') {
        query = query.eq('doctor_id', user!.id);
      }

      const { data } = await query;

      setVisits(data?.map(v => ({
        id: v.id,
        title: v.title,
        scheduled_at: v.scheduled_at,
        duration_minutes: v.duration_minutes,
        status: v.status,
        client_name: v.clients ? `${(v.clients as any).first_name} ${(v.clients as any).last_name}` : 'Unknown',
      })) || []);
    } catch (error) {
      console.error('Error fetching visits:', error);
    } finally {
      setLoading(false);
    }
  };

  const getVisitsForDay = (day: Date) => {
    return visits.filter(v => isSameDay(parseISO(v.scheduled_at), day));
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'default';
      case 'in_progress': return 'secondary';
      case 'cancelled': return 'destructive';
      default: return 'outline';
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Calendar</h1>
            <p className="text-muted-foreground">Your schedule and appointments</p>
          </div>
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            New Visit
          </Button>
        </div>

        {/* Week Navigation */}
        <div className="flex items-center justify-between">
          <Button variant="outline" onClick={() => setCurrentDate(subWeeks(currentDate, 1))}>
            <ChevronLeft className="h-4 w-4 mr-2" />
            Previous Week
          </Button>
          <h2 className="text-lg font-semibold">
            {format(weekStart, 'MMM d')} - {format(weekEnd, 'MMM d, yyyy')}
          </h2>
          <Button variant="outline" onClick={() => setCurrentDate(addWeeks(currentDate, 1))}>
            Next Week
            <ChevronRight className="h-4 w-4 ml-2" />
          </Button>
        </div>

        {/* Week Grid */}
        <div className="grid grid-cols-7 gap-4">
          {weekDays.map((day) => {
            const dayVisits = getVisitsForDay(day);
            const isCurrentDay = isToday(day);

            return (
              <Card
                key={day.toISOString()}
                className={cn(
                  'min-h-[200px]',
                  isCurrentDay && 'ring-2 ring-primary'
                )}
              >
                <CardHeader className="pb-2">
                  <CardTitle className={cn(
                    'text-sm',
                    isCurrentDay && 'text-primary'
                  )}>
                    {format(day, 'EEE')}
                  </CardTitle>
                  <CardDescription className={cn(
                    'text-2xl font-bold',
                    isCurrentDay && 'text-primary'
                  )}>
                    {format(day, 'd')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {dayVisits.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No visits</p>
                  ) : (
                    dayVisits.map((visit) => (
                      <div
                        key={visit.id}
                        className="p-2 rounded-md bg-primary/10 hover:bg-primary/20 cursor-pointer transition-colors"
                        onClick={() => navigate(`/visits/${visit.id}`)}
                      >
                        <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                          <Clock className="h-3 w-3" />
                          {format(parseISO(visit.scheduled_at), 'h:mm a')}
                        </div>
                        <p className="text-sm font-medium line-clamp-1">{visit.title}</p>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                          <Users className="h-3 w-3" />
                          {visit.client_name}
                        </div>
                        <Badge
                          variant={getStatusColor(visit.status) as any}
                          className="mt-2 text-xs"
                        >
                          {visit.status}
                        </Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </AppLayout>
  );
}
