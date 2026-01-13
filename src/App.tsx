import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Patients from "./pages/Patients";
import PatientDetail from "./pages/PatientDetail";
import Doctors from "./pages/Doctors";
import DoctorDetail from "./pages/DoctorDetail";
import Messages from "./pages/Messages";
import ChatView from "./pages/ChatView";
import Tasks from "./pages/Tasks";
import Requests from "./pages/Requests";
import CalendarView from "./pages/CalendarView";
import VisitDetail from "./pages/VisitDetail";
import Profile from "./pages/Profile";
import AIAssistant from "./pages/AIAssistant";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/patients" element={<ProtectedRoute allowedRoles={['caregiver', 'doctor', 'admin']}><Patients /></ProtectedRoute>} />
            <Route path="/patients/:id" element={<ProtectedRoute allowedRoles={['caregiver', 'doctor', 'admin']}><PatientDetail /></ProtectedRoute>} />
            <Route path="/clients" element={<Navigate to="/patients" replace />} />
            <Route path="/clients/:id" element={<Navigate to="/patients/:id" replace />} />
            <Route path="/doctors" element={<ProtectedRoute allowedRoles={['caregiver', 'doctor', 'admin']}><Doctors /></ProtectedRoute>} />
            <Route path="/doctors/:id" element={<ProtectedRoute allowedRoles={['caregiver', 'doctor', 'admin']}><DoctorDetail /></ProtectedRoute>} />
            <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
            <Route path="/messages/:id" element={<ProtectedRoute><ChatView /></ProtectedRoute>} />
            <Route path="/tasks" element={<ProtectedRoute allowedRoles={['caregiver', 'admin']}><Tasks /></ProtectedRoute>} />
            <Route path="/requests" element={<ProtectedRoute><Requests /></ProtectedRoute>} />
            <Route path="/calendar" element={<ProtectedRoute><CalendarView /></ProtectedRoute>} />
            <Route path="/visits/:id" element={<ProtectedRoute><VisitDetail /></ProtectedRoute>} />
            <Route path="/ai-assistant" element={<ProtectedRoute><AIAssistant /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
