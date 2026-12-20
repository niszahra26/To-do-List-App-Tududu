import { CheckCircle2 } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import styles from './Toast.module.css';
import { ToastContext } from './toastContext';

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);

  const showSuccess = useCallback((text = 'Changes saved') => {
    setMessage(text);
    window.setTimeout(() => {
      setMessage((prev) => (prev === text ? null : prev));
    }, 3000);
  }, []);

  return (
    <ToastContext.Provider value={{ showSuccess }}>
      {children}
      {message && (
        <div className={styles.container} role="status" aria-live="polite">
          <div className={styles.toast}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{message}</span>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}
