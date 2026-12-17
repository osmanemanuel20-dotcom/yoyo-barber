import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Home from './pages/Home';
import Booking from './pages/Booking';
import BookingView from './pages/BookingView';

const Admin = lazy(() => import('./admin/Admin'));

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/programare" element={<Booking />} />
      <Route path="/p/:token" element={<BookingView />} />
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<div className="center-page">Se încarcă…</div>}>
            <Admin />
          </Suspense>
        }
      />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
