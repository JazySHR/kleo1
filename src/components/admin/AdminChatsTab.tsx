import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, MessageSquare, Users, Stethoscope } from 'lucide-react';
import { format, parseISO } from 'date-fns';

interface ChatThread {
  id: string;
  client_id: string;
  doctor_id: string;
  updated_at: string;
  client?: { first_name: string; last_name: string } | null;
  doctor?: { first_name: string; last_name: string } | null;
  message_count: number;
  unread_count: number;
  last_message?: string;
}

export function AdminChatsTab() {
  const navigate = useNavigate();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchThreads();
  }, []);

  const fetchThreads = async () => {
    try {
      // Fetch all threads
      const { data: threadsData, error } = await supabase
        .from('chat_threads')
        .select(`
          *,
          clients:client_id(first_name, last_name)
        `)
        .order('updated_at', { ascending: false });

      if (error) throw error;

      // Fetch doctor profiles
      const doctorIds = [...new Set((threadsData || []).map(t => t.doctor_id))];
      const { data: doctorProfiles } = await supabase
        .from('profiles')
        .select('user_id, first_name, last_name')
        .in('user_id', doctorIds);

      const doctorMap = new Map((doctorProfiles || []).map(p => [p.user_id, p]));

      // Fetch message counts
      const threadIds = (threadsData || []).map(t => t.id);
      const { data: messages } = await supabase
        .from('messages')
        .select('thread_id, is_read')
        .in('thread_id', threadIds);

      const messageCounts: Record<string, { total: number; unread: number }> = {};
      (messages || []).forEach(m => {
        if (!messageCounts[m.thread_id]) {
          messageCounts[m.thread_id] = { total: 0, unread: 0 };
        }
        messageCounts[m.thread_id].total++;
        if (!m.is_read) {
          messageCounts[m.thread_id].unread++;
        }
      });

      // Get last messages
      const { data: lastMessages } = await supabase
        .from('messages')
        .select('thread_id, content')
        .in('thread_id', threadIds)
        .order('created_at', { ascending: false });

      const lastMessageMap = new Map<string, string>();
      (lastMessages || []).forEach(m => {
        if (!lastMessageMap.has(m.thread_id)) {
          lastMessageMap.set(m.thread_id, m.content?.substring(0, 50) + (m.content && m.content.length > 50 ? '...' : ''));
        }
      });

      setThreads((threadsData || []).map(t => ({
        ...t,
        client: t.clients,
        doctor: doctorMap.get(t.doctor_id),
        message_count: messageCounts[t.id]?.total || 0,
        unread_count: messageCounts[t.id]?.unread || 0,
        last_message: lastMessageMap.get(t.id),
      })));
    } catch (error) {
      console.error('Error fetching threads:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredThreads = threads.filter(thread =>
    `${thread.client?.first_name} ${thread.client?.last_name}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
    `${thread.doctor?.first_name} ${thread.doctor?.last_name}`.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" />
          All Chat Threads ({threads.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search chats..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          {loading ? (
            <p className="text-center text-muted-foreground py-8">Loading chats...</p>
          ) : filteredThreads.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No chats found</p>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Patient</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Last Message</TableHead>
                    <TableHead>Messages</TableHead>
                    <TableHead>Last Activity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredThreads.map((thread) => (
                    <TableRow 
                      key={thread.id} 
                      className="cursor-pointer hover:bg-accent/50"
                      onClick={() => navigate(`/messages/${thread.id}`)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-muted-foreground" />
                          {thread.client?.first_name} {thread.client?.last_name}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Stethoscope className="h-4 w-4 text-muted-foreground" />
                          Dr. {thread.doctor?.first_name} {thread.doctor?.last_name}
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm text-muted-foreground line-clamp-1 max-w-48">
                          {thread.last_message || 'No messages'}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{thread.message_count}</Badge>
                          {thread.unread_count > 0 && (
                            <Badge variant="destructive">{thread.unread_count} unread</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-muted-foreground">
                          {format(parseISO(thread.updated_at), 'MMM d, h:mm a')}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
