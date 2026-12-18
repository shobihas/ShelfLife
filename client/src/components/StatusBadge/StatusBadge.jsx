import React from 'react';
import styles from './StatusBadge.module.css';

const LABELS = { fresh: 'Fresh', expiring_soon: 'Expiring Soon', expired: 'Expired' };

export default function StatusBadge({ status }) {
  return <span className={`${styles.badge} ${styles[status] || ''}`}>{LABELS[status] ?? status}</span>;
}
