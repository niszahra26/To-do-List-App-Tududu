import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button/Button';
import { useToast } from '../../components/Toast/useToast';
import { useAuth } from '../../hooks/useAuth';
import { userService } from '../../services/userService';
import styles from './ProfilePage.module.css';

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { showSuccess } = useToast();

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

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
    </div>
  );
}
