import { useEffect, useState } from 'react';
import './Profile.css';
import './PageCommon.css';
import api from '../lib/api';
import { toast } from 'react-toastify';

 function Profile() {
  const [me, setMe] = useState(null);
  const [count, setCount] = useState(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      // 1) felhasználó adatai
      try {
        const { data } = await api.get('/api/me');
        if (!mounted) return;
        setMe(data);
        // tartsuk szinkronban a localStorage-t is (ha használod máshol)
        localStorage.setItem('user', JSON.stringify(data));
      } catch (e) {
        // ha nem elérhető az API, használjuk a localStorage-t fallbacknek
        const fallback = JSON.parse(localStorage.getItem('user') || '{}');
        setMe(fallback);
      }

      // 2) saját comicok száma
      try {
        // ha van /api/comics?mine=1, egyszerűen lekérjük és megszámoljuk
        const { data } = await api.get('/api/comics?mine=1');
        if (!mounted) return;
        setCount(Array.isArray(data) ? data.length : (data?.count ?? 0));
      } catch (e) {
        setCount(0); // békés fallback
      }
    })();

    return () => (mounted = false);
  }, []);



  if (!me) return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">My Profile</h1>
      </header>
      <div className="page-card profile"><p>Loading…</p></div>
    </div>
  );

  const username = me.username || me.name || '—';
  const email = me.email || '—';
  const created = me.created_at || me.createdAt || me.created || null;

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">My Profile</h1>
      </header>

      <div className="page-card profile">
        <dl className="kv">
          <dt>Username:</dt><dd>{username}</dd>
          <dt>Email:</dt><dd>{email}</dd>
          <dt>Number of comics created:</dt><dd>{count ?? '—'}</dd>
        </dl>
      </div>
    </div>
  );
}

export default Profile;
