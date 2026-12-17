import { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck, ListChecks, BarChart3, Radio, Check, X, Ban, Play,
  Download, Store, Mail
} from 'lucide-react';
import Shell from '../components/Shell.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import { FilterBar, SearchField, DataTable, StatusBadge } from '../components/DataTable.jsx';
import { CardSkeleton } from '../components/Skeleton.jsx';
import { api } from '../api.js';
import { useToast } from '../ToastContext.jsx';
import { useCountUp } from '../useCountUp.js';

// ---------- Pending approvals ----------

function ApprovalsTab({ onChanged }) {
  const { showToast } = useToast();
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    api.getPendingVendors().then((res) => setVenues(res.venues || [])).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const approve = async (id) => {
    try {
      await api.approveVendor(id);
      showToast('Vendor approved — notification sent', 'success');
      load(); onChanged();
    } catch (err) { showToast(err.message, 'error'); }
  };

  const reject = async () => {
    try {
      await api.rejectVendor(rejecting, reason);
      showToast('Vendor rejected — notification sent', 'info');
      setRejecting(null); setReason('');
      load(); onChanged();
    } catch (err) { showToast(err.message, 'error'); }
  };

  if (loading) return <CardSkeleton count={2} />;

  return (
    <div>
      <p className="section-title"><ShieldCheck size={16} /> Pending vendor approvals</p>
      {venues.length === 0 ? (
        <div className="card"><div className="center-note">No pending applications.</div></div>
      ) : (
        venues.map((v) => (
          <div className="card" key={v._id} style={{ paddingLeft: 20 }}>
            <div className="card-row">
              <div>
                <p className="card-title">{v.name}</p>
                <p className="card-sub">{v.category} — {v.address}</p>
                <p className="subtle">Owner: {v.ownerId?.name} · {v.ownerId?.phone}</p>
              </div>
              <span className="badge pending">Pending</span>
            </div>
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button className="btn teal sm" onClick={() => approve(v._id)}><Check size={13} /> Approve</button>
              <button className="btn danger sm" onClick={() => setRejecting(v._id)}><X size={13} /> Reject</button>
            </div>
          </div>
        ))
      )}

      {rejecting && (
        <div className="modal-overlay" onClick={() => setRejecting(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <p className="modal-title">Reason for rejection</p>
            <p className="modal-message" style={{ marginBottom: 12 }}>This is required and will be sent to the vendor.</p>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: '100%', padding: 10, border: '1.5px solid var(--line)', borderRadius: 9 }} />
            <div className="btn-row" style={{ marginTop: 14 }}>
              <button className="btn ghost block" onClick={() => setRejecting(null)}>Cancel</button>
              <button className="btn danger block" disabled={!reason.trim()} onClick={reject}>Reject vendor</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Live oversight ----------

function LiveOversightTab({ onSelectVenue }) {
  const { showToast } = useToast();
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmTarget, setConfirmTarget] = useState(null);

  const load = useCallback(() => {
    api.getAllVenues().then((res) => setVenues(res.venues || [])).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const suspend = async () => {
    try {
      await api.toggleSuspendVenue(confirmTarget._id, 'Suspended by admin');
      showToast(confirmTarget.suspended ? 'Venue reactivated' : 'Venue suspended', 'info');
      setConfirmTarget(null);
      load();
    } catch (err) { showToast(err.message, 'error'); }
  };

  if (loading) return <CardSkeleton count={3} />;

  return (
    <div>
      <p className="section-title"><Radio size={16} /> Platform-wide live oversight</p>
      <DataTable
        columns={[
          { key: 'name', label: 'Venue', render: (v) => <a onClick={() => onSelectVenue(v)} style={{ fontWeight: 700, cursor: 'pointer' }}>{v.name}</a> },
          { key: 'category', label: 'Category' },
          { key: 'status', label: 'Approval', render: (v) => <StatusBadge status={v.approvalStatus} /> },
          { key: 'waiting', label: 'Waiting now', mono: true, render: (v) => v.waitingCount },
          { key: 'suspended', label: 'State', render: (v) => v.suspended ? <span className="badge paused">Suspended</span> : <span className="badge">Active</span> },
          { key: 'actions', label: '', render: (v) => (
            <button className={`btn sm ${v.suspended ? 'teal' : 'danger'}`} onClick={() => setConfirmTarget(v)}>
              {v.suspended ? <><Play size={12} /> Reactivate</> : <><Ban size={12} /> Suspend</>}
            </button>
          ) }
        ]}
        rows={venues}
      />

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title={confirmTarget?.suspended ? 'Reactivate this venue?' : 'Suspend this venue?'}
        message={confirmTarget?.suspended ? 'Customers will be able to join and book again.' : "This is an emergency off-switch — customers won't be able to join or book until reactivated."}
        confirmLabel={confirmTarget?.suspended ? 'Reactivate' : 'Suspend'}
        danger={!confirmTarget?.suspended}
        onConfirm={suspend}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}

// ---------- Records: two sub-sections ----------

function ApprovalHistorySection() {
  const [applications, setApplications] = useState([]);
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api.getApprovalHistory(filters).then((res) => setApplications(res.applications || [])).finally(() => setLoading(false));
  }, [filters]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const filterDefs = [
    { key: 'status', label: 'Status', type: 'select', options: ['pending', 'approved', 'rejected'].map((s) => ({ value: s, label: s })) },
    { key: 'businessName', label: 'Business name', placeholder: 'Search…' },
    { key: 'dateFrom', label: 'From', type: 'date' },
    { key: 'dateTo', label: 'To', type: 'date' }
  ];

  return (
    <div>
      <FilterBar filters={filterDefs} values={filters} onChange={(k, v) => setFilters((f) => ({ ...f, [k]: v }))} />
      {loading ? <CardSkeleton count={2} /> : (
        <DataTable
          columns={[
            { key: 'business', label: 'Business', render: (a) => a.venueId?.name },
            { key: 'category', label: 'Category', render: (a) => a.venueId?.category },
            { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
            { key: 'reviewedBy', label: 'Reviewed by', render: (a) => a.reviewedBy?.name || '—' },
            { key: 'reason', label: 'Reason', render: (a) => a.rejectionReason || '—' },
            { key: 'submittedAt', label: 'Submitted', render: (a) => new Date(a.submittedAt).toLocaleString() }
          ]}
          rows={applications}
          emptyLabel="No approval history yet"
        />
      )}
    </div>
  );
}

function VendorActivitySection({ venues }) {
  const [venueId, setVenueId] = useState('');
  const [records, setRecords] = useState([]);
  const [filters, setFilters] = useState({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    if (!venueId) return;
    setLoading(true);
    api.getVenueActivityRecords(venueId, { ...filters, search }).then((res) => setRecords(res.records || [])).finally(() => setLoading(false));
  }, [venueId, filters, search]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <div>
      <div className="filter-bar">
        <div className="filter-field" style={{ minWidth: 220 }}>
          <label>Venue</label>
          <select value={venueId} onChange={(e) => setVenueId(e.target.value)}>
            <option value="">Choose a venue…</option>
            {venues.map((v) => <option key={v._id} value={v._id}>{v.name}</option>)}
          </select>
        </div>
        <div className="filter-field">
          <label>Status</label>
          <select value={filters.status || ''} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
            <option value="">All</option>
            {['waiting', 'served', 'skipped', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <SearchField value={search} onChange={setSearch} />
      </div>

      {!venueId ? (
        <div className="card"><div className="center-note"><Store size={26} /><p>Pick a venue above to inspect its activity.</p></div></div>
      ) : loading ? <CardSkeleton count={2} /> : (
        <DataTable
          columns={[
            { key: 'tokenNumber', label: 'Token', mono: true, render: (r) => `#${r.tokenNumber}` },
            { key: 'queue', label: 'Queue', render: (r) => r.queueId?.name },
            { key: 'customer', label: 'Customer', render: (r) => r.userId?.name },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'type', label: 'Type', render: (r) => (r.scheduledFor ? 'Booked' : 'Walk-in') },
            { key: 'joinedAt', label: 'Joined', render: (r) => new Date(r.joinedAt).toLocaleString() }
          ]}
          rows={records}
        />
      )}
    </div>
  );
}

function RecordsTab({ venues }) {
  const [sub, setSub] = useState('approvals');
  return (
    <div>
      <p className="section-title"><ListChecks size={16} /> Records</p>
      <div className="chip-row">
        <button className={`chip ${sub === 'approvals' ? 'active' : ''}`} onClick={() => setSub('approvals')}>Approval history</button>
        <button className={`chip ${sub === 'activity' ? 'active' : ''}`} onClick={() => setSub('activity')}>Vendor activity records</button>
      </div>
      {sub === 'approvals' ? <ApprovalHistorySection /> : <VendorActivitySection venues={venues} />}
    </div>
  );
}

// ---------- Analytics ----------

function StatTile({ value, label, tone = '' }) {
  const animated = useCountUp(typeof value === 'number' ? value : 0);
  return (
    <div className={`stat-tile ${tone}`}>
      <div className="stat-num count-up">{typeof value === 'number' ? animated : value}</div>
      <div className="stat-lbl">{label}</div>
    </div>
  );
}

function AnalyticsTab({ venues }) {
  const [venueId, setVenueId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api.getAnalytics({ venueId }).then(setData).finally(() => setLoading(false));
  }, [venueId]);
  useEffect(() => { load(); }, [load]);

  const downloadCsv = async () => {
    const blob = await api.getAnalyticsCsvBlob({ venueId });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'queueit-records.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <p className="section-title"><BarChart3 size={16} /> Analytics</p>
      <div className="filter-bar">
        <div className="filter-field" style={{ minWidth: 220 }}>
          <label>Venue</label>
          <select value={venueId} onChange={(e) => setVenueId(e.target.value)}>
            <option value="">All venues</option>
            {venues.map((v) => <option key={v._id} value={v._id}>{v.name}</option>)}
          </select>
        </div>
        <button className="btn primary sm" style={{ marginLeft: 'auto' }} onClick={downloadCsv}><Download size={13} /> Export CSV</button>
      </div>

      {loading || !data ? <CardSkeleton count={1} /> : (
        <>
          <div className="stat-grid">
            <StatTile value={data.totalServed} label="Served" tone="accent" />
            <StatTile value={data.totalSkipped} label="Skipped / no-show" tone="danger" />
            <StatTile value={data.totalCancelled} label="Cancelled" tone="teal" />
            <StatTile value={data.peakHour != null ? `${data.peakHour}:00` : '—'} label="Peak hour" />
            <StatTile value={data.avgEstimatedMinutes ?? '—'} label="Avg estimated wait" />
            <StatTile value={data.avgActualMinutes ?? '—'} label="Avg actual wait" />
          </div>

          <p className="section-title" style={{ fontSize: 13 }}>Daily served / skipped</p>
          <DataTable
            columns={[
              { key: 'date', label: 'Date', mono: true },
              { key: 'served', label: 'Served', mono: true },
              { key: 'skipped', label: 'Skipped', mono: true }
            ]}
            rows={data.daily}
            emptyLabel="No activity in this range yet"
          />
        </>
      )}
    </div>
  );
}

// ---------- Notifications feed ----------

function NotificationsTab() {
  const [testMode, setTestMode] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [liveSendingEnabled, setLiveSendingEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    api.getNotificationFeed().then((res) => {
      setTestMode(Boolean(res.testMode));
      setNotifications(res.notifications || []);
      setLiveSendingEnabled(res.liveSendingEnabled);
    }).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, [load]);

  return (
    <div>
      <p className="section-title"><Mail size={16} /> Email notifications</p>
      <div className="info-box" style={!liveSendingEnabled ? { background: 'var(--line-soft)', color: 'var(--muted)', borderColor: 'var(--line)' } : {}}>
        {loading ? 'Checking email settings…' : liveSendingEnabled
          ? testMode ? 'Resend test mode. Only the Resend account email can receive messages. Verify a sending domain to reach customers.' : 'Sending enabled. Accepted means the provider accepted the message. Inbox delivery is unconfirmed.'
          : 'Automatic email is disabled. Configure RESEND_API_KEY and EMAIL_FROM or SMTP on the backend.'}
      </div>
      {liveSendingEnabled && <form className="filter-bar" onSubmit={async event => {
        event.preventDefault();
        setBusy(true);
        try { setResult((await api.testEmail(email.trim())).message); load(); }
        catch (err) { setResult(err.message); }
        finally { setBusy(false); }
      }}>
        {testMode && <label className="filter-field">Resend account email
          <input type="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>}
        <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : testMode ? 'Send test email' : 'Send test to my admin email'}</button>
        <span role="status">{result}</span>
      </form>}
      {loading ? <CardSkeleton count={2} /> : (
        <DataTable
          columns={[
            { key: 'to', label: 'To', mono: true },
            { key: 'subject', label: 'Subject' },
            { key: 'message', label: 'Message' },
            { key: 'delivered', label: 'Status', render: (n) => <span className={`badge ${n.delivered ? '' : 'neutral'}`}>{n.status || (n.delivered ? 'Accepted' : liveSendingEnabled ? 'Failed' : 'Disabled')}</span> },
            { key: 'at', label: 'Time', render: (n) => new Date(n.at).toLocaleString() }
          ]}
          rows={notifications}
          emptyLabel="No notifications sent yet"
        />
      )}
    </div>
  );
}

// ---------- Root ----------

export default function AdminDashboard() {
  const [tab, setTab] = useState('approvals');
  const [venues, setVenues] = useState([]);

  const loadVenues = useCallback(() => {
    api.getAllVenues().then((res) => setVenues(res.venues || []));
  }, []);
  useEffect(() => { loadVenues(); }, [loadVenues]);

  const TABS = [
    { key: 'approvals', label: 'Approvals', icon: ShieldCheck },
    { key: 'live', label: 'Live oversight', icon: Radio },
    { key: 'records', label: 'Records', icon: ListChecks },
    { key: 'analytics', label: 'Analytics', icon: BarChart3 },
    { key: 'notifications', label: 'Notifications', icon: Mail }
  ];

  return (
    <Shell>
      <div className="page-wide">
        <div className="page-header">
          <p className="eyebrow"><ShieldCheck size={13} /> Platform admin</p>
          <h1 style={{ fontSize: 26 }}>Platform overview</h1>
        </div>

        <div className="dash-shell">
          <div className="tab-rail">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button key={t.key} aria-pressed={tab === t.key} className={`tab-stub ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
                  <Icon size={15} /> {t.label}
                </button>
              );
            })}
          </div>

          <div className="workspace-panel admin-panel">
            <h2 className="area-title">{TABS.find(t => t.key === tab)?.label}</h2>
            {tab === 'approvals' && <ApprovalsTab onChanged={loadVenues} />}
            {tab === 'live' && <LiveOversightTab onSelectVenue={() => setTab('records')} />}
            {tab === 'records' && <RecordsTab venues={venues} />}
            {tab === 'analytics' && <AnalyticsTab venues={venues} />}
            {tab === 'notifications' && <NotificationsTab />}
          </div>
        </div>
      </div>
    </Shell>
  );
}
