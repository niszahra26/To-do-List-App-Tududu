import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button/Button';
import { useToast } from '../../components/Toast/useToast';
import { useAuth } from '../../hooks/useAuth';
import { userService } from '../../services/userService';
import styles from './ProfilePage.module.css';

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { showSuccess, showError } = useToast();

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [remindersEnabled, setRemindersEnabled] = useState(
    user?.emailRemindersEnabled ?? false,
  );
  const [daysBefore, setDaysBefore] = useState(user?.reminderDaysBefore ?? 1);
  const [reminderTime, setReminderTime] = useState(user?.reminderTime ?? '09:00');
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  useEffect(() => {
    setRemindersEnabled(user?.emailRemindersEnabled ?? false);
    setDaysBefore(user?.reminderDaysBefore ?? 1);
    setReminderTime(user?.reminderTime ?? '09:00');
  }, [user?.emailRemindersEnabled, user?.reminderDaysBefore, user?.reminderTime]);

  function startEdit() {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setError(null);
    setIsEditing(true);
  }

  function handleCancel() {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setError(null);
    setIsEditing(false);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setError('Username must not be empty.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setIsSaving(true);
    try {
      const updated = await userService.updateMe({ name: trimmedName, email: trimmedEmail });
      updateUser(updated);
      setIsEditing(false);
      showSuccess('Profile updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSavePreferences(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSavingPrefs(true);
    try {
      const updated = await userService.updateNotificationPreferences({
        emailRemindersEnabled: remindersEnabled,
        ...(remindersEnabled
          ? {
              reminderDaysBefore: daysBefore,
              reminderTime,
            }
          : {}),
      });
      updateUser(updated);
      showSuccess('Email notification preferences saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save notification preferences';
      setError(msg);
      showError(msg);
    } finally {
      setIsSavingPrefs(false);
    }
  }

  return (
    <div className={styles.page}>
      <div>
        <h1 className={styles.title}>User Profile</h1>
        <p className={styles.subtitle}>Manage your account username and email address.</p>
      </div>

      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}

      {isEditing ? (
        <form className={styles.card} onSubmit={handleSave} noValidate>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="profile-name">
              Username
            </label>
            <input
              id="profile-name"
              className={styles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="profile-email">
              Email address
            </label>
            <input
              id="profile-email"
              type="email"
              className={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className={styles.actions}>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
            <Button type="button" variant="secondary" onClick={handleCancel}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <section className={styles.card}>
          <div className={styles.field}>
            <span className={styles.label}>Username</span>
            <p className={styles.value}>{user?.name}</p>
          </div>
          <div className={styles.field}>
            <span className={styles.label}>Email address</span>
            <p className={styles.value}>{user?.email}</p>
          </div>
          <div className={styles.actions}>
            <Button onClick={startEdit}>Edit Profile</Button>
          </div>
        </section>
      )}

      <form className={styles.card} onSubmit={handleSavePreferences}>
        <h2 className={styles.sectionTitle}>Email Notifications</h2>

        <div className={styles.toggleRow}>
          <label className={styles.label} htmlFor="email-reminders-toggle">
            Email Deadline Reminders
          </label>
          <button
            id="email-reminders-toggle"
            type="button"
            role="switch"
            aria-checked={remindersEnabled}
            className={`${styles.switchBtn} ${remindersEnabled ? styles.switchBtnOn : ''}`}
            onClick={() => setRemindersEnabled((prev) => !prev)}
          >
            {remindersEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {remindersEnabled && (
          <div className={styles.subSection}>
            <p className={styles.subHeading}>Remind me before the deadline</p>
            <div className={styles.prefRow}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="reminder-days-before">
                  Days before deadline
                </label>
                <select
                  id="reminder-days-before"
                  className={styles.input}
                  value={daysBefore}
                  onChange={(e) => setDaysBefore(Number(e.target.value))}
                >
                  <option value={0}>Same day (0 days)</option>
                  <option value={1}>1 day</option>
                  <option value={2}>2 days</option>
                  <option value={3}>3 days</option>
                  <option value={5}>5 days</option>
                  <option value={7}>7 days</option>
                </select>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="reminder-time">
                  Reminder time
                </label>
                <input
                  id="reminder-time"
                  type="time"
                  className={styles.input}
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>
        )}

        <div className={styles.actions}>
          <Button type="submit" disabled={isSavingPrefs}>
            {isSavingPrefs ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </div>
  );
}
