import React, { useEffect, useState, useCallback } from 'react';
import client from '../../api/client';
import StatusBadge from '../../components/StatusBadge/StatusBadge';
import ItemForm from './ItemForm';
import LogForm from './LogForm';
import styles from './Inventory.module.css';

const CATEGORIES = ['produce', 'dairy', 'meat', 'bakery', 'pantry', 'frozen', 'beverages', 'other'];
const STATUSES = ['fresh', 'expiring_soon', 'expired'];

export default function Inventory() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [showItemForm, setShowItemForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [logItem, setLogItem] = useState(null);
  const [error, setError] = useState('');

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filterCategory) params.category = filterCategory;
      if (filterStatus) params.status = filterStatus;
      const { data } = await client.get('/items', { params });
      setItems(data);
    } catch {
      setError('Failed to load items');
    } finally {
      setLoading(false);
    }
  }, [filterCategory, filterStatus]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  async function handleDelete(id) {
    if (!window.confirm('Delete this item?')) return;
    await client.delete(`/items/${id}`);
    fetchItems();
  }

  return (
    <div>
      <div className={styles.header}>
        <h2>Inventory</h2>
        <button className={styles.addBtn} onClick={() => { setEditItem(null); setShowItemForm(true); }}>+ Add item</button>
      </div>

      <div className={styles.filters}>
        <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </select>
      </div>

      {error && <p className={styles.error}>{error}</p>}
      {loading ? <p>Loading…</p> : (
        items.length === 0 ? <p className={styles.empty}>No items found.</p> : (
          <div className={styles.grid}>
            {items.map(item => (
              <div key={item._id} className={styles.card}>
                <div className={styles.cardTop}>
                  <strong>{item.name}</strong>
                  <StatusBadge status={item.status} />
                </div>
                <p className={styles.meta}>
                  {item.category} · {item.quantity.value} {item.quantity.unit}
                  {item.pricePerUnit != null && ` · $${item.pricePerUnit.toFixed(2)}/unit`}
                </p>
                <p className={styles.meta}>Expires: {item.expiryDate.slice(0, 10)}</p>
                <div className={styles.actions}>
                  <button onClick={() => setLogItem(item)}>Log</button>
                  <button onClick={() => { setEditItem(item); setShowItemForm(true); }}>Edit</button>
                  <button className={styles.deleteBtn} onClick={() => handleDelete(item._id)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {showItemForm && (
        <ItemForm
          item={editItem}
          onClose={() => setShowItemForm(false)}
          onSaved={() => { setShowItemForm(false); fetchItems(); }}
        />
      )}

      {logItem && (
        <LogForm
          item={logItem}
          onClose={() => setLogItem(null)}
          onSaved={() => { setLogItem(null); fetchItems(); }}
        />
      )}
    </div>
  );
}
