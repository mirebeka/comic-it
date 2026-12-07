import './Header.css';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { resolveHeaderAvatar, DEFAULT_AVATAR } from '../lib/avatars';

function Header() {
  const location = useLocation();
  const navigate = useNavigate();

  const [isLoggedIn, setIsLoggedIn] = useState(!!localStorage.getItem('token'));
  const [avatar, setAvatar] = useState(DEFAULT_AVATAR);

  // editor nézetben rejtve marad a header
  const hide = location.pathname.startsWith('/editor/');

  // egy helyen szinkronizáljuk a fejléc állapotát
  const syncHeader = () => {
    setIsLoggedIn(!!localStorage.getItem('token'));
    const saved =
      localStorage.getItem('avatar_url') ||
      localStorage.getItem('selectedAvatar');
    setAvatar(resolveHeaderAvatar(saved));
  };

  useEffect(() => {
    // első renderkor is
    syncHeader();

    const onAuth = () => syncHeader();            // login / logout
    const onProfile = () => syncHeader();         // avatar mentés
    const onStorage = (e) => {
      if (!e.key || ['token','avatar_url','selectedAvatar'].includes(e.key)) {
        syncHeader();
      }
    };

    window.addEventListener('auth-changed', onAuth);
    window.addEventListener('profile-updated', onProfile);
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener('auth-changed', onAuth);
      window.removeEventListener('profile-updated', onProfile);
      window.removeEventListener('storage', onStorage);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLogout = () => {
    if (!window.confirm('Are you sure you want to log out?')) return;

    // token + avatar kulcsok törlése, hogy új usernél default legyen
    localStorage.removeItem('token');
    localStorage.removeItem('avatar_url');
    localStorage.removeItem('selectedAvatar');

    window.dispatchEvent(new Event('profile-updated'));
    window.dispatchEvent(new Event('auth-changed'));

    navigate('/');
  };

  if (hide) return null;

  return (
    <header className="header">
      <div className="header-row">
        <div className="header-left" />
        <div className="header-center">
          <div className="auth-section">
            {!isLoggedIn ? (
              <>
                <Link to="/signup" className="btn btn-yellow">SIGN UP</Link>
                <Link to="/login" className="btn btn-yellow">LOG IN</Link>
              </>
            ) : (
              <button className="btn btn-red" onClick={handleLogout}>LOG OUT</button>
            )}
          </div>

          <nav className="nav-section">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/how-it-works">How it Works</NavLink>
            <NavLink to="/about-us">About</NavLink>
          </nav>
        </div>

        <div className="header-right">
          {isLoggedIn && (
            <Link to="/profile" className="profile-btn" aria-label="Open profile">
              <img
                src={avatar}
                alt="My Profile"
                className="profile-avatar"
                draggable={false}
                onError={(e) => { e.currentTarget.src = DEFAULT_AVATAR; }}
              />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;

