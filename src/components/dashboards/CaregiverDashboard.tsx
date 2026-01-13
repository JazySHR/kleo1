import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Calendar, MessageSquare, ClipboardList, Users, Clock, AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, isToday, isTomorrow, parseISO, startOfDay, endOfDay, addDays, isSameDay } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface DashboardStats {
  openTasks: number;
  unreadMessages: number;
  todayVisits: number;
  overdueItems: number;
}

interface VisitItem {
  id: string;
  title: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  patient_name: string;
}

interface RecentTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  due_date: string | null;
  patient_name?: string;
}

export function CaregiverDashboard() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats>({
    openTasks: 0,
    unreadMessages: 0,
    todayVisits: 0,
    overdueItems: 0,
  });
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [visits, setVisits] = useState<VisitItem[]>([]);
  const [recentTasks, setRecentTasks] = useState<RecentTask[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchDashboardData();
    }
  }, [user, selectedDate]);

  const fetchDashboardData = async () => {
    try {
      // Fetch tasks with patient info
      const { data: tasks } = await supabase
        .from('tasks')
        .select(`
          *,
          clients:client_id (first_name, last_name)
        `)
        .eq('assigned_to', user!.id)
        .neq('status', 'completed')
        .order('due_date', { ascending: true })
        .limit(5);

      // Fetch visits for selected date
      const dayStart = startOfDay(selectedDate);
      const dayEnd = endOfDay(selectedDate);

      const { data: dayVisits } = await supabase
        .from('visits')
        .select(`
          id,
          title,
          scheduled_at,
          duration_minutes,
          status,
          clients:client_id (first_name, last_name)
        `)
        .eq('caregiver_id', user!.id)
        .gte('scheduled_at', dayStart.toISOString())
        .lte('scheduled_at', dayEnd.toISOString())
        .order('scheduled_at', { ascending: true });

      // Fetch today's visits for stats
      const todayStart = startOfDay(new Date());
      const todayEnd = endOfDay(new Date());
      
      const { data: todayVisits } = await supabase
        .from('visits')
        .select('id')
        .eq('caregiver_id', user!.id)
        .gte('scheduled_at', todayStart.toISOString())
        .lte('scheduled_at', todayEnd.toISOString());

      // Fetch unread messages count
      const { data: unreadMessages } = await supabase
        .from('messages')
        .select('id, thread_id')
        .neq('sender_id', user!.id)
        .eq('is_read', false);

      // Calculate stats
      const openTasks = tasks?.filter(t => t.status !== 'completed').length || 0;
      const overdueItems = tasks?.filter(t => 
        t.due_date && new Date(t.due_date) < new Date() && t.status !== 'completed'
      ).length || 0;

      setStats({
        openTasks,
        unreadMessages: unreadMessages?.length || 0,
        todayVisits: todayVisits?.length || 0,
        overdueItems,
      });

      setRecentTasks(tasks?.map(t => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        due_date: t.due_date,
        patient_name: t.clients ? `${(t.clients as any).first_name} ${(t.clients as any).last_name}` : undefined,
      })) || []);

      setVisits(dayVisits?.map(v => ({
        id: v.id,
        title: v.title,
        scheduled_at: v.scheduled_at,
        duration_minutes: v.duration_minutes,
        status: v.status,
        patient_name: v.clients ? `${(v.clients as any).first_name} ${(v.clients as any).last_name}` : 'Unknown',
      })) || []);

    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'destructive';
      case 'high': return 'destructive';
      case 'medium': return 'secondary';
      default: return 'outline';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-500';
      case 'in_progress': return 'bg-blue-500';
      case 'cancelled': return 'bg-gray-400';
      default: return 'bg-primary';
    }
  };

  const getDateLabel = () => {
    if (isToday(selectedDate)) return 'Today';
    if (isTomorrow(selectedDate)) return 'Tomorrow';
    return format(selectedDate, 'EEEE, MMM d');
  };

  // Generate time slots for the calendar
  const timeSlots = Array.from({ length: 12 }, (_, i) => i + 7); // 7 AM to 6 PM

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, {profile?.first_name}
        </h1>
        <p className="text-muted-foreground">Here's what's happening today</p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Open Tasks</CardTitle>
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.openTasks}</div>
            <p className="text-xs text-muted-foreground">Tasks pending completion</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Unread Messages</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.unreadMessages}</div>
            <p className="text-xs text-muted-foreground">New communications</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Today's Visits</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.todayVisits}</div>
            <p className="text-xs text-muted-foreground">Scheduled for today</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Overdue</CardTitle>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{stats.overdueItems}</div>
            <p className="text-xs text-muted-foreground">Items need attention</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Calendar View - Takes 2 columns */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Schedule
                </CardTitle>
                <CardDescription>{getDateLabel()}</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  size="icon"
                  onClick={() => setSelectedDate(addDays(selectedDate, -1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant={isToday(selectedDate) ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedDate(new Date())}
                >
                  Today
                </Button>
                <Button 
                  variant="outline" 
                  size="icon"
                  onClick={() => setSelectedDate(addDays(selectedDate, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="relative">
              {/* Time slots */}
              <div className="space-y-0">
                {timeSlots.map((hour) => {
                  const hourVisits = visits.filter(v => {
                    const visitHour = parseISO(v.scheduled_at).getHours();
                    return visitHour === hour;
                  });

                  return (
                    <div key={hour} className="flex border-t border-border min-h-[60px]">
                      <div className="w-16 py-2 pr-3 text-right text-sm text-muted-foreground shrink-0">
                        {format(new Date().setHours(hour, 0), 'h a')}
                      </div>
                      <div className="flex-1 py-1 pl-3 relative">
                        {hourVisits.map((visit) => (
                          <div
                            key={visit.id}
                            className={cn(
                              'p-2 rounded-md mb-1 cursor-pointer transition-colors',
                              'bg-primary/10 hover:bg-primary/20 border-l-4 border-primary'
                            )}
                            onClick={() => navigate(`/visits/${visit.id}`)}
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-medium text-sm">{visit.title}</p>
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Users className="h-3 w-3" />
                                  {visit.patient_name}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-xs font-medium">
                                  {format(parseISO(visit.scheduled_at), 'h:mm a')}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {visit.duration_minutes} min
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              {visits.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center bg-background/80">
                  <p className="text-muted-foreground">No visits scheduled for this day</p>
                </div>
              )}
            </div>
            <Button variant="outline" className="w-full mt-4" onClick={() => navigate('/calendar')}>
              View Full Calendar
            </Button>
          </CardContent>
        </Card>

        {/* Tasks */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5" />
              Tasks To Do
            </CardTitle>
            <CardDescription>Your pending tasks</CardDescription>
          </CardHeader>
          <CardContent>
            {recentTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No pending tasks</p>
            ) : (
              <div className="space-y-3">
                {recentTasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
                    onClick={() => navigate('/tasks')}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm">{task.title}</p>
                        {task.patient_name && (
                          <p className="text-xs text-muted-foreground">{task.patient_name}</p>
                        )}
                        {task.due_date && (
                          <p className={cn(
                            "text-xs mt-1",
                            new Date(task.due_date) < new Date() ? "text-destructive" : "text-muted-foreground"
                          )}>
                            <Clock className="inline h-3 w-3 mr-1" />
                            {format(parseISO(task.due_date), 'MMM d, h:mm a')}
                          </p>
                        )}
                      </div>
                      <Badge variant={getPriorityColor(task.priority) as any} className="shrink-0">
                        {task.priority}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <Button variant="outline" className="w-full mt-4" onClick={() => navigate('/tasks')}>
              View All Tasks
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
