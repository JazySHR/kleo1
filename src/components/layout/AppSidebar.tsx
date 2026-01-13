import { Home, Users, Calendar, MessageSquare, ClipboardList, Settings, LogOut, UserCircle, Shield, Stethoscope } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
} from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

const roleNavItems = {
  caregiver: [
    { title: 'Dashboard', icon: Home, path: '/dashboard' },
    { title: 'Patients', icon: Users, path: '/patients' },
    { title: 'Physicians', icon: Stethoscope, path: '/doctors' },
    { title: 'Calendar', icon: Calendar, path: '/calendar' },
    { title: 'Tasks', icon: ClipboardList, path: '/tasks' },
    { title: 'Messages', icon: MessageSquare, path: '/messages' },
  ],
  doctor: [
    { title: 'Dashboard', icon: Home, path: '/dashboard' },
    { title: 'Patients', icon: Users, path: '/patients' },
    { title: 'Messages', icon: MessageSquare, path: '/messages' },
    { title: 'Calendar', icon: Calendar, path: '/calendar' },
  ],
  patient: [
    { title: 'Dashboard', icon: Home, path: '/dashboard' },
    { title: 'Care Team', icon: Users, path: '/care-team' },
    { title: 'Messages', icon: MessageSquare, path: '/messages' },
    { title: 'Appointments', icon: Calendar, path: '/appointments' },
  ],
  admin: [
    { title: 'Dashboard', icon: Home, path: '/dashboard' },
    { title: 'Patients', icon: Users, path: '/patients' },
    { title: 'Physicians', icon: Stethoscope, path: '/doctors' },
    { title: 'Calendar', icon: Calendar, path: '/calendar' },
    { title: 'Tasks', icon: ClipboardList, path: '/tasks' },
    { title: 'Settings', icon: Shield, path: '/admin/settings' },
  ],
};

export function AppSidebar() {
  const { profile, role, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = role ? roleNavItems[role] : [];
  const initials = profile 
    ? `${profile.first_name?.[0] || ''}${profile.last_name?.[0] || ''}`.toUpperCase()
    : 'U';

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-sidebar-border px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold">
            CC
          </div>
          <div>
            <h2 className="text-lg font-semibold text-sidebar-foreground">CareConnect</h2>
            <p className="text-xs text-muted-foreground capitalize">{role} Portal</p>
          </div>
        </div>
      </SidebarHeader>
      
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    onClick={() => navigate(item.path)}
                    isActive={location.pathname === item.path}
                    className="w-full"
                  >
                    <item.icon className="h-4 w-4" />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-4">
        <div className="flex items-center gap-3 mb-3">
          <Avatar className="h-9 w-9">
            <AvatarImage src={profile?.avatar_url} />
            <AvatarFallback className="bg-primary text-primary-foreground text-sm">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-sidebar-foreground truncate">
              {profile?.first_name} {profile?.last_name}
            </p>
            <p className="text-xs text-muted-foreground truncate">{profile?.email}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="flex-1"
            onClick={() => navigate('/profile')}
          >
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
