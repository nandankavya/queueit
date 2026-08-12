import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin, Coffee, ArrowRight, Navigation, Clock3 } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import { CardSkeleton } from '../components/Skeleton.jsx';
import { TicketStackIllustration } from '../components/Illustrations.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useBrowserLocation, distanceKm, approxTravelMinutes } from '../geo.js';
import { useCountUp } from '../useCountUp.js';

export default function Home() {
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const { user } = useAuth();
  const navigate = useNavigate();
  const { coords, status } = useBrowserLocation();
  const venueCount = useCountUp(venues.length);

  useEffect(() => {
    api.listVenues().then((res) => setVenues(res.venues || [])).finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => {
    const set = new Set(venues.map((v) => v.category).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [venues]);

  const withDistance = useMemo(() => {
    return venues.map((v) => {
      if (coords && v.location?.lat != null && v.location?.lng != null) {
        const km = distanceKm(coords.lat, coords.lng, v.location.lat, v.location.lng);
        return { ...v, km, travelMin: approxTravelMinutes(km) };
      }
      return { ...v, km: null, travelMin: null };
    });
  }, [venues, coords]);

  const filtered = withDistance
    .filter((v) => {
      const matchesSearch = v.name.toLowerCase().includes(search.toLowerCase()) || v.category?.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = category === 'all' || v.category === category;
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (a.km == null && b.km == null) return 0;
      if (a.km == null) return 1;
      if (b.km == null) return -1;
      return a.km - b.km;
    });

  return (
    <Shell>
      <div className="page-wide">
        <div className="hero">
          <div className="hero-content" style={{ display: 'flex', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
            <div>
              <h1>{user ? `Welcome back, ${user.name?.split(' ')[0]}` : 'Skip the line. Not the service.'}</h1>
              <p>Join or book queues at your favourite barbers, clinics, gyms and cafes — then track your position live, right from your phone.</p>
              <div className="hero-stats">
                <div className="hero-stat"><div className="num count-up">{venueCount}</div><div className="lbl">Venues live</div></div>
                <div className="hero-stat"><div className="num">0 min</div><div className="lbl">Standing around</div></div>
                {status === 'granted' && <div className="hero-stat"><div className="num"><Navigation size={20} /></div><div className="lbl">Sorted near you</div></div>}
              </div>
            </div>
            <div className="illustration-wrap" style={{ flexShrink: 0 }}>
              <TicketStackIllustration size={160} />
            </div>
          </div>
        </div>

        <div className="page-header">
          <p className="eyebrow">Browse</p>
          <h2 style={{ fontSize: 22, margin: 0 }}>{status === 'granted' ? 'Venues near you' : 'Nearby venues'}</h2>
        </div>

        {status === 'denied' && (
          <div className="info-box">
            <MapPin size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
            Location access was declined — enable it in your browser to see venues sorted by distance.
          </div>
        )}

        <div className="filter-bar" style={{ marginBottom: 18 }}>
          <div className="filter-field" style={{ flex: 1, minWidth: 220 }}>
            <label>Search</label>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--muted-soft)' }} />
              <input style={{ paddingLeft: 30 }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search venues or categories…" />
            </div>
          </div>
        </div>

        <div className="chip-row">
          {categories.map((c) => (
            <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
              {c === 'all' ? 'All categories' : c}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="card-grid"><CardSkeleton count={4} /></div>
        ) : filtered.length === 0 ? (
          <div className="card">
            <div className="center-note">
              <Coffee size={30} />
              <p>No venues match your search yet.</p>
            </div>
          </div>
        ) : (
          <div className="card-grid">
            {filtered.map((v) => (
              <div className="card interactive" key={v._id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/venues/${v._id}`)}>
                <div className="card-row">
                  <div>
                    <p className="card-title">{v.name}</p>
                    <p className="card-sub"><MapPin size={12} style={{ verticalAlign: -1, marginRight: 3 }} />{v.address}</p>
                  </div>
                  <span className="badge neutral">{v.category}</span>
                </div>

                <div className="btn-row" style={{ marginTop: 4, flexWrap: 'wrap' }}>
                  {v.pausedToday ? (
                    <span className="badge paused">{v.pauseLabel || 'On a break'}</span>
                  ) : v.scheduledBreak ? (
                    <span className="badge pending">
                      {v.scheduledBreak.label} — back {new Date(v.scheduledBreak.returnEstimate).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                    </span>
                  ) : (
                    <span className="badge">Open now</span>
                  )}
                  {v.km != null && (
                    <span className="loc-badge"><Navigation size={11} />{v.km < 1 ? `${Math.round(v.km * 1000)} m` : `${v.km.toFixed(1)} km`}</span>
                  )}
                  {v.travelMin != null && (
                    <span className="loc-badge"><Clock3 size={11} />~{v.travelMin} min away</span>
                  )}
                </div>

                <div className="btn-row" style={{ marginTop: 14 }}>
                  <span className="btn subtle sm" style={{ marginLeft: 'auto' }}>
                    View queues <ArrowRight size={13} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}
