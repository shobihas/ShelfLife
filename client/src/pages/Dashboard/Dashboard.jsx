import React, { useState, useEffect } from 'react';
import client from '../../api/client';
import styles from './Dashboard.module.css';

function fmt(val) {
  if (val == null) return '—';
  return `$${val.toFixed(2)}`;
}

function fmtRate(rate) {
  if (rate == null) return 'N/A';
  return `${(rate * 100).toFixed(1)}%`;
}

export default function Dashboard() {
  const today = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(thirtyDaysAgo);
  const [endDate, setEndDate] = useState(today);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    client.get('/dashboard', { params: { startDate, endDate } })
      .then(r => setData(r.data))
      .catch(() => setError('Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [startDate, endDate]);

  return (
    <div>
      <h2>Dashboard</h2>

      <div className={styles.filters}>
        <label>From <input type="date" value={startDate} max={endDate} onChange={e => setStartDate(e.target.value)} /></label>
        <label>To <input type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)} /></label>
      </div>

      {error && <p className={styles.error}>{error}</p>}
      {loading && <p>Loading…</p>}

      {!loading && data && (
        <>
          <div className={styles.cards}>
            <div className={`${styles.card} ${styles.saved}`}>
              <div className={styles.cardLabel}>Food Saved (value)</div>
              <div className={styles.cardValue}>{fmt(data.savedValue)}</div>
              <div className={styles.cardSub}>{data.savedCount} logs</div>
            </div>
            <div className={`${styles.card} ${styles.wasted}`}>
              <div className={styles.cardLabel}>Food Wasted (value)</div>
              <div className={styles.cardValue}>{fmt(data.wastedValue)}</div>
              <div className={styles.cardSub}>{data.wastedCount} logs</div>
            </div>
            <div className={`${styles.card} ${styles.rate}`}>
              <div className={styles.cardLabel}>Save Rate</div>
              <div className={styles.cardValue}>{fmtRate(data.saveRate)}</div>
              <div className={styles.cardSub}>saved / (saved + wasted)</div>
            </div>
            <div className={`${styles.card} ${styles.rescued}`}>
              <div className={styles.cardLabel}>Rescued</div>
              <div className={styles.cardValue}>{data.rescuedCount}</div>
              <div className={styles.cardSub}>{fmt(data.rescuedValue)} consumed while expiring soon</div>
            </div>
          </div>

          {data.itemsExcluded > 0 && (
            <p className={styles.note}>
              ⚠ {data.itemsExcluded} log{data.itemsExcluded !== 1 ? 's' : ''} excluded from money totals (no price set).
            </p>
          )}
        </>
      )}
    </div>
  );
}
