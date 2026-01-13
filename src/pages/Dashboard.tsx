import { useAuth } from '@/contexts/AuthContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { CaregiverDashboard } from '@/components/dashboards/CaregiverDashboard';
import { DoctorDashboard } from '@/components/dashboards/DoctorDashboard';
import { PatientDashboard } from '@/components/dashboards/PatientDashboard';
import { AdminDashboard } from '@/components/dashboards/AdminDashboard';

export default function Dashboard() {
  const { role } = useAuth();

  const renderDashboard = () => {
    switch (role) {
      case 'caregiver':
        return <CaregiverDashboard />;
      case 'doctor':
        return <DoctorDashboard />;
      case 'patient':
        return <PatientDashboard />;
      case 'admin':
        return <AdminDashboard />;
      default:
        return <div>Loading...</div>;
    }
  };

  return (
    <AppLayout>
      {renderDashboard()}
    </AppLayout>
  );
}
