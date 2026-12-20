import React, { useState, useEffect } from 'react';
import client from '../../api/client';
import styles from './Reports.module.css';

const CATEGORIES = ['produce', 'dairy', 'meat', 'bakery', 'pantry', 'frozen', 'beverages', 'other'];

export default function Reports() {
  const today = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(thirtyDaysAgo);
  const [endDate, setEndDate] = useState(today);
  const [category, setCategory] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    const params = { startDate, endDate };
    if (category) params.category = category;
    client.get('/reports/waste', { params })
      .then(r => setData(r.data))
      .catch(() => setError('Failed to load report'))
      .finally(() => setLoading(false));
  }, [startDate, endDate, category]);

  return (
    <div>
      <h2>Waste Report</h2>

      <div className={styles.filters}>
        <label>From <input type="date" value={startDate} max={endDate} onChange={e => setStartDate(e.target.value)} /></label>
        <label>To <input type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)} /></label>
        <label>Category
          <select value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>

      {error && <p className={styles.error}>{error}</p>}
      {loading && <p>Loading…</p>}

      {!loading && data && (
        <>
          {data.rows.length === 0 ? (
            <p className={styles.empty}>No wasted logs in this period.</p>
          ) : (
            <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Unit</th>
                  <th>Logs</th>
                  <th>Quantity wasted</th>
                  <th>Value wasted</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => (
                  <tr key={i}>
                    <td>{row.category}</td>
                    <td>{row.unit}</td>
                    <td>{row.wastedCount}</td>
                    <td>{row.wastedQuantity} {row.unit}</td>
                    <td>{row.wastedValue != null ? `$${row.wastedValue.toFixed(2)}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}

          {data.itemsExcluded > 0 && (
            <p className={styles.note}>
              ⚠ {data.itemsExcluded} log{data.itemsExcluded !== 1 ? 's' : ''} excluded from value totals (no price set).
            </p>
          )}
        </>
      )}
    </div>
  );
}
