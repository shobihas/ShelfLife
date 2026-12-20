import React, { useEffect } from 'react';
import { useNotifications } from '../../context/NotificationContext';
import styles from './NotificationBell.module.css';

export default function NotificationBell() {
  const { unreadCount, refreshUnread } = useNotifications();

  useEffect(() => { refreshUnread(); }, [refreshUnread]);

  return (
    <span className={styles.bell}>
      🔔
      {unreadCount > 0 && <span className={styles.badge}>{unreadCount}</span>}
    </span>
  );
}
