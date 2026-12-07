import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { ToastContainer } from 'react-toastify';

import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Home from './pages/Home';
import Signup from './pages/Signup';
import Login from './pages/Login';
import HowItWorks from "./pages/HowItWorks.jsx";
import AboutUs from './pages/AboutUs';
import Explore from './pages/Explore';
import FAQ from './pages/FAQ';
import Profile from './pages/Profile';
import Create from './pages/Create';
import Editor from './pages/Editor';
import ProtectedRoute from './components/ProtectedRoute';
import ResetPassword from './pages/ResetPassword.jsx';



function App() {
  return (
    <BrowserRouter>
      <div className="app-container">
        <Sidebar />
        <div className="main-content">
          <Header />
          <div className="content-box">
            <Routes>
              <Route path='/' element={<Home />} />
              <Route path='/signup' element={<Signup />} />
              <Route path='/login' element={<Login />} />
              <Route path="/how-it-works" element={<HowItWorks />} />
              <Route path='/about-us' element={<AboutUs />} />
              <Route path='/explore' element={<Explore />} />
              <Route path='/faq' element={<FAQ />} />

              <Route path='/profile' element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path='/create' element={<ProtectedRoute><Create /></ProtectedRoute>} />
              <Route path="/editor/:comicId" element={<ProtectedRoute><Editor /></ProtectedRoute>} />
              <Route path="/reset-password" element={<ResetPassword />} />

            </Routes>
          </div>
        </div>
      </div>

      <ToastContainer position="top-center" autoClose={3000} theme='dark' />
    </BrowserRouter>
  );
}


export default App;
