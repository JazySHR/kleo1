import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Users, UserCheck, Stethoscope, Activity, ClipboardList, MessageSquare, Link2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { AdminClientsTab } from '@/components/admin/AdminClientsTab';
import { AdminDoctorsTab } from '@/components/admin/AdminDoctorsTab';
import { AdminCaregiversTab } from '@/components/admin/AdminCaregiversTab';
import { AdminAssignmentsTab } from '@/components/admin/AdminAssignmentsTab';
import { AdminTasksTab } from '@/components/admin/AdminTasksTab';
import { AdminChatsTab } from '@/components/admin/AdminChatsTab';

interface SystemStats {
  totalUsers: number;
  totalCaregivers: number;
  totalDoctors: number;
  totalClients: number;
  activeChats: number;
  totalTasks: number;
}

export function AdminDashboard() {
  const [stats, setStats] = useState<SystemStats>({
    totalUsers: 0,
    totalCaregivers: 0,
    totalDoctors: 0,
    totalClients: 0,
    activeChats: 0,
    totalTasks: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSystemStats();
  }, []);

  const fetchSystemStats = async () => {
    try {
      const { data: roles } = await supabase.from('user_roles').select('role');
      const roleCounts = roles?.reduce((acc, { role }) => {
        acc[role] = (acc[role] || 0) + 1;
        return acc;
      }, {} as Record<string, number>) || {};

      const { count: clientCount } = await supabase.from('clients').select('*', { count: 'exact', head: true });
      const { count: chatCount } = await supabase.from('chat_threads').select('*', { count: 'exact', head: true });
      const { count: taskCount } = await supabase.from('tasks').select('*', { count: 'exact', head: true });

      setStats({
        totalUsers: roles?.length || 0,
        totalCaregivers: roleCounts['caregiver'] || 0,
        totalDoctors: roleCounts['doctor'] || 0,
        totalClients: clientCount || 0,
        activeChats: chatCount || 0,
        totalTasks: taskCount || 0,
      });
    } catch (error) {
      console.error('Error fetching system stats:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Admin Dashboard</h1>
        <p className="text-muted-foreground">System overview and management</p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Patients</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalClients}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Doctors</CardTitle>
            <Stethoscope className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalDoctors}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Caregivers</CardTitle>
            <UserCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalCaregivers}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Chats</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.activeChats}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tasks</CardTitle>
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalTasks}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalUsers}</div>
          </CardContent>
        </Card>
      </div>

      {/* Management Tabs */}
      <Tabs defaultValue="patients" className="space-y-4">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="patients"><Users className="h-4 w-4 mr-2" />Patients</TabsTrigger>
          <TabsTrigger value="doctors"><Stethoscope className="h-4 w-4 mr-2" />Doctors</TabsTrigger>
          <TabsTrigger value="caregivers"><UserCheck className="h-4 w-4 mr-2" />Caregivers</TabsTrigger>
          <TabsTrigger value="assignments"><Link2 className="h-4 w-4 mr-2" />Assignments</TabsTrigger>
          <TabsTrigger value="tasks"><ClipboardList className="h-4 w-4 mr-2" />Tasks</TabsTrigger>
          <TabsTrigger value="chats"><MessageSquare className="h-4 w-4 mr-2" />Chats</TabsTrigger>
        </TabsList>

        <TabsContent value="patients"><AdminClientsTab /></TabsContent>
        <TabsContent value="doctors"><AdminDoctorsTab /></TabsContent>
        <TabsContent value="caregivers"><AdminCaregiversTab /></TabsContent>
        <TabsContent value="assignments"><AdminAssignmentsTab /></TabsContent>
        <TabsContent value="tasks"><AdminTasksTab /></TabsContent>
        <TabsContent value="chats"><AdminChatsTab /></TabsContent>
      </Tabs>
    </div>
  );
}
