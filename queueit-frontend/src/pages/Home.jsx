import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Scissors, Stethoscope, Dumbbell, Store, Search, MapPin, Coffee, ArrowRight, Navigation, Clock3 } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import { CardSkeleton } from '../components/Skeleton.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useBrowserLocation, distanceKm, approxTravelMinutes } from '../geo.js';

function VenueIcon({category}) {
  const Icon = /salon|barber|spa/i.test(category) ? Scissors
    : /clinic|hospital|health/i.test(category) ? Stethoscope
    : /gym|fitness/i.test(category) ? Dumbbell
    : /cafe|food|restaurant/i.test(category) ? Coffee : Store;
  return <span className="venue-icon"><Icon size={23} /></span>;
}

export default function Home() {
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const { user } = useAuth();
  const [openOnly, setOpenOnly] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const { coords, status } = useBrowserLocation();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    api.listVenues()
      .then(res => active && setVenues(res.venues || []))
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [attempt]);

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
      const matchesSearch = [v.name, v.address, v.category].some(value =>
        value?.toLowerCase().includes(search.trim().toLowerCase()));
      if (openOnly && (v.pausedToday || v.scheduledBreak)) return false;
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
      <div className="page-wide directory">
        <section className="intro">
          <div>
            <h1>{user ? <>Welcome back,<br/><em>{user.name?.split(' ')[0]}</em></> : <>Skip the line.<br/><em>Keep your time.</em></>}</h1>
            <p>Join a queue from anywhere and follow your turn live.</p>
            <label className="finder"><Search size={21}/><input type="search" aria-label="Search venues, areas or categories" placeholder="Search by name or area" value={search} onChange={e=>setSearch(e.target.value)}/></label>
          </div>
          <div className="pass" aria-hidden="true">
            <header>QueueIt <small> SAMPLE TICKET </small></header>
            <strong>A–024</strong>
            <footer><span>Position<b>3rd</b></span><span>Est. wait<b>12 min</b></span></footer>
            <div/>
          </div>
        </section>
        <div className="discover">
          <h2>{status === 'granted' ? 'Venues near you' : 'Explore venues'} <small aria-live="polite">{!loading && !failed && filtered.length}</small></h2>
          <label><input type="checkbox" checked={openOnly} onChange={e=>setOpenOnly(e.target.checked)}/> Open now</label>
        </div>
        <div className="chip-row">
          {categories.map((c) => (
            <button key={c} aria-pressed={category === c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
              {c === 'all' ? 'All categories' : c}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="card-grid"><CardSkeleton count={4} /></div>
        ) : failed ? (
          <div className="card" role="alert">Couldn’t load venues. <button className="chip" onClick={()=>retry(n=>n+1)}>Try again</button></div>
        ) : filtered.length === 0 ? (
          <div className="card">
            <div className="center-note">
              <Coffee size={30} />
              {venues.length ? <><p>No venues match these filters.</p><button className="chip" onClick={()=>{setSearch('');setCategory('all');setOpenOnly(false)}}>Clear filters</button></> : <p>No venues are listed yet.</p>}
            </div>
          </div>
        ) : (
          <div className="card-grid">
            {filtered.map((v) => (
              <Link className="card interactive" key={v._id} to={`/venues/${v._id}`}>
                <div className="card-row">
                  <VenueIcon category={v.category}/>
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
              </Link>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}