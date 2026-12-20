import React, { useState, useEffect, useCallback } from 'react';
import client from '../../api/client';
import { useNotifications } from '../../context/NotificationContext';
import styles from './Notifications.module.css';

export default function Notifications() {
  const { refreshUnread } = useNotifications();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get('/notifications');
      setNotifications(data);
    } catch {
      setError('Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  async function markOneRead(id) {
    await client.patch(`/notifications/${id}/read`);
    setNotifications(prev => prev.map(n => n._id === id ? { ...n, read: true } : n));
    refreshUnread();
  }

  async function markAllRead() {
    await client.patch('/notifications/read-all');
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    refreshUnread();
  }

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <div>
      <div className={styles.header}>
        <h2>Notifications {unreadCount > 0 && <span className={styles.badge}>{unreadCount}</span>}</h2>
        {unreadCount > 0 && (
          <button className={styles.markAllBtn} onClick={markAllRead}>Mark all read</button>
        )}
      </div>

      {error && <p className={styles.error}>{error}</p>}
      {loading && <p>Loading…</p>}

      {!loading && notifications.length === 0 && (
        <p className={styles.empty}>No notifications.</p>
      )}

      <ul className={styles.list}>
        {notifications.map(n => (
          <li key={n._id} className={`${styles.item} ${n.read ? styles.read : styles.unread}`}>
            <div className={styles.itemContent}>
              <span className={styles.type}>{n.type === 'expired' ? '🔴 Expired' : '🟡 Expiring soon'}</span>
              <strong>{n.itemName}</strong>
              <span className={styles.date}>{n.notifDate}</span>
            </div>
            {!n.read && (
              <button className={styles.readBtn} onClick={() => markOneRead(n._id)}>Mark read</button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
