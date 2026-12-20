import React, { useState, useEffect } from 'react';
import client from '../../api/client';
import styles from './Settings.module.css';

export default function Settings() {
  const [email, setEmail] = useState('');
  const [days, setDays] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    client.get('/users/me')
      .then(({ data }) => {
        setEmail(data.email);
        setDays(String(data.expiringSoonDays));
      })
      .catch(() => setError('Failed to load settings'))
      .finally(() => setLoading(false));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    const val = Number(days);
    if (!Number.isInteger(val) || val < 1 || val > 14) {
      setError('Expiring-soon threshold must be a whole number between 1 and 14.');
      return;
    }
    setSaving(true);
    try {
      await client.patch('/users/me', { expiringSoonDays: val });
      setSuccess('Settings saved.');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h2 className={styles.title}>Settings</h2>
        {loading && <p>Loading…</p>}
        {!loading && (
          <form onSubmit={handleSubmit} className={styles.form}>
            {error && <p className={styles.error}>{error}</p>}
            {success && <p className={styles.success}>{success}</p>}
            <label className={styles.label}>
              Email
              <input className={styles.input} type="email" value={email} disabled />
            </label>
            <label className={styles.label}>
              Expiring-soon threshold (days, 1–14)
              <input
                className={styles.input}
                type="number"
                min="1"
                max="14"
                step="1"
                value={days}
                onChange={e => setDays(e.target.value)}
                required
              />
            </label>
            <button className={styles.btn} type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save settings'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
