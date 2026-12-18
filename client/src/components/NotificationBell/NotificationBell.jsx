import React, { useEffect, useState } from 'react';
import client from '../../api/client';
import styles from './NotificationBell.module.css';

export default function NotificationBell() {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    client.get('/notifications?read=false')
      .then(r => setUnread(r.data.length))
      .catch(() => {});
  }, []);

  return (
    <span className={styles.bell}>
      🔔
      {unread > 0 && <span className={styles.badge}>{unread}</span>}
    </span>
  );
}
