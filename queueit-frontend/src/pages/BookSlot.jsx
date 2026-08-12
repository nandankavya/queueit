import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, Clock3, Coffee } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import { CardSkeleton } from '../components/Skeleton.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useToast } from '../ToastContext.jsx';

export default function BookSlot() {
  const { venueId, queueId } = useParams();
  const [slots, setSlots] = useState([]);
  const [closed, setClosed] = useState(false);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(null);
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    api.getSlots(queueId).then((res) => {
      setSlots(res.slots || []);
      setClosed(res.closed);
      setReason(res.reason);
    }).finally(() => setLoading(false));
  }, [queueId]);

  const handleBook = async (slotId) => {
    if (!user) return navigate('/login');
    if (user.role !== 'user') return showToast('Only customer accounts can book a slot', 'error');
    setBooking(slotId);
    try {
      const res = await api.bookSlot(slotId);
      showToast('Slot booked! Redirecting to live tracking…', 'success');
      navigate(`/track/${res.token._id}`);
    } catch (err) {
      if (err.existingTokenId) {
        showToast('You already have an active token here', 'info');
        navigate(`/track/${err.existingTokenId}`);
      } else {
        showToast(err.message || 'Could not book', 'error');
      }
    } finally {
      setBooking(null);
    }
  };

  return (
    <Shell>
      <div className="page">
        <button className="btn ghost sm" onClick={() => navigate(`/venues/${venueId}`)} style={{ marginBottom: 16 }}>
          <ChevronLeft size={14} /> Back to venue
        </button>

        <div className="page-header">
          <p className="eyebrow">Book a slot</p>
          <h1 style={{ fontSize: 24 }}>Choose a time today</h1>
          <p className="muted">Your spot is reserved instantly — check in as your time nears.</p>
        </div>

        {loading ? (
          <CardSkeleton count={3} />
        ) : closed ? (
          <div className="card"><div className="center-note"><Coffee size={28} /><p>{reason || 'Not accepting bookings right now.'}</p></div></div>
        ) : slots.length === 0 ? (
          <div className="card"><div className="center-note"><Clock3 size={28} /><p>No open slots left for today.</p></div></div>
        ) : (
          <div className="card-grid">
            {slots.map((s) => (
              <div className="card" key={s._id}>
                <div className="card-row">
                  <div>
                    <p className="card-title">{new Date(s.slotTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
                    <p className="card-sub">{s.seatsLeft} seat{s.seatsLeft === 1 ? '' : 's'} left</p>
                  </div>
                </div>
                <button className="btn primary block" disabled={booking === s._id} onClick={() => handleBook(s._id)}>
                  {booking === s._id ? 'Booking…' : 'Book this slot'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}
