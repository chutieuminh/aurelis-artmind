import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Footer from './components/Footer.jsx';
import ChatbotWidget from './components/ChatbotWidget.jsx';
import { selectIsAuthed, selectIsAdmin } from './features/auth/authSlice.js';

import Home from './pages/Home.jsx';

const Navbar = lazy(() => import('./components/Navbar.jsx'));
const Gallery = lazy(() => import('./pages/Gallery.jsx'));
const PaintingDetails = lazy(() => import('./pages/PaintingDetails.jsx'));
const AISearch = lazy(() => import('./pages/AISearch.jsx'));
const AIRecognition = lazy(() => import('./pages/AIRecognition.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Favorites = lazy(() => import('./pages/Favorites.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Upload = lazy(() => import('./pages/Upload.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
const VirtualGallery = lazy(() => import('./pages/VirtualGallery.jsx'));

function Protected({ children, admin, userOnly }) {
  const authed = useSelector(selectIsAuthed);
  const isAdmin = useSelector(selectIsAdmin);
  if (!authed) return <Navigate to="/login" replace />;
  if (admin && !isAdmin) return <Navigate to="/" replace />;
  if (userOnly && isAdmin) return <Navigate to="/admin/dashboard" replace />;
  return children;
}

export default function App() {
  const demo = import.meta.env.VITE_DEMO_MODE === 'true';
  const location = useLocation();
  const isHome = location.pathname === '/';
  const isAdminArea = location.pathname.startsWith('/admin');
  const isImmersive = location.pathname.startsWith('/virtual-gallery');
  const hasGlobalChrome = !isHome && !isAdminArea && !isImmersive;

  return (
    <>
      {hasGlobalChrome && <Suspense fallback={null}><Navbar /></Suspense>}
      {demo && hasGlobalChrome && <div role="status" style={{textAlign:'center',fontSize:12,padding:'8px',background:'#ece8e0',color:'#32291f'}}>Static demo · Gallery and keyword search · Live AI and accounts unavailable</div>}
      <main className={hasGlobalChrome ? 'site-main--with-header' : undefined}>
        <Suspense fallback={<div className="route-loading" role="status" aria-label="Loading"><div className="spinner" /></div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/virtual-gallery" element={<VirtualGallery />} />
            <Route path="/gallery" element={<Gallery />} />
            <Route path="/paintings/:slug" element={<PaintingDetails />} />
            <Route path="/ai-search" element={<AISearch />} />
            <Route path="/ai-recognition" element={<AIRecognition />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/dashboard" element={<Protected userOnly><Dashboard /></Protected>} />
            <Route path="/upload" element={<Protected userOnly><Upload /></Protected>} />
            <Route path="/favorites" element={<Protected userOnly><Favorites /></Protected>} />
            <Route path="/profile" element={<Protected userOnly><Profile /></Protected>} />
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="/admin/dashboard" element={<Protected admin><AdminDashboard /></Protected>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      {hasGlobalChrome && <Footer />}
      {hasGlobalChrome && !demo && <ChatbotWidget />}
    </>
  );
}
