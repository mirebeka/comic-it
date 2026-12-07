import { useSearchParams, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import './ResetPassword.css';
import PasswordField from '../components/PasswordField';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState('');

  const submit = async (e) => {
    e.preventDefault();

    if (!password || !confirmPassword) {
      setMsg('Please fill both fields.');
      return;
    }
    if (password !== confirmPassword) {
      setMsg('Passwords do not match');
      return;
    }

    try {
      const resp = await fetch('/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });

      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        setMsg(data.message || 'Reset failed');
        return;
      }

      setMsg('Password updated. You can log in now.');
      setTimeout(() => navigate('/login'), 1200);
    } catch {
      setMsg('Network error');
    }
  };

  return (
    <div className="reset-wrapper">
      <form onSubmit={submit} className="card reset-form">
        <h2>Set a new password</h2>

        <PasswordField
          className="text-input"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="new password"
        />

        <PasswordField
          className="text-input"
          value={confirmPassword}
          onChange={e => setConfirmPassword(e.target.value)}
          placeholder="confirm password"
        />

        <button type="submit" className="btn btn-yellow reset-save">
          Save
        </button>

        {msg && <div className="reset-msg">{msg}</div>}
      </form>
    </div>
  );
}
