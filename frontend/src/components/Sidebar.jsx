import './Sidebar.css';
import { Link, useLocation } from 'react-router-dom';

function Sidebar() {
  const location = useLocation();
  if (location.pathname.startsWith('/editor/')) {
    return null;
  }

  
  return (
    <div className="sidebar">
      <Link to="/" className="sidebar-logo" aria-label="Homepage">
        <img src="/comic-logo.png" alt="Comic It! logo" className="logo" />
      </Link>
      
      <Link to="/create" className="btn btn-red">CREATE</Link>
      <Link to="/explore" className="btn btn-yellow">EXPLORE</Link>
      <Link to="/faq" className="btn btn-yellow">FAQ</Link>
    </div>
  );
}

export default Sidebar;
