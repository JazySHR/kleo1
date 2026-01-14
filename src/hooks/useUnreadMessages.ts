import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export function useUnreadMessages() {
  const { user, role } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user || !role) return;

    fetchUnreadCount();

    // Subscribe to realtime changes
    const channel = supabase
      .channel('unread-messages')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
        },
        () => {
          fetchUnreadCount();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, role]);

  const fetchUnreadCount = async () => {
    if (!user || !role) return;

    try {
      if (role === 'doctor') {
        // For doctors: count unread messages from caregivers in their threads
        const { data: threads } = await supabase
          .from('chat_threads')
          .select('id')
          .eq('doctor_id', user.id);

        if (threads && threads.length > 0) {
          const threadIds = threads.map(t => t.id);
          const { count } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .in('thread_id', threadIds)
            .eq('is_read', false)
            .eq('sender_type', 'caregiver');

          setUnreadCount(count || 0);
        }
      } else if (role === 'caregiver') {
        // For caregivers: count unread messages from doctors in threads they have access to
        const { data: assignments } = await supabase
          .from('caregiver_client_assignments')
          .select('client_id')
          .eq('caregiver_id', user.id);

        if (assignments && assignments.length > 0) {
          const clientIds = assignments.map(a => a.client_id);
          
          const { data: threads } = await supabase
            .from('chat_threads')
            .select('id')
            .in('client_id', clientIds);

          if (threads && threads.length > 0) {
            const threadIds = threads.map(t => t.id);
            const { count } = await supabase
              .from('messages')
              .select('*', { count: 'exact', head: true })
              .in('thread_id', threadIds)
              .eq('is_read', false)
              .eq('sender_type', 'doctor');

            setUnreadCount(count || 0);
          }
        }
      }
    } catch (error) {
      console.error('Error fetching unread count:', error);
    }
  };

  return { unreadCount, refetch: fetchUnreadCount };
}
