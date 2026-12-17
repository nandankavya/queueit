import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MapPin, Clock, Zap, CalendarClock, Coffee, Navigation } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import { CardSkeleton } from '../components/Skeleton.jsx';
import QueueVisualizer from '../components/QueueVisualizer.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useToast } from '../ToastContext.jsx';
import { useBrowserLocation, distanceKm, approxTravelMinutes } from '../geo.js';

const DAY_LABELS = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

export default function VenueDetail() {
  const { id } = useParams();
  const [venue, setVenue] = useState(null);
  const [queues, setQueues] = useState([]);
  const [scheduledBreak, setScheduledBreak] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(null);
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { coords } = useBrowserLocation();

  const load = () => {
    api.getVenue(id).then((res) => {
      setVenue(res.venue);
      setQueues(res.queues || []);
      setScheduledBreak(res.scheduledBreak);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [id]);

  const handleJoin = async (queueId) => {
    if (!user) return navigate('/login', { state: { from: window.location.pathname } });
    if (user.role !== 'user') return showToast('Only customer accounts can join a queue', 'error');
    setJoining(queueId);
    try {
      const res = await api.joinQueue(queueId);
      showToast('Joined! Redirecting to live tracking…', 'success');
      navigate(`/track/${res.token._id}`);
    } catch (err) {
      if (err.existingTokenId) {
        showToast('You already have an active token here', 'info');
        navigate(`/track/${err.existingTokenId}`);
      } else {
        showToast(err.message || 'Could not join', 'error');
      }
    } finally {
      setJoining(null);
    }
  };

  if (loading) {
    return (
      <Shell>
        <div className="page"><CardSkeleton count={3} /></div>
      </Shell>
    );
  }

  if (!venue) {
    return (
      <Shell>
        <div className="page"><div className="center-note">Venue not found.</div></div>
      </Shell>
    );
  }

  let km = null, travelMin = null;
  if (coords && venue.location?.lat != null && venue.location?.lng != null) {
    km = distanceKm(coords.lat, coords.lng, venue.location.lat, venue.location.lng);
    travelMin = approxTravelMinutes(km);
  }

  return (
    <Shell>
      <div className="page">
        <div className="page-header">
          <p className="eyebrow">{venue.category}</p>
          <h1 style={{ fontSize: 28 }}>{venue.name}</h1>
          <div className="btn-row" style={{ marginTop: 4 }}>
            <p className="muted" style={{ margin: 0 }}><MapPin size={13} style={{ verticalAlign: -2, marginRight: 4 }} />{venue.address}</p>
            {km != null && <span className="loc-badge"><Navigation size={11} />{km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`} · ~{travelMin} min away</span>}
          </div>

          {venue.pausedToday && (
            <div className="info-box" style={{ marginTop: 12, background: 'var(--danger-soft)', color: 'var(--danger)', borderColor: 'var(--danger-line)' }}>
              <Coffee size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
              {venue.pauseLabel || 'This venue is on a short break'}
              {venue.pauseReturnEstimate && ` — back around ${new Date(venue.pauseReturnEstimate).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
            </div>
          )}
          {!venue.pausedToday && scheduledBreak && (
            <div className="info-box" style={{ marginTop: 12 }}>
              <Coffee size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
              {scheduledBreak.label} — back around {new Date(scheduledBreak.returnEstimate).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </div>
          )}
        </div>

        {venue.description && <p className="muted" style={{ marginBottom: 20 }}>{venue.description}</p>}

        <div className="card" style={{ paddingLeft: 20, marginBottom: 24 }}>
          <p className="section-title"><Clock size={15} /> Weekly hours</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px,1fr))', gap: 8, fontSize: 13 }}>
            {(venue.weeklyHours || []).map((h) => (
              <div key={h.day} style={{ color: h.isClosed ? 'var(--muted-soft)' : 'var(--ink)' }}>
                <strong>{DAY_LABELS[h.day]}</strong><br />
                {h.isClosed ? 'Closed' : `${h.open}–${h.close}`}
              </div>
            ))}
          </div>
        </div>


        <h2 className="area-title">Service queues <small>{queues.length}</small></h2>
        {queues.length === 0 ? (
          <div className="card"><div className="center-note">No queues set up yet — check back soon.</div></div>
        ) : (
          queues.map((q) => (
            <div className="card" key={q._id}>
              <div className="card-row">
                <div style={{ flex: 1 }}>
                  <p className="card-title">{q.name}</p>
                  <div className="btn-row" style={{ marginTop: 2, marginBottom: 10 }}>
                    <span className="badge neutral"><Zap size={12} />~{Math.round(q.averageServiceTime / 60)} min/customer</span>
                    {q.nowServing != null && <span className="badge">Now serving #{q.nowServing}</span>}
                  </div>
                  <QueueVisualizer count={q.waitingCount} />
                </div>
                {!q.isActive && <span className="badge paused">Paused</span>}
              </div>

              <div className="btn-row" style={{ marginTop: 14 }}>
                <button
                  className="btn primary"
                  disabled={!q.isActive || joining === q._id || venue.pausedToday}
                  onClick={() => handleJoin(q._id)}
                >
                  {joining === q._id ? 'Joining…' : 'Join now'}
                </button>
                <button
                  className="btn ghost"
                  disabled={!q.isActive || venue.pausedToday}
                  onClick={() => navigate(`/venues/${venue._id}/queues/${q._id}/book`)}
                >
                  <CalendarClock size={15} /> Book a slot
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </Shell>
  );
}
