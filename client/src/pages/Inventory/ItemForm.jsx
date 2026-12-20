import React, { useState } from 'react';
import client from '../../api/client';
import styles from './Modal.module.css';

const CATEGORIES = ['produce', 'dairy', 'meat', 'bakery', 'pantry', 'frozen', 'beverages', 'other'];
const UNITS = ['g', 'kg', 'ml', 'l', 'pcs', 'pack'];

function todayUtcString() {
  return new Date().toISOString().slice(0, 10);
}

export default function ItemForm({ item, onClose, onSaved }) {
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState(item?.category ?? 'produce');
  const [qtyValue, setQtyValue] = useState(item?.quantity.value ?? '');
  const [qtyUnit, setQtyUnit] = useState(item?.quantity.unit ?? 'g');
  const [price, setPrice] = useState(item?.pricePerUnit ?? '');
  const [expiryDate, setExpiryDate] = useState(item?.expiryDate?.slice(0, 10) ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const isPastDate = expiryDate !== '' && expiryDate < todayUtcString();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (Number(qtyValue) <= 0) {
      setError('Quantity must be greater than 0');
      return;
    }
    setSaving(true);
    const payload = {
      name,
      category,
      quantity: { value: Number(qtyValue), unit: qtyUnit },
      pricePerUnit: price !== '' ? Number(price) : null,
      expiryDate,
    };
    try {
      if (item) {
        await client.patch(`/items/${item._id}`, payload);
      } else {
        await client.post('/items', payload);
      }
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h3>{item ? 'Edit item' : 'Add item'}</h3>
        {error && <p className={styles.error}>{error}</p>}
        <form onSubmit={handleSubmit} className={styles.form}>
          <label>Name <input value={name} onChange={e => setName(e.target.value)} required /></label>
          <label>Category
            <select value={category} onChange={e => setCategory(e.target.value)}>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <div className={styles.row}>
            <label>Quantity <input type="number" min="0.001" step="any" value={qtyValue} onChange={e => setQtyValue(e.target.value)} required /></label>
            <label>Unit
              <select value={qtyUnit} onChange={e => setQtyUnit(e.target.value)}>
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
          </div>
          <label>Price per {qtyUnit} (optional) <input type="number" min="0" step="any" value={price} onChange={e => setPrice(e.target.value)} /></label>
          <label>Expiry date <input type="date" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} required /></label>
          {isPastDate && (
            <p className={styles.warning}>This date is in the past — the item will appear as Expired immediately.</p>
          )}
          <div className={styles.btns}>
            <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}
