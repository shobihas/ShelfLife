import React, { useState } from 'react';
import client from '../../api/client';
import styles from './Modal.module.css';

export default function LogForm({ item, onClose, onSaved, onConflict }) {
  const [type, setType] = useState('consumed');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await client.post('/logs', {
        itemId: item._id,
        type,
        quantity: { value: Number(amount), unit: item.quantity.unit },
      });
      onSaved();
    } catch (err) {
      if (err.response?.status === 409) {
        setError('Not enough quantity remaining — the form has been updated with the latest amount.');
        onConflict?.();
      } else {
        setError(err.response?.data?.error || 'Log failed');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h3>Log — {item.name}</h3>
        <p style={{ color: '#555', fontSize: '0.875rem' }}>
          Remaining: {item.quantity.value} {item.quantity.unit}
        </p>
        {error && <p className={styles.error}>{error}</p>}
        <form onSubmit={handleSubmit} className={styles.form}>
          <label>Type
            <select value={type} onChange={e => setType(e.target.value)}>
              <option value="consumed">Consumed</option>
              <option value="wasted">Wasted</option>
            </select>
          </label>
          <label>
            Amount ({item.quantity.unit})
            <input
              type="number"
              min="0.001"
              max={item.quantity.value}
              step="any"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              required
            />
          </label>
          <div className={styles.btns}>
            <button type="submit" disabled={saving}>{saving ? 'Logging…' : 'Log'}</button>
            <button type="button" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}
