import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { 
  CheckCircle2, 
  Circle, 
  Clock, 
  AlertTriangle,
  MessageSquare,
  User,
  Stethoscope,
  ExternalLink,
  Filter
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO, isPast } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

interface RequestMessage {
  id: string;
  content: string;
  created_at: string;
  sender_id: string;
  sender_type: string;
  is_resolved: boolean;
  resolved_at: string | null;
  resolved_by: string | null;
  due_date: string | null;
  thread_id: string;
  is_important: boolean;
  // Joined data
  client_name: string;
  client_id: string;
  doctor_name: string;
  doctor_id: string;
}

export default function Requests() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [requests, setRequests] = useState<RequestMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    if (user) {
      fetchRequests();
      subscribeToRequests();
    }
  }, [user]);

  const fetchRequests = async () => {
    try {
      // Fetch all messages marked as requests (is_task = true)
      const { data: messages, error } = await supabase
        .from('messages')
        .select(`
          id,
          content,
          created_at,
          sender_id,
          sender_type,
          is_resolved,
          resolved_at,
          resolved_by,
          due_date,
          thread_id,
          is_important,
          chat_threads!inner (
            id,
            client_id,
            doctor_id,
            clients:client_id (first_name, last_name),
            doctor_id
          )
        `)
        .eq('is_task', true)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Fetch doctor profiles for all unique doctor_ids
      const doctorIds = [...new Set((messages || []).map(m => (m.chat_threads as any)?.doctor_id).filter(Boolean))];
      
      const { data: doctorProfiles } = await supabase
        .from('profiles')
        .select('user_id, first_name, last_name')
        .in('user_id', doctorIds);

      const doctorMap = new Map(
        (doctorProfiles || []).map(p => [p.user_id, `Dr. ${p.first_name} ${p.last_name}`])
      );

      const formattedRequests: RequestMessage[] = (messages || []).map((msg: any) => {
        const thread = msg.chat_threads;
        const client = thread?.clients;
        return {
          id: msg.id,
          content: msg.content,
          created_at: msg.created_at,
          sender_id: msg.sender_id,
          sender_type: msg.sender_type,
          is_resolved: msg.is_resolved || false,
          resolved_at: msg.resolved_at,
          resolved_by: msg.resolved_by,
          due_date: msg.due_date,
          thread_id: msg.thread_id,
          is_important: msg.is_important || false,
          client_name: client ? `${client.first_name} ${client.last_name}` : 'Unknown',
          client_id: thread?.client_id || '',
          doctor_name: doctorMap.get(thread?.doctor_id) || 'Unknown',
          doctor_id: thread?.doctor_id || '',
        };
      });

      setRequests(formattedRequests);
    } catch (error) {
      console.error('Error fetching requests:', error);
      toast.error('Failed to load requests');
    } finally {
      setLoading(false);
    }
  };

  const subscribeToRequests = () => {
    const channel = supabase
      .channel('requests-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
        },
        () => {
          // Refetch on any message change
          fetchRequests();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const toggleResolved = async (request: RequestMessage) => {
    if (!user) return;
    
    // Only the original requester can mark as satisfied
    if (request.sender_id !== user.id) {
      toast.error('Only the original requester can mark this as satisfied');
      return;
    }

    const newResolvedState = !request.is_resolved;

    try {
      const { error } = await supabase
        .from('messages')
        .update({
          is_resolved: newResolvedState,
          resolved_at: newResolvedState ? new Date().toISOString() : null,
          resolved_by: newResolvedState ? user.id : null,
        })
        .eq('id', request.id);

      if (error) throw error;

      setRequests(prev =>
        prev.map(r =>
          r.id === request.id
            ? {
                ...r,
                is_resolved: newResolvedState,
                resolved_at: newResolvedState ? new Date().toISOString() : null,
                resolved_by: newResolvedState ? user.id : null,
              }
            : r
        )
      );

      toast.success(newResolvedState ? 'Request marked as satisfied' : 'Request reopened');
    } catch (error) {
      console.error('Error updating request:', error);
      toast.error('Failed to update request');
    }
  };

  const isOverdue = (dueDate: string | null, isResolved: boolean) => {
    if (!dueDate || isResolved) return false;
    return isPast(parseISO(dueDate));
  };

  const filteredRequests = requests
    .filter(r => {
      if (statusFilter === 'open') return !r.is_resolved;
      if (statusFilter === 'satisfied') return r.is_resolved;
      if (statusFilter === 'overdue') return isOverdue(r.due_date, r.is_resolved);
      if (statusFilter === 'mine') return r.sender_id === user?.id;
      return true;
    })
    // Sort: open/overdue first, satisfied at the bottom
    .sort((a, b) => {
      if (a.is_resolved !== b.is_resolved) {
        return a.is_resolved ? 1 : -1;
      }
      // Within same status, sort by date (newest first)
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const getStatusBadge = (request: RequestMessage) => {
    if (request.is_resolved) {
      return <Badge className="bg-green-500/10 text-green-600 border-green-500/20">Satisfied</Badge>;
    }
    if (isOverdue(request.due_date, request.is_resolved)) {
      return <Badge variant="destructive">Overdue</Badge>;
    }
    return <Badge variant="secondary">Open</Badge>;
  };

  const getCardStyle = (request: RequestMessage) => {
    if (request.is_resolved) {
      return 'border-l-4 border-l-green-500 bg-green-500/5';
    }
    if (isOverdue(request.due_date, request.is_resolved)) {
      return 'border-l-4 border-l-destructive bg-destructive/5';
    }
    if (request.is_important) {
      return 'border-l-4 border-l-amber-500 bg-amber-500/5';
    }
    return 'border-l-4 border-l-blue-500 bg-blue-500/5';
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Requests</h1>
            <p className="text-muted-foreground">Track and manage requests from conversations</p>
          </div>
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Requests</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="satisfied">Satisfied</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
                <SelectItem value="mine">My Requests</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Stats Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-2">
                <Circle className="h-4 w-4 text-blue-500" />
                <span className="text-sm text-muted-foreground">Open</span>
              </div>
              <p className="text-2xl font-bold mt-1">
                {requests.filter(r => !r.is_resolved).length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <span className="text-sm text-muted-foreground">Satisfied</span>
              </div>
              <p className="text-2xl font-bold mt-1">
                {requests.filter(r => r.is_resolved).length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-destructive" />
                <span className="text-sm text-muted-foreground">Overdue</span>
              </div>
              <p className="text-2xl font-bold mt-1">
                {requests.filter(r => isOverdue(r.due_date, r.is_resolved)).length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />
                <span className="text-sm text-muted-foreground">My Requests</span>
              </div>
              <p className="text-2xl font-bold mt-1">
                {requests.filter(r => r.sender_id === user?.id).length}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Requests List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredRequests.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <MessageSquare className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="font-medium text-lg mb-2">No requests found</h3>
              <p className="text-muted-foreground">
                {statusFilter !== 'all'
                  ? 'Try changing the filter to see more requests.'
                  : 'Requests marked in conversations will appear here.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredRequests.map(request => (
              <Card
                key={request.id}
                className={cn(
                  'transition-colors',
                  getCardStyle(request)
                )}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    {/* Status Toggle */}
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(
                        'h-10 w-10 rounded-full shrink-0',
                        request.is_resolved
                          ? 'text-green-600 hover:text-green-700'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                      onClick={() => toggleResolved(request)}
                      disabled={request.sender_id !== user?.id}
                      title={
                        request.sender_id !== user?.id
                          ? 'Only the requester can mark this as satisfied'
                          : request.is_resolved
                          ? 'Mark as open'
                          : 'Mark as satisfied'
                      }
                    >
                      {request.is_resolved ? (
                        <CheckCircle2 className="h-6 w-6" />
                      ) : (
                        <Circle className="h-6 w-6" />
                      )}
                    </Button>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <p
                          className={cn(
                            'text-sm',
                            request.is_resolved && 'text-muted-foreground'
                          )}
                        >
                          {request.content}
                        </p>
                        {getStatusBadge(request)}
                      </div>

                      {/* Metadata */}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {format(parseISO(request.created_at), 'MMM d, yyyy h:mm a')}
                        </span>
                        {request.due_date && (
                          <span
                            className={cn(
                              'flex items-center gap-1',
                              isOverdue(request.due_date, request.is_resolved) && 'text-destructive'
                            )}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Due: {format(parseISO(request.due_date), 'MMM d, yyyy')}
                          </span>
                        )}
                        {request.is_important && (
                          <Badge variant="outline" className="text-xs py-0">
                            Important
                          </Badge>
                        )}
                      </div>

                      {/* Links */}
                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => navigate(`/patients/${request.client_id}`)}
                        >
                          <User className="h-3 w-3 mr-1" />
                          {request.client_name}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => navigate(`/doctors/${request.doctor_id}`)}
                        >
                          <Stethoscope className="h-3 w-3 mr-1" />
                          {request.doctor_name}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => navigate(`/messages/${request.thread_id}`)}
                        >
                          <ExternalLink className="h-3 w-3 mr-1" />
                          View in Chat
                        </Button>
                      </div>

                      {/* Resolved info */}
                      {request.is_resolved && request.resolved_at && (
                        <p className="text-xs text-muted-foreground mt-2">
                          Satisfied on {format(parseISO(request.resolved_at), 'MMM d, yyyy h:mm a')}
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
