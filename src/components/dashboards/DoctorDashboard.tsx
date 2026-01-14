import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MessageSquare, Users, Clock, Mail } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';
import { useNavigate } from 'react-router-dom';

interface PatientMessage {
  id: string;
  client_name: string;
  last_message: string;
  updated_at: string;
  unread_count: number;
}

export function DoctorDashboard() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalPatients: 0,
    unreadMessages: 0,
    pendingResponses: 0,
  });
  const [recentMessages, setRecentMessages] = useState<PatientMessage[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchDashboardData();
    }
  }, [user]);

  const fetchDashboardData = async () => {
    try {
      // Fetch patient count
      const { count: patientCount } = await supabase
        .from('doctor_client_assignments')
        .select('*', { count: 'exact', head: true })
        .eq('doctor_id', user!.id);

      // Fetch chat threads with latest messages
      const { data: threads } = await supabase
        .from('chat_threads')
        .select(`
          id,
          updated_at,
          clients:client_id (first_name, last_name)
        `)
        .eq('doctor_id', user!.id)
        .order('updated_at', { ascending: false })
        .limit(5);

      // Get thread IDs for fetching messages
      const threadIds = threads?.map(t => t.id) || [];

      // Fetch unread message counts per thread
      let unreadCounts: Record<string, number> = {};
      let totalUnread = 0;
      
      if (threadIds.length > 0) {
        // Fetch unread messages from caregivers
        const { data: unreadMessages } = await supabase
          .from('messages')
          .select('thread_id')
          .in('thread_id', threadIds)
          .eq('is_read', false)
          .eq('sender_type', 'caregiver');

        if (unreadMessages) {
          unreadMessages.forEach(msg => {
            unreadCounts[msg.thread_id] = (unreadCounts[msg.thread_id] || 0) + 1;
            totalUnread++;
          });
        }

        // Fetch the latest message for each thread
        const { data: latestMessages } = await supabase
          .from('messages')
          .select('thread_id, content, created_at')
          .in('thread_id', threadIds)
          .order('created_at', { ascending: false });

        // Group by thread to get the latest
        const latestByThread: Record<string, { content: string; created_at: string }> = {};
        latestMessages?.forEach(msg => {
          if (!latestByThread[msg.thread_id]) {
            latestByThread[msg.thread_id] = { content: msg.content, created_at: msg.created_at };
          }
        });

        setRecentMessages(threads?.map(t => ({
          id: t.id,
          client_name: t.clients ? `${(t.clients as any).first_name} ${(t.clients as any).last_name}` : 'Unknown',
          last_message: latestByThread[t.id]?.content || 'No messages yet',
          updated_at: latestByThread[t.id]?.created_at || t.updated_at,
          unread_count: unreadCounts[t.id] || 0,
        })) || []);
      } else {
        setRecentMessages([]);
      }

      // Count pending responses (threads with unread messages from caregivers)
      const pendingResponses = Object.keys(unreadCounts).length;

      setStats({
        totalPatients: patientCount || 0,
        unreadMessages: totalUnread,
        pendingResponses: pendingResponses,
      });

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
          Welcome, Dr. {profile?.last_name}
        </h1>
        <p className="text-muted-foreground">Patient communications and updates</p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Patients</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalPatients}</div>
            <p className="text-xs text-muted-foreground">Under your care</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Unread Messages</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.unreadMessages}</div>
            <p className="text-xs text-muted-foreground">From caregivers</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Responses</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pendingResponses}</div>
            <p className="text-xs text-muted-foreground">Awaiting your reply</p>
          </CardContent>
        </Card>
      </div>

      {/* Recent Patient Communications */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            Recent Patient Communications
          </CardTitle>
          <CardDescription>Latest messages from caregivers about your patients</CardDescription>
        </CardHeader>
        <CardContent>
          {recentMessages.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No recent communications</p>
          ) : (
            <div className="space-y-3">
              {recentMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
                  onClick={() => navigate(`/messages/${msg.id}`)}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                      <Users className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{msg.client_name}</p>
                        {msg.unread_count > 0 && (
                          <Badge variant="destructive" className="text-xs">
                            {msg.unread_count} new
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-1">{msg.last_message}</p>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {format(parseISO(msg.updated_at), 'MMM d, h:mm a')}
                  </p>
                </div>
              ))}
            </div>
          )}
          <Button variant="outline" className="w-full mt-4" onClick={() => navigate('/messages')}>
            View All Messages
          </Button>
        </CardContent>
      </Card>

      {/* Email Sync Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Email ↔ Chat Sync
          </CardTitle>
          <CardDescription>Respond to messages via email and they'll appear in the chat</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {profile?.doctor_email ? (
              <>Your synced email: <strong>{profile.doctor_email}</strong></>
            ) : (
              <>No email configured. Set up your email in your profile settings.</>
            )}
          </p>
          <Button variant="outline" className="mt-4" onClick={() => navigate('/profile')}>
            Configure Email Settings
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
