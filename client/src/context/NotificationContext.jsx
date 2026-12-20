import React, { createContext, useContext, useState, useCallback } from 'react';
import client from '../api/client';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnread = useCallback(async () => {
    try {
      const { data } = await client.get('/notifications?read=false');
      setUnreadCount(data.length);
    } catch {
      // silently ignore — bell shows stale count on network error
    }
  }, []);

  return (
    <NotificationContext.Provider value={{ unreadCount, refreshUnread }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
