import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import styles from './Register.module.css';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(email, password);
      navigate('/inventory');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.page}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <h1 className={styles.title}>ShelfLife</h1>
        <h2 className={styles.subtitle}>Create account</h2>
        {error && <p className={styles.error}>{error}</p>}
        <label className={styles.label}>Email
          <input className={styles.input} type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </label>
        <label className={styles.label}>Password (min 8 characters)
          <input className={styles.input} type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} required />
        </label>
        <button className={styles.btn} type="submit" disabled={loading}>
          {loading ? 'Creating account…' : 'Create account'}
        </button>
        <p className={styles.switch}>Already have an account? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
