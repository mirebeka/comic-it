import { Link } from 'react-router-dom';
import './Home.css';
import './PageCommon.css';
import { useEffect } from 'react';

export default function Home() {
  const isLoggedIn = !!localStorage.getItem('token');
useEffect(() => {
  // csak a Home-on tiltsuk a scrollt
  document.documentElement.classList.add('no-scroll');
  document.body.classList.add('no-scroll');

  const root = document.getElementById('root');
  if (root) root.classList.add('no-scroll-root');

  return () => {
    document.documentElement.classList.remove('no-scroll');
    document.body.classList.remove('no-scroll');
    if (root) root.classList.remove('no-scroll-root');
  };
}, []);

  
  
  return (
    
    <div className="home-page">
      <div className="comic-hero">
        <div className="comic-textbox">
          <h1 className="comic-title-unleash">
            Unleash Your Inner Child!
          </h1>
          <p className="comic-subtitle">
            Build your story panel by panel — choose characters, add text,
            and turn imagination into art.
          </p>

          <div className="comic-buttons">
            <Link
              to={isLoggedIn ? '/create' : '/signup'}
              className="btn btn-red big-btn"
            >
              Start Creating
            </Link>
            <Link to="/explore" className="btn btn-yellow big-btn">
              Explore Comics
            </Link>
          </div>
        </div>
      </div>

      <div className="home-bottom-text">
        <p>
          Make your story come alive  and share your creation with the world.
        </p>
      </div>
    </div>
  );
}
