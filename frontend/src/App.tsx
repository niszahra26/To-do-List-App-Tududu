import type { ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import styles from './App.module.css';
import { Button } from './components/Button/Button';
import { ProtectedRoute } from './components/ProtectedRoute/ProtectedRoute';
import { AuthProvider } from './hooks/AuthProvider';
import { useAuth } from './hooks/useAuth';
import { LoginPage } from './pages/Auth/LoginPage';
import { RegisterPage } from './pages/Auth/RegisterPage';
import { DashboardPage } from './pages/Dashboard/DashboardPage';
import { SharedTaskPage } from './pages/SharedTask/SharedTaskPage';
import { TasksPage } from './pages/Tasks/TasksPage';
import { WorkingPlanPage } from './pages/WorkingPlan/WorkingPlanPage';

function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { logout } = useAuth();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <span className={styles.brand}>Tududu</span>
        <nav className={styles.nav} aria-label="Main navigation">
          <Link to="/dashboard">Dashboard</Link>
          <Link to="/tasks">My Tasks</Link>
          <Link to="/working-plan">Working Plan</Link>
        </nav>
        <Button variant="tertiary" onClick={() => void logout()}>
          Log out
        </Button>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/shared/:token" element={<SharedTaskPage />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <AuthenticatedShell>
              <DashboardPage />
            </AuthenticatedShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/tasks"
        element={
          <ProtectedRoute>
            <AuthenticatedShell>
              <TasksPage />
            </AuthenticatedShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/working-plan"
        element={
          <ProtectedRoute>
            <AuthenticatedShell>
              <WorkingPlanPage />
            </AuthenticatedShell>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
