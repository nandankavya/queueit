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
  const [selected, select] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [slots, setSlots] = useState([]);
  const [closed, setClosed] = useState(false);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(null);
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    setFailed(false);
    select(null);
    api.getSlots(queueId).then((res) => {
      setSlots(res.slots || []);
      setClosed(res.closed);
      setReason(res.reason);
    }).catch(() => setFailed(true)).finally(() => setLoading(false));
  }, [queueId, attempt]);

  const handleBook = async (slotId) => {
    if (!user) return navigate('/login', { state: { from: window.location.pathname } });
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
        retry(n => n + 1);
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
          <p className="eyebrow">Today · {new Date().toLocaleDateString([], {weekday:'long', day:'numeric', month:'long'})}</p>
          <h1 style={{ fontSize: 24 }}>Choose a time</h1>
          <p className="muted">Select an available time, then confirm your booking.</p>
        </div>

        {loading ? (
          <CardSkeleton count={3} />
        ) : failed ? (
          <div role="alert" className="card">Couldn’t load times. <button className="chip" onClick={()=>retry(attempt+1)}>Retry</button></div>
        ) : closed ? (
          <div className="card"><div className="center-note"><Coffee size={28} /><p>{reason || 'Not accepting bookings right now.'}</p></div></div>
        ) : slots.length === 0 ? (
          <div className="card"><div className="center-note"><Clock3 size={28} /><p>No open slots left for today.</p></div></div>
        ) : (
          <section className="schedule">
            <div className="times">
              {slots.map(s => (
                <button key={s._id} aria-pressed={selected?._id === s._id}
                  disabled={!!booking || s.seatsLeft < 1} onClick={() => select(s)}>
                  {new Date(s.slotTime).toLocaleTimeString([], { hour:'numeric', minute:'2-digit' })}
                  <small>{s.seatsLeft} seat{s.seatsLeft === 1 ? '' : 's'} left</small>
                </button>
              ))}
            </div>
            <footer>
              <span aria-live="polite">{selected ? 'Today · ' + new Date(selected.slotTime).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) : 'No time selected'}</span>
              <button className="btn primary" disabled={!selected || !!booking} onClick={()=>handleBook(selected._id)}>
                {booking ? 'Booking…' : user ? 'Confirm booking' : 'Log in to book'}
              </button>
            </footer>
          </section>
        )}
      </div>
    </Shell>
  );
}
