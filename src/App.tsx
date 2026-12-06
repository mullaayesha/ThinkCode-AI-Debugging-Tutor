import { useEffect, useState } from 'react';
import AdminDashboard from './components/AdminDashboard';
import AuthView, { type AuthTab } from './components/AuthView';
import InstructorDashboard from './components/InstructorDashboard';
import LandingPage from './components/LandingPage';
import StudentDashboard from './components/StudentDashboard';
import { apiFetch, setAuthToken } from './lib/api';
import type { PublicUser } from './shared/types';

export default function App() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [view, setView] = useState<'landing' | 'auth'>('landing');
  const [authTab, setAuthTab] = useState<AuthTab>('student');
  const [demoLoading, setDemoLoading] = useState(false);

  const handleOpenAuth = (tab: AuthTab = 'student') => {
    setAuthTab(tab);
    setView('auth');
  };

  const handleTryDemoStudent = async () => {
    setDemoLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/demo-student', {
        method: 'POST',
      });
      setAuthToken(res.token);
      setUser(res.user);
    } catch {
      handleOpenAuth('student');
    } finally {
      setDemoLoading(false);
    }
  };

  // Optional ?autostart=1 support for automated browser verification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !user) {
      handleTryDemoStudent();
    }
  }, []);

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setView('landing');
  };

  if (user) {
    if (user.role === 'admin') {
      return <AdminDashboard user={user} onLogout={handleLogout} />;
    }
    if (user.role === 'instructor') {
      return <InstructorDashboard user={user} onLogout={handleLogout} />;
    }
    return <StudentDashboard user={user} onUserUpdated={setUser} onLogout={handleLogout} />;
  }

  if (view === 'auth') {
    return (
      <AuthView
        initialTab={authTab}
        onAuthenticated={(u) => setUser(u)}
        onBackToLanding={() => setView('landing')}
      />
    );
  }

  return (
    <LandingPage
      onOpenAuth={handleOpenAuth}
      onTryDemoStudent={handleTryDemoStudent}
      demoLoading={demoLoading}
    />
  );
}
