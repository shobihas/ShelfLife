import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import styles from './Login.module.css';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (searchParams.get('expired') === '1') {
      setInfo('Session expired, please log in again.');
      setSearchParams({}, { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/inventory');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.page}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <h1 className={styles.title}>ShelfLife</h1>
        <h2 className={styles.subtitle}>Sign in</h2>
        {info && <p className={styles.info}>{info}</p>}
        {error && <p className={styles.error}>{error}</p>}
        <label className={styles.label}>Email
          <input className={styles.input} type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </label>
        <label className={styles.label}>Password
          <input className={styles.input} type="password" value={password} onChange={e => setPassword(e.target.value)} required />
        </label>
        <button className={styles.btn} type="submit" disabled={loading}>
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
        <p className={styles.switch}>No account? <Link to="/register">Register</Link></p>
      </form>
    </div>
  );
}
