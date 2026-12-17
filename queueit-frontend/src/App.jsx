import { Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home.jsx';
import Register from './pages/Register.jsx';
import Login from './pages/Login.jsx';
import VenueDetail from './pages/VenueDetail.jsx';
import BookSlot from './pages/BookSlot.jsx';
import LiveTracking from './pages/LiveTracking.jsx';
import VendorDashboard from './pages/VendorDashboard.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import { useAuth } from './AuthContext.jsx';

function RequireAuth({ children, roles }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" state={{ from: window.location.pathname }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/register" element={<Register />} />
      <Route path="/login" element={<Login />} />
      <Route path="/venues/:id" element={<VenueDetail />} />
      <Route path="/venues/:venueId/queues/:queueId/book" element={<BookSlot />} />
      <Route
        path="/track/:tokenId"
        element={
          <RequireAuth>
            <LiveTracking />
          </RequireAuth>
        }
      />
      <Route
        path="/vendor"
        element={
          <RequireAuth roles={['vendor', 'staff']}>
            <VendorDashboard />
          </RequireAuth>
        }
      />
      <Route
        path="/admin"
        element={
          <RequireAuth roles={['admin']}>
            <AdminDashboard />
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
