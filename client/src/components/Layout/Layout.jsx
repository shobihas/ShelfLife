import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../NotificationBell/NotificationBell';
import styles from './Layout.module.css';

export default function Layout() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className={styles.shell}>
      <nav className={styles.nav}>
        <span className={styles.brand}>ShelfLife</span>
        <div className={styles.links}>
          <NavLink to="/inventory" className={({ isActive }) => isActive ? styles.active : ''}>Inventory</NavLink>
          <NavLink to="/dashboard" className={({ isActive }) => isActive ? styles.active : ''}>Dashboard</NavLink>
          <NavLink to="/reports" className={({ isActive }) => isActive ? styles.active : ''}>Reports</NavLink>
          <NavLink to="/notifications" className={({ isActive }) => isActive ? styles.active : ''}>
            <NotificationBell />
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => isActive ? styles.active : ''}>Settings</NavLink>
        </div>
        <button onClick={handleLogout} className={styles.logoutBtn}>Log out</button>
      </nav>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
