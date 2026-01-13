import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ArrowLeft, Send, Paperclip, Mail } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { Message } from '@/types/database';

interface ThreadInfo {
  id: string;
  client_name: string;
  doctor_name: string;
  doctor_id: string;
}

export default function ChatView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const [thread, setThread] = useState<ThreadInfo | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (id && user) {
      fetchThreadData();
      const cleanup = subscribeToMessages();
      return cleanup;
    }
  }, [id, user]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchThreadData = async () => {
    try {
      // Fetch thread info (clients FK works, doctor_id does not have FK to profiles)
      const { data: threadData, error: threadError } = await supabase
        .from('chat_threads')
        .select(`
          id,
          doctor_id,
          clients:client_id (first_name, last_name)
        `)
        .eq('id', id)
        .single();

      if (threadError) throw threadError;

      if (threadData) {
        // Fetch doctor profile separately
        const { data: doctorProfile } = await supabase
          .from('profiles')
          .select('first_name, last_name')
          .eq('user_id', threadData.doctor_id)
          .single();

        setThread({
          id: threadData.id,
          client_name: threadData.clients
            ? `${(threadData.clients as any).first_name} ${(threadData.clients as any).last_name}`
            : 'Unknown',
          doctor_name: doctorProfile
            ? `Dr. ${doctorProfile.first_name} ${doctorProfile.last_name}`
            : 'Unknown',
          doctor_id: threadData.doctor_id,
        });
      }

      // Fetch messages
      const { data: messagesData } = await supabase
        .from('messages')
        .select('*')
        .eq('thread_id', id)
        .order('created_at', { ascending: true });

      setMessages((messagesData as Message[]) || []);
    } catch (error) {
      console.error('Error fetching thread data:', error);
    } finally {
      setLoading(false);
    }
  };

  const subscribeToMessages = () => {
    const channel = supabase
      .channel(`thread-${id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `thread_id=eq.${id}`,
        },
        (payload) => {
          setMessages(prev => [...prev, payload.new as Message]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !role) return;

    setSending(true);
    try {
      const { error } = await supabase
        .from('messages')
        .insert({
          thread_id: id,
          sender_id: user.id,
          sender_type: role,
          message_type: 'text',
          content: newMessage.trim(),
        });

      if (error) throw error;
      setNewMessage('');

      // Update thread updated_at
      await supabase
        .from('chat_threads')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', id);

    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setSending(false);
    }
  };

  const getSenderName = (message: Message) => {
    if (message.sender_id === user?.id) return 'You';
    if (message.sender_type === 'doctor') return thread?.doctor_name || 'Doctor';
    return 'Caregiver';
  };

  const getMessageTypeIcon = (type: string) => {
    switch (type) {
      case 'email': return <Mail className="h-3 w-3" />;
      case 'file': return <Paperclip className="h-3 w-3" />;
      default: return null;
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">Loading conversation...</p>
        </div>
      </AppLayout>
    );
  }

  if (!thread) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center h-64">
          <p className="text-muted-foreground mb-4">Conversation not found</p>
          <Button onClick={() => navigate('/messages')}>Back to Messages</Button>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="flex flex-col h-[calc(100vh-8rem)]">
        {/* Header */}
        <div className="flex items-center gap-4 pb-4 border-b">
          <Button variant="ghost" size="icon" onClick={() => navigate('/messages')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="font-semibold">{thread.client_name}</h1>
            <p className="text-sm text-muted-foreground">
              Conversation with {thread.doctor_name}
            </p>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground">No messages yet. Start the conversation!</p>
            </div>
          ) : (
            messages.map((message) => {
              const isOwn = message.sender_id === user?.id;
              return (
                <div
                  key={message.id}
                  className={cn(
                    'flex gap-3',
                    isOwn && 'flex-row-reverse'
                  )}
                >
                  <Avatar className="h-8 w-8 shrink-0">
                    <AvatarFallback className={cn(
                      'text-xs',
                      isOwn ? 'bg-primary text-primary-foreground' : 'bg-secondary'
                    )}>
                      {getSenderName(message)[0]}
                    </AvatarFallback>
                  </Avatar>
                  <div className={cn(
                    'flex flex-col max-w-[70%]',
                    isOwn && 'items-end'
                  )}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-medium">{getSenderName(message)}</span>
                      {getMessageTypeIcon(message.message_type)}
                      <span className="text-xs text-muted-foreground">
                        {format(parseISO(message.created_at), 'h:mm a')}
                      </span>
                    </div>
                    <Card className={cn(
                      'px-3 py-2',
                      isOwn ? 'bg-primary text-primary-foreground' : 'bg-secondary'
                    )}>
                      <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    </Card>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        <form onSubmit={sendMessage} className="flex gap-2 pt-4 border-t">
          <Button type="button" variant="outline" size="icon">
            <Paperclip className="h-4 w-4" />
          </Button>
          <Input
            placeholder="Type your message..."
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            className="flex-1"
          />
          <Button type="submit" disabled={!newMessage.trim() || sending}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </AppLayout>
  );
}
