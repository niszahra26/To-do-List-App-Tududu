import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import styles from './Toast.module.css';
import { ToastContext } from './toastContext';

interface ToastState {
  text: string;
  kind: 'success' | 'error';
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((text: string, kind: 'success' | 'error') => {
    setToast({ text, kind });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text && prev?.kind === kind ? null : prev));
    }, 3500);
  }, []);

  const showSuccess = useCallback(
    (text = 'Changes saved') => showToast(text, 'success'),
    [showToast],
  );

  const showError = useCallback(
    (text = 'Something went wrong') => showToast(text, 'error'),
    [showToast],
  );

  return (
    <ToastContext.Provider value={{ showSuccess, showError }}>
      {children}
      {toast && (
        <div
          className={styles.container}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
        >
          <div className={`${styles.toast} ${toast.kind === 'error' ? styles.toastError : ''}`}>
            {toast.kind === 'error' ? (
              <AlertCircle size={18} aria-hidden="true" />
            ) : (
              <CheckCircle2 size={18} aria-hidden="true" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}
