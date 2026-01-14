import { useEffect, useState, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ArrowLeft, Send, Paperclip, Mail, FileText, Image, X, Loader2, Search, FolderOpen, Download, Flag, Calendar, CheckCircle2, Circle, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO, isPast } from 'date-fns';
import { cn } from '@/lib/utils';
import { Message } from '@/types/database';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [isImportant, setIsImportant] = useState(false);
  const [isTask, setIsTask] = useState(false);
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [dueDateOpen, setDueDateOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Filter messages based on search query
  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const query = searchQuery.toLowerCase();
    return messages.filter(
      (m) =>
        m.content?.toLowerCase().includes(query) ||
        m.file_name?.toLowerCase().includes(query)
    );
  }, [messages, searchQuery]);

  // Get all attachment messages
  const attachmentMessages = useMemo(() => {
    return messages.filter((m) => m.file_url && m.file_name);
  }, [messages]);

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

  // Mark messages as read when viewing the conversation
  useEffect(() => {
    if (id && user && messages.length > 0) {
      markMessagesAsRead();
    }
  }, [id, user, messages]);

  const markMessagesAsRead = async () => {
    if (!id || !user) return;
    
    // Mark all unread messages from others as read
    const unreadMessageIds = messages
      .filter(m => m.sender_id !== user.id && !m.is_read)
      .map(m => m.id);
    
    if (unreadMessageIds.length === 0) return;

    try {
      await supabase
        .from('messages')
        .update({ is_read: true })
        .in('id', unreadMessageIds);
    } catch (error) {
      console.error('Error marking messages as read:', error);
    }
  };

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
          const newMsg = payload.new as Message;
          setMessages(prev => {
            // Check if message already exists (from optimistic update or duplicate)
            const exists = prev.some(m => m.id === newMsg.id);
            if (exists) return prev;
            
            // Also remove any temp message that matches this one (by content and sender)
            const filtered = prev.filter(m => 
              !(m.id.startsWith('temp-') && 
                m.sender_id === newMsg.sender_id && 
                m.content === newMsg.content)
            );
            return [...filtered, newMsg];
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `thread_id=eq.${id}`,
        },
        (payload) => {
          setMessages(prev => prev.map(m => 
            m.id === payload.new.id ? payload.new as Message : m
          ));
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

  const sendEmailToDoctor = async (messageId: string, messageContent: string, senderName: string) => {
    if (!thread) return;

    try {
      // Check if doctor has email forwarding enabled
      const { data: doctorProfile } = await supabase
        .from('profiles')
        .select('doctor_email, notification_preferences')
        .eq('user_id', thread.doctor_id)
        .single();

      if (!doctorProfile?.doctor_email) {
        console.log('Doctor has no email configured for forwarding');
        return;
      }

      // Check if email notifications are enabled
      const notifPrefs = doctorProfile.notification_preferences as { email?: boolean } | null;
      if (notifPrefs && notifPrefs.email === false) {
        console.log('Doctor has email notifications disabled');
        return;
      }

      // Send email via edge function
      const { error } = await supabase.functions.invoke('send-patient-email', {
        body: {
          doctorEmail: doctorProfile.doctor_email,
          patientName: thread.client_name,
          patientId: thread.client_id,
          threadId: thread.id,
          messageContent,
          messageId,
          senderName,
        },
      });

      if (error) {
        console.error('Failed to send email notification:', error);
      } else {
        console.log('Email notification sent to doctor');
      }
    } catch (error) {
      console.error('Error sending email to doctor:', error);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !selectedFile) || !user || !role) return;

    setSending(true);
    setUploading(!!selectedFile);

    // Capture values before clearing form
    const messageContent = newMessage.trim() || (selectedFile?.name) || 'Attachment';
    const tempId = `temp-${Date.now()}`;
    const currentIsImportant = isImportant;
    const currentIsTask = isTask;
    const currentDueDate = dueDate;

    // Optimistic update - add message immediately
    const optimisticMessage: Message = {
      id: tempId,
      thread_id: id!,
      sender_id: user.id,
      sender_type: role,
      message_type: selectedFile ? 'file' : 'text',
      content: messageContent,
      file_url: null,
      file_name: selectedFile?.name || null,
      is_important: currentIsImportant,
      is_task: currentIsTask,
      due_date: currentDueDate ? currentDueDate.toISOString() : null,
      is_read: true,
      is_resolved: false,
      resolved_at: null,
      resolved_by: null,
      created_at: new Date().toISOString(),
      email_metadata: null,
      form_data: null,
    };

    setMessages(prev => [...prev, optimisticMessage]);
    
    // Clear form immediately for better UX
    setNewMessage('');
    setIsImportant(false);
    setIsTask(false);
    setDueDate(undefined);
    const fileToUpload = selectedFile;
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    try {
      let fileUrl: string | null = null;
      let fileName: string | null = null;
      let messageType = 'text';

      if (fileToUpload) {
        const uploadResult = await uploadFile(fileToUpload);
        if (uploadResult) {
          fileUrl = uploadResult.url;
          fileName = uploadResult.name;
          messageType = 'file';
        }
      }

      const finalContent = messageContent || fileName || 'Attachment';

      const { data: insertedMessage, error } = await supabase
        .from('messages')
        .insert({
          thread_id: id,
          sender_id: user.id,
          sender_type: role,
          message_type: messageType,
          content: finalContent,
          file_url: fileUrl,
          file_name: fileName,
          is_important: currentIsImportant,
          is_task: currentIsTask,
          due_date: currentDueDate ? currentDueDate.toISOString() : null,
        })
        .select('*')
        .single();

      if (error) throw error;

      // Replace optimistic message with real one
      if (insertedMessage) {
        setMessages(prev => prev.map(m => 
          m.id === tempId ? insertedMessage as Message : m
        ));
      }

      // If sender is caregiver, send email to doctor (if enabled)
      if (role === 'caregiver' && insertedMessage) {
        const senderName = 'Caregiver';
        sendEmailToDoctor(insertedMessage.id, finalContent, senderName);
      }

      // Update thread updated_at
      await supabase
        .from('chat_threads')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', id);

    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
      // Remove optimistic message on error
      setMessages(prev => prev.filter(m => m.id !== tempId));
    } finally {
      setSending(false);
      setUploading(false);
    }
  };

  const toggleTaskResolved = async (message: Message) => {
    if (!user) return;
    
    const newResolvedState = !message.is_resolved;
    
    try {
      const { error } = await supabase
        .from('messages')
        .update({
          is_resolved: newResolvedState,
          resolved_at: newResolvedState ? new Date().toISOString() : null,
          resolved_by: newResolvedState ? user.id : null,
        })
        .eq('id', message.id);

      if (error) throw error;

      // Update local state
      setMessages(prev => prev.map(m => 
        m.id === message.id 
          ? { ...m, is_resolved: newResolvedState, resolved_at: newResolvedState ? new Date().toISOString() : undefined, resolved_by: newResolvedState ? user.id : undefined }
          : m
      ));

      toast.success(newResolvedState ? 'Request marked as resolved' : 'Request marked as open');
    } catch (error) {
      console.error('Error updating task status:', error);
      toast.error('Failed to update status');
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

  const isOverdue = (dueDate: string | undefined) => {
    if (!dueDate) return false;
    return isPast(parseISO(dueDate));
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

  // Attachment panel item component
  const AttachmentItem = ({ message }: { message: Message }) => {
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
      }
    }, [message.file_url]);

    const isImage = message.file_name ? isImageFile(message.file_name) : false;

    return (
      <div className="flex items-center gap-3 p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors">
        <div className="flex-shrink-0">
          {isImage ? (
            <Image className="h-8 w-8 text-muted-foreground" />
          ) : (
            <FileText className="h-8 w-8 text-muted-foreground" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{message.file_name}</p>
          <p className="text-xs text-muted-foreground">
            {format(parseISO(message.created_at), 'MMM d, yyyy h:mm a')}
          </p>
          <p className="text-xs text-muted-foreground truncate">
            From: {getSenderName(message)}
          </p>
        </div>
        {loadingUrl ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : (
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-shrink-0"
          >
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <Download className="h-4 w-4" />
            </Button>
          </a>
        )}
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="flex flex-col h-[calc(100vh-8rem)]">
        {/* Header */}
        <div className="flex items-center gap-4 pb-4 border-b">
          <Button variant="ghost" size="icon" onClick={() => navigate('/messages')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <h1 className="font-semibold">{thread.client_name}</h1>
            <p className="text-sm text-muted-foreground">
              Conversation with {thread.doctor_name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Search Toggle */}
            <Button
              variant={showSearch ? 'secondary' : 'ghost'}
              size="icon"
              onClick={() => {
                setShowSearch(!showSearch);
                if (!showSearch) {
                  setTimeout(() => searchInputRef.current?.focus(), 100);
                } else {
                  setSearchQuery('');
                }
              }}
            >
              <Search className="h-4 w-4" />
            </Button>

            {/* Attachments Panel */}
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="relative">
                  <FolderOpen className="h-4 w-4" />
                  {attachmentMessages.length > 0 && (
                    <Badge
                      variant="secondary"
                      className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-xs"
                    >
                      {attachmentMessages.length}
                    </Badge>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Shared Attachments</SheetTitle>
                </SheetHeader>
                <ScrollArea className="h-[calc(100vh-8rem)] mt-4">
                  {attachmentMessages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
                      <FolderOpen className="h-10 w-10 mb-2" />
                      <p className="text-sm">No attachments shared yet</p>
                    </div>
                  ) : (
                    <div className="space-y-2 pr-4">
                      {attachmentMessages.map((message) => (
                        <AttachmentItem key={message.id} message={message} />
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </SheetContent>
            </Sheet>
          </div>
        </div>

        {/* Search Bar */}
        {showSearch && (
          <div className="flex items-center gap-2 py-3 px-1 border-b">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              placeholder="Search messages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
            {searchQuery && (
              <Badge variant="secondary" className="text-xs">
                {filteredMessages.length} result{filteredMessages.length !== 1 ? 's' : ''}
              </Badge>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => {
                setSearchQuery('');
                setShowSearch(false);
              }}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4">
          {filteredMessages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground">
                {searchQuery ? 'No messages match your search' : 'No messages yet. Start the conversation!'}
              </p>
            </div>
          ) : (
            filteredMessages.map((message) => {
              const isOwn = message.sender_id === user?.id;
              const messageOverdue = message.is_task && !message.is_resolved && isOverdue(message.due_date);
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
                      {message.is_important && (
                        <Flag className="h-3 w-3 text-destructive fill-destructive" />
                      )}
                      {message.is_task && (
                        <Badge variant={message.is_resolved ? 'secondary' : messageOverdue ? 'destructive' : 'outline'} className="text-[10px] px-1.5 py-0">
                          {message.is_resolved ? 'Resolved' : messageOverdue ? 'Overdue' : 'Request'}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {format(parseISO(message.created_at), 'h:mm a')}
                      </span>
                    </div>
                    <Card className={cn(
                      'px-3 py-2',
                      isOwn ? 'bg-primary text-primary-foreground' : 'bg-secondary',
                      message.is_important && !isOwn && 'border-destructive border-2',
                      message.is_important && isOwn && 'ring-2 ring-destructive/50'
                    )}>
                      {message.message_type !== 'file' && (
                        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                      )}
                      {message.message_type === 'file' && message.content && message.content !== message.file_name && (
                        <p className="text-sm whitespace-pre-wrap mb-2">{message.content}</p>
                      )}
                      <FileAttachment message={message} />
                      {message.due_date && (
                        <div className={cn(
                          'flex items-center gap-1 mt-2 text-xs',
                          isOwn ? 'text-primary-foreground/80' : 'text-muted-foreground',
                          messageOverdue && !message.is_resolved && 'text-destructive'
                        )}>
                          <Calendar className="h-3 w-3" />
                          <span>Due: {format(parseISO(message.due_date), 'MMM d, yyyy')}</span>
                        </div>
                      )}
                    </Card>
                    {/* Task resolution checkbox - show for task messages */}
                    {message.is_task && (
                      <div 
                        className={cn(
                          'flex items-center gap-2 mt-1.5 px-2 py-1 rounded-md cursor-pointer transition-colors',
                          message.is_resolved ? 'bg-green-500/10' : 'hover:bg-muted/50'
                        )}
                        onClick={() => toggleTaskResolved(message)}
                      >
                        {message.is_resolved ? (
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                        ) : (
                          <Circle className="h-4 w-4 text-muted-foreground" />
                        )}
                        <span className={cn(
                          'text-xs',
                          message.is_resolved ? 'text-green-600' : 'text-muted-foreground'
                        )}>
                          {message.is_resolved ? 'Request satisfied' : 'Mark as satisfied'}
                        </span>
                      </div>
                    )}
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

        {/* Message Options Bar */}
        {(isImportant || isTask || dueDate) && (
          <div className="flex items-center gap-2 px-2 py-2 bg-muted/50 rounded-md mx-2 flex-wrap">
            {isImportant && (
              <Badge variant="destructive" className="gap-1">
                <Flag className="h-3 w-3" />
                Important
                <button onClick={() => setIsImportant(false)} className="ml-1 hover:bg-white/20 rounded-full p-0.5">
                  <X className="h-2.5 w-2.5" />
                </button>
              </Badge>
            )}
            {isTask && (
              <Badge variant="outline" className="gap-1">
                <CheckCircle2 className="h-3 w-3" />
                Track as Request
                <button onClick={() => { setIsTask(false); setDueDate(undefined); }} className="ml-1 hover:bg-muted rounded-full p-0.5">
                  <X className="h-2.5 w-2.5" />
                </button>
              </Badge>
            )}
            {dueDate && (
              <Badge variant="secondary" className="gap-1">
                <Calendar className="h-3 w-3" />
                Due: {format(dueDate, 'MMM d')}
                <button onClick={() => setDueDate(undefined)} className="ml-1 hover:bg-muted rounded-full p-0.5">
                  <X className="h-2.5 w-2.5" />
                </button>
              </Badge>
            )}
          </div>
        )}

        {/* Message Input */}
        <form onSubmit={sendMessage} className="flex flex-col gap-2 pt-4 border-t">
          <div className="flex gap-2">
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
            
            {/* Important Toggle */}
            <Button
              type="button"
              variant={isImportant ? 'destructive' : 'outline'}
              size="icon"
              onClick={() => setIsImportant(!isImportant)}
              title="Mark as important"
            >
              <Flag className={cn('h-4 w-4', isImportant && 'fill-current')} />
            </Button>

            {/* Task Toggle */}
            <Button
              type="button"
              variant={isTask ? 'secondary' : 'outline'}
              size="icon"
              onClick={() => setIsTask(!isTask)}
              title="Track as request"
            >
              <CheckCircle2 className="h-4 w-4" />
            </Button>

            {/* Due Date Picker */}
            {isTask && (
              <Popover open={dueDateOpen} onOpenChange={setDueDateOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant={dueDate ? 'secondary' : 'outline'}
                    size="icon"
                    title="Set due date"
                  >
                    <Calendar className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <CalendarComponent
                    mode="single"
                    selected={dueDate}
                    onSelect={(date) => {
                      setDueDate(date);
                      setDueDateOpen(false);
                    }}
                    disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            )}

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
          </div>
        </form>
      </div>
    </AppLayout>
  );
}