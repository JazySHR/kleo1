import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ArrowLeft, Send, Paperclip, Mail, FileText, Image, X, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { Message } from '@/types/database';
import { toast } from 'sonner';

interface ThreadInfo {
  id: string;
  client_name: string;
  doctor_name: string;
  doctor_id: string;
  client_id: string;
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
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
          client_id,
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
          client_id: threadData.client_id,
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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Max 10MB
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File too large', { description: 'Maximum file size is 10MB' });
        return;
      }
      setSelectedFile(file);
    }
  };

  const removeSelectedFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadFile = async (file: File): Promise<{ url: string; name: string } | null> => {
    if (!user) return null;

    const fileExt = file.name.split('.').pop();
    const fileName = `${user.id}/${id}/${Date.now()}.${fileExt}`;

    const { data, error } = await supabase.storage
      .from('chat-attachments')
      .upload(fileName, file);

    if (error) {
      console.error('Upload error:', error);
      throw error;
    }

    // Store the file path instead of signed URL (signed URLs expire)
    // We'll generate fresh signed URLs when displaying
    return {
      url: data.path, // Store just the path
      name: file.name,
    };
  };

  const getFileUrl = async (fileRef: string): Promise<string> => {
    if (!fileRef) return '';

    // Backwards-compatible: some older messages may have stored a full signed URL.
    if (/^https?:\/\//i.test(fileRef)) {
      return fileRef;
    }

    const baseUrl = import.meta.env.VITE_SUPABASE_URL;

    // Also handle already-built relative URLs.
    if (fileRef.startsWith('/storage/v1/')) {
      return `${baseUrl}${fileRef}`;
    }

    // createSignedUrl sometimes returns relative URLs that start with /object/...
    if (fileRef.startsWith('/')) {
      return `${baseUrl}/storage/v1${fileRef}`;
    }

    const { data, error } = await supabase.storage
      .from('chat-attachments')
      .createSignedUrl(fileRef, 60 * 60); // 1 hour

    if (error || !data?.signedUrl) {
      console.error('Error creating signed URL:', error);
      return '';
    }

    const signed = data.signedUrl;

    if (/^https?:\/\//i.test(signed)) return signed;
    if (signed.startsWith('/storage/v1/')) return `${baseUrl}${signed}`;
    if (signed.startsWith('storage/v1/')) return `${baseUrl}/${signed}`;
    if (signed.startsWith('/')) return `${baseUrl}/storage/v1${signed}`;

    return signed;
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !selectedFile) || !user || !role) return;

    setSending(true);
    setUploading(!!selectedFile);

    try {
      let fileUrl: string | null = null;
      let fileName: string | null = null;
      let messageType = 'text';

      if (selectedFile) {
        const uploadResult = await uploadFile(selectedFile);
        if (uploadResult) {
          fileUrl = uploadResult.url;
          fileName = uploadResult.name;
          messageType = 'file';
        }
      }

      const { error } = await supabase
        .from('messages')
        .insert({
          thread_id: id,
          sender_id: user.id,
          sender_type: role,
          message_type: messageType,
          content: newMessage.trim() || fileName || 'Attachment',
          file_url: fileUrl,
          file_name: fileName,
        });

      if (error) throw error;
      
      setNewMessage('');
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Update thread updated_at
      await supabase
        .from('chat_threads')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', id);

    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
    } finally {
      setSending(false);
      setUploading(false);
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

  const isImageFile = (fileName: string) => {
    const ext = fileName.toLowerCase().split('.').pop();
    return ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext || '');
  };

  const FileAttachment = ({ message }: { message: Message }) => {
    const [fileUrl, setFileUrl] = useState<string>('');
    const [loadingUrl, setLoadingUrl] = useState(true);

    useEffect(() => {
      if (message.file_url) {
        getFileUrl(message.file_url).then((url) => {
          setFileUrl(url);
          setLoadingUrl(false);
        }).catch(() => {
          setLoadingUrl(false);
        });
      } else {
        setLoadingUrl(false);
      }
    }, [message.file_url]);

    if (!message.file_url || !message.file_name) return null;

    const isImage = isImageFile(message.file_name);

    if (loadingUrl) {
      return (
        <div className="mt-2">
          <div className="w-[200px] h-[40px] rounded-md bg-muted animate-pulse flex items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        </div>
      );
    }

    return (
      <div className="mt-2">
        {isImage ? (
          <a 
            href={fileUrl} 
            target="_blank"
            rel="noopener noreferrer"
            className="block"
          >
            <img 
              src={fileUrl} 
              alt={message.file_name}
              className="max-w-[200px] max-h-[200px] rounded-md object-cover cursor-pointer hover:opacity-90 transition-opacity"
            />
          </a>
        ) : (
          <a 
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 p-2 rounded-md bg-background/50 hover:bg-background/80 transition-colors"
          >
            <FileText className="h-4 w-4" />
            <span className="text-sm underline">{message.file_name}</span>
          </a>
        )}
      </div>
    );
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
                      {message.message_type !== 'file' && (
                        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                      )}
                      {message.message_type === 'file' && message.content && message.content !== message.file_name && (
                        <p className="text-sm whitespace-pre-wrap mb-2">{message.content}</p>
                      )}
                      <FileAttachment message={message} />
                    </Card>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Selected File Preview */}
        {selectedFile && (
          <div className="flex items-center gap-2 px-4 py-2 bg-muted rounded-md mx-2">
            {isImageFile(selectedFile.name) ? (
              <Image className="h-4 w-4" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            <span className="text-sm flex-1 truncate">{selectedFile.name}</span>
            <Button 
              type="button" 
              variant="ghost" 
              size="icon" 
              className="h-6 w-6"
              onClick={removeSelectedFile}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        )}

        {/* Message Input */}
        <form onSubmit={sendMessage} className="flex gap-2 pt-4 border-t">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            onChange={handleFileSelect}
            accept="image/*,.pdf,.doc,.docx,.txt"
          />
          <Button 
            type="button" 
            variant="outline" 
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <Paperclip className="h-4 w-4" />
          </Button>
          <Input
            placeholder="Type your message..."
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            className="flex-1"
            disabled={sending}
          />
          <Button 
            type="submit" 
            disabled={(!newMessage.trim() && !selectedFile) || sending}
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </form>
      </div>
    </AppLayout>
  );
}