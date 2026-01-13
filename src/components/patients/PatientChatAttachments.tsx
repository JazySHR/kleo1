import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Paperclip, FileText, Image, Download } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';

interface ChatAttachment {
  id: string;
  file_name: string;
  file_url: string;
  message_type: string;
  created_at: string;
  thread_id: string;
  doctor_name?: string;
}

interface PatientChatAttachmentsProps {
  clientId: string;
}

export function PatientChatAttachments({ clientId }: PatientChatAttachmentsProps) {
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAttachments();
  }, [clientId]);

  const fetchAttachments = async () => {
    try {
      // First get all chat threads for this patient
      const { data: threads, error: threadsError } = await supabase
        .from('chat_threads')
        .select('id, doctor_id')
        .eq('client_id', clientId);

      if (threadsError) throw threadsError;

      if (!threads || threads.length === 0) {
        setAttachments([]);
        setLoading(false);
        return;
      }

      const threadIds = threads.map(t => t.id);
      const doctorIds = [...new Set(threads.map(t => t.doctor_id))];

      // Fetch doctor profiles
      const { data: doctorProfiles } = await supabase
        .from('profiles')
        .select('user_id, first_name, last_name')
        .in('user_id', doctorIds);

      const doctorMap = new Map(
        (doctorProfiles || []).map(p => [p.user_id, `Dr. ${p.first_name} ${p.last_name}`])
      );

      const threadDoctorMap = new Map(
        threads.map(t => [t.id, doctorMap.get(t.doctor_id) || 'Unknown'])
      );

      // Fetch all messages with attachments from these threads
      const { data: messages, error: messagesError } = await supabase
        .from('messages')
        .select('id, file_name, file_url, message_type, created_at, thread_id')
        .in('thread_id', threadIds)
        .not('file_url', 'is', null)
        .order('created_at', { ascending: false });

      if (messagesError) throw messagesError;

      const attachmentsList: ChatAttachment[] = (messages || []).map(msg => ({
        id: msg.id,
        file_name: msg.file_name || 'Attachment',
        file_url: msg.file_url!,
        message_type: msg.message_type || 'file',
        created_at: msg.created_at,
        thread_id: msg.thread_id,
        doctor_name: threadDoctorMap.get(msg.thread_id),
      }));

      setAttachments(attachmentsList);
    } catch (error) {
      console.error('Error fetching chat attachments:', error);
    } finally {
      setLoading(false);
    }
  };

  const getFileUrl = async (fileRef: string): Promise<string> => {
    // If it's already an absolute URL, return it
    if (fileRef.startsWith('http://') || fileRef.startsWith('https://')) {
      return fileRef;
    }

    // Handle relative paths - extract bucket and path
    let bucket = 'chat-attachments';
    let filePath = fileRef;

    if (fileRef.startsWith('/storage/v1/object/public/')) {
      const parts = fileRef.replace('/storage/v1/object/public/', '').split('/');
      bucket = parts[0];
      filePath = parts.slice(1).join('/');
    } else if (fileRef.startsWith('/')) {
      filePath = fileRef.substring(1);
    }

    const { data } = await supabase.storage.from(bucket).createSignedUrl(filePath, 3600);
    return data?.signedUrl || fileRef;
  };

  const handleDownload = async (attachment: ChatAttachment) => {
    try {
      const url = await getFileUrl(attachment.file_url);
      window.open(url, '_blank');
    } catch (error) {
      console.error('Error downloading file:', error);
    }
  };

  const isImage = (messageType: string, fileName: string) => {
    if (messageType === 'image') return true;
    const ext = fileName.split('.').pop()?.toLowerCase();
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext || '');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Paperclip className="h-5 w-5" />
          Chat Attachments
        </CardTitle>
        <CardDescription>Files shared in conversations about this patient</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-4">Loading attachments...</p>
        ) : attachments.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No attachments found</p>
        ) : (
          <div className="space-y-2">
            {attachments.slice(0, 10).map((attachment) => (
              <div
                key={attachment.id}
                className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
                onClick={() => handleDownload(attachment)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 items-center justify-center rounded bg-muted">
                    {isImage(attachment.message_type, attachment.file_name) ? (
                      <Image className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <FileText className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{attachment.file_name}</p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{format(parseISO(attachment.created_at), 'MMM d, yyyy')}</span>
                      {attachment.doctor_name && (
                        <>
                          <span>•</span>
                          <span>{attachment.doctor_name}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <Download className="h-4 w-4 text-muted-foreground shrink-0" />
              </div>
            ))}
            {attachments.length > 10 && (
              <p className="text-xs text-muted-foreground text-center pt-2">
                And {attachments.length - 10} more attachments
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
