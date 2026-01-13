import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Search, MessageSquare, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';

interface ChatThreadItem {
  id: string;
  client_name: string;
  doctor_name: string;
  updated_at: string;
  unread_count: number;
  last_message?: string;
}

export default function Messages() {
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const [threads, setThreads] = useState<ChatThreadItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchThreads();
      subscribeToMessages();
    }
  }, [user]);

  const fetchThreads = async () => {
    try {
      // Fetch threads (clients FK works, doctor_id does not have FK to profiles)
      let query = supabase
        .from('chat_threads')
        .select(`
          id,
          updated_at,
          doctor_id,
          clients:client_id (first_name, last_name)
        `)
        .order('updated_at', { ascending: false });

      if (role === 'doctor') {
        query = query.eq('doctor_id', user!.id);
      }

      const { data: threadsData, error: threadsError } = await query;

      if (threadsError) throw threadsError;

      // Fetch doctor profiles separately
      const doctorIds = [...new Set((threadsData || []).map((t) => t.doctor_id))];
      const { data: doctorProfiles, error: profilesError } = doctorIds.length
        ? await supabase
            .from('profiles')
            .select('user_id, first_name, last_name')
            .in('user_id', doctorIds)
        : { data: [], error: null };

      if (profilesError) throw profilesError;

      const profileMap = new Map(
        (doctorProfiles || []).map((p: any) => [p.user_id, p])
      );

      // Fetch unread counts and last messages for each thread
      const threadIds = (threadsData || []).map((t) => t.id);
      
      // Get unread messages (not sent by current user and not read)
      const { data: unreadData } = await supabase
        .from('messages')
        .select('thread_id')
        .in('thread_id', threadIds)
        .neq('sender_id', user!.id)
        .eq('is_read', false);

      // Count unread per thread
      const unreadCounts = new Map<string, number>();
      (unreadData || []).forEach((msg) => {
        unreadCounts.set(msg.thread_id, (unreadCounts.get(msg.thread_id) || 0) + 1);
      });

      // Get last message for each thread
      const { data: lastMessages } = await supabase
        .from('messages')
        .select('thread_id, content, created_at')
        .in('thread_id', threadIds)
        .order('created_at', { ascending: false });

      const lastMessageMap = new Map<string, string>();
      (lastMessages || []).forEach((msg) => {
        if (!lastMessageMap.has(msg.thread_id)) {
          lastMessageMap.set(msg.thread_id, msg.content?.substring(0, 50) + (msg.content?.length > 50 ? '...' : '') || 'Attachment');
        }
      });

      setThreads(
        (threadsData || []).map((t) => {
          const doctorProfile = profileMap.get(t.doctor_id);
          return {
            id: t.id,
            client_name: t.clients
              ? `${(t.clients as any).first_name} ${(t.clients as any).last_name}`
              : 'Unknown',
            doctor_name: doctorProfile
              ? `Dr. ${doctorProfile.first_name} ${doctorProfile.last_name}`
              : 'Unknown',
            updated_at: t.updated_at,
            unread_count: unreadCounts.get(t.id) || 0,
            last_message: lastMessageMap.get(t.id) || 'No messages yet',
          };
        })
      );
    } catch (error) {
      console.error('Error fetching threads:', error);
    } finally {
      setLoading(false);
    }
  };

  const subscribeToMessages = () => {
    const channel = supabase
      .channel('messages-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        () => {
          fetchThreads();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const filteredThreads = threads.filter(thread =>
    thread.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    thread.doctor_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Messages</h1>
          <p className="text-muted-foreground">Client-Doctor communication threads</p>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Thread List */}
        <div className="space-y-3">
          {loading ? (
            <Card>
              <CardContent className="py-8">
                <p className="text-center text-muted-foreground">Loading messages...</p>
              </CardContent>
            </Card>
          ) : filteredThreads.length === 0 ? (
            <Card>
              <CardContent className="py-8">
                <div className="text-center">
                  <MessageSquare className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium">No conversations yet</h3>
                  <p className="text-muted-foreground">
                    {searchQuery ? 'Try adjusting your search' : 'Start a conversation from a client profile'}
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            filteredThreads.map((thread) => (
              <Card
                key={thread.id}
                className={`cursor-pointer hover:bg-accent/50 transition-colors ${
                  thread.unread_count > 0 ? 'border-primary/50 bg-primary/5' : ''
                }`}
                onClick={() => navigate(`/messages/${thread.id}`)}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <Avatar className="h-12 w-12">
                          <AvatarFallback className={`${
                            thread.unread_count > 0 ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
                          }`}>
                            <Users className="h-5 w-5" />
                          </AvatarFallback>
                        </Avatar>
                        {thread.unread_count > 0 && (
                          <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center font-medium">
                            {thread.unread_count > 9 ? '9+' : thread.unread_count}
                          </span>
                        )}
                      </div>
                      <div>
                        <h3 className={`font-medium ${thread.unread_count > 0 ? 'font-semibold' : ''}`}>
                          {thread.client_name}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          with {thread.doctor_name}
                        </p>
                        {thread.last_message && (
                          <p className={`text-sm line-clamp-1 mt-1 ${
                            thread.unread_count > 0 ? 'text-foreground font-medium' : 'text-muted-foreground'
                          }`}>
                            {thread.last_message}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <p className={`text-xs ${thread.unread_count > 0 ? 'text-primary font-medium' : 'text-muted-foreground'}`}>
                        {format(parseISO(thread.updated_at), 'MMM d, h:mm a')}
                      </p>
                      {thread.unread_count > 0 && (
                        <Badge variant="destructive" className="animate-pulse">
                          {thread.unread_count} new
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </AppLayout>
  );
}
