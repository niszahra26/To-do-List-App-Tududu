import { User as UserIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import styles from './App.module.css';
import tududuLogo from './assets/tududu-logo.png';
import { Button } from './components/Button/Button';
import { ProtectedRoute } from './components/ProtectedRoute/ProtectedRoute';
import { ToastProvider } from './components/Toast/ToastProvider';
import { AuthProvider } from './hooks/AuthProvider';
import { useAuth } from './hooks/useAuth';
import { LoginPage } from './pages/Auth/LoginPage';
import { RegisterPage } from './pages/Auth/RegisterPage';
import { DashboardPage } from './pages/Dashboard/DashboardPage';
import { ProfilePage } from './pages/Profile/ProfilePage';
import { SharedTaskPage } from './pages/SharedTask/SharedTaskPage';
import { TasksPage } from './pages/Tasks/TasksPage';
import { WorkingPlanPage } from './pages/WorkingPlan/WorkingPlanPage';

function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <span className={styles.brand}>
          <img src={tududuLogo} alt="" className={styles.brandLogo} />
          <span>Tududu</span>
        </span>
        <nav className={styles.nav} aria-label="Main navigation">
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink
            }
          >
            Dashboard
          </NavLink>
          <NavLink
            to="/tasks"
            className={({ isActive }) =>
              isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink
            }
          >
            My Tasks
          </NavLink>
          <NavLink
            to="/working-plan"
            className={({ isActive }) =>
              isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink
            }
          >
            Working Plan
          </NavLink>
        </nav>
        <div className={styles.rightGroup}>
          <NavLink
            to="/profile"
            className={({ isActive }) =>
              isActive
                ? `${styles.navLink} ${styles.navLinkActive} ${styles.profileLink}`
                : `${styles.navLink} ${styles.profileLink}`
            }
          >
            <UserIcon size={16} aria-hidden="true" />
            <span>{user?.name ?? 'Profile'}</span>
          </NavLink>
          <Button variant="tertiary" className={styles.logoutBtn} onClick={() => void logout()}>
            Log out
          </Button>
        </div>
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
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <AuthenticatedShell>
              <ProfilePage />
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
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
