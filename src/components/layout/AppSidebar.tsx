import { Home, Users, Calendar, MessageSquare, ClipboardList, Settings, LogOut, Shield, Stethoscope, ListTodo, Sparkles } from 'lucide-react';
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
import santexLogo from '@/assets/santex-logo.png';
import { useUnreadMessages } from '@/hooks/useUnreadMessages';

const roleNavItems = {
  caregiver: [
    { title: 'Dashboard', icon: Home, path: '/dashboard' },
    { title: 'Patients', icon: Users, path: '/patients' },
    { title: 'Physicians', icon: Stethoscope, path: '/doctors' },
    { title: 'Calendar', icon: Calendar, path: '/calendar' },
    { title: 'Tasks', icon: ClipboardList, path: '/tasks' },
    { title: 'Requests', icon: ListTodo, path: '/requests' },
    { title: 'Messages', icon: MessageSquare, path: '/messages' },
    { title: 'Ask AI', icon: Sparkles, path: '/ai-assistant' },
  ],
  doctor: [
    { title: 'Dashboard', icon: Home, path: '/dashboard' },
    { title: 'Patients', icon: Users, path: '/patients' },
    { title: 'Messages', icon: MessageSquare, path: '/messages' },
    { title: 'Requests', icon: ListTodo, path: '/requests' },
    { title: 'Calendar', icon: Calendar, path: '/calendar' },
    { title: 'Ask AI', icon: Sparkles, path: '/ai-assistant' },
  ],
  patient: [
    { title: 'Dashboard', icon: Home, path: '/dashboard' },
    { title: 'Care Team', icon: Users, path: '/care-team' },
    { title: 'Messages', icon: MessageSquare, path: '/messages' },
    { title: 'Appointments', icon: Calendar, path: '/appointments' },
    { title: 'Ask AI', icon: Sparkles, path: '/ai-assistant' },
  ],
  admin: [
    { title: 'Dashboard', icon: Home, path: '/dashboard' },
    { title: 'Patients', icon: Users, path: '/patients' },
    { title: 'Physicians', icon: Stethoscope, path: '/doctors' },
    { title: 'Calendar', icon: Calendar, path: '/calendar' },
    { title: 'Tasks', icon: ClipboardList, path: '/tasks' },
    { title: 'Requests', icon: ListTodo, path: '/requests' },
    { title: 'Ask AI', icon: Sparkles, path: '/ai-assistant' },
    { title: 'Settings', icon: Shield, path: '/admin/settings' },
  ],
};

export function AppSidebar() {
  const { profile, role, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { unreadCount } = useUnreadMessages();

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
      <SidebarHeader className="border-b border-sidebar-border px-4 py-4 bg-white">
        <div className="flex items-center gap-3">
          <img 
            src={santexLogo} 
            alt="SanTex Logo" 
            className="h-10 w-auto"
          />
        </div>
        <p className="text-xs text-sidebar-foreground/60 capitalize mt-1">{role} Portal</p>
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
                    isActive={location.pathname === item.path || location.pathname.startsWith(item.path + '/')}
                    className="w-full"
                  >
                    <div className="relative">
                      <item.icon className="h-4 w-4" />
                      {item.title === 'Messages' && unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-destructive" />
                      )}
                    </div>
                    <span>{item.title}</span>
                    {item.title === 'Messages' && unreadCount > 0 && (
                      <span className="ml-auto text-xs bg-destructive text-destructive-foreground rounded-full px-1.5 py-0.5 min-w-[20px] text-center">
                        {unreadCount}
                      </span>
                    )}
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
            <p className="text-xs text-muted-foreground truncate capitalize">{role}</p>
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
