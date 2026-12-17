import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Ticket, Users, XCircle } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import QueueVisualizer from '../components/QueueVisualizer.jsx';
import { SuccessCheckIllustration, EmptyQueueIllustration } from '../components/Illustrations.jsx';
import { api } from '../api.js';
import { useToast } from '../ToastContext.jsx';
import { useSocketRoom } from '../socket.js';

export default function LiveTracking() {
  const { tokenId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [checking, setChecking] = useState(false);
  const [offline, setOffline] = useState(false);
  const [live, setLive] = useState(false);
  const { showToast } = useToast();
  const navigate = useNavigate();

  const load = useCallback(() => {
    api.getTokenStatus(tokenId).then(result => { setData(result); setOffline(false); }).catch(() => { setOffline(true); setLive(false); }).finally(() => setLoading(false));
  }, [tokenId]);

  useEffect(() => { load(); }, [load]);

  useSocketRoom(`token:${tokenId}`, 'status-update', useCallback((payload) => {
    setLive(true);
    if (payload.status) {
      setData(prev => prev && ({ ...prev, token: { ...prev.token, status: payload.status } }));
      return;
    }
    setData((prev) => prev ? {
      ...prev,
      position: payload.position,
      estimatedMinutesRemaining: payload.estimatedMinutesRemaining,
      nowServing: payload.nowServing
    } : prev);
  }, []));

  useEffect(() => {
    const interval = setInterval(load, 8000);
    return () => clearInterval(interval);
  }, [load]);

  const isBooked = Boolean(data?.token?.scheduledFor);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await api.cancelToken(tokenId);
      showToast(isBooked ? 'Booking cancelled' : 'You left the queue', 'info');
      navigate('/');
    } catch (err) {
      showToast(err.message || 'Could not cancel', 'error');
    } finally {
      setCancelling(false);
      setConfirmOpen(false);
    }
  };

  if (loading) {
    return <Shell><div className="page"><div className="center-note">Loading your status…</div></div></Shell>;
  }
  if (!data) {
    return <Shell><div className="page"><div className="center-note">Unable to load this ticket. <button className="chip" onClick={load}>Retry</button></div></div></Shell>;
  }

  const status = data.token.status;
  const isYourTurn = status === 'waiting' && data.position === 0 &&
    (!isBooked || data.token.checkedIn || Date.parse(data.token.scheduledFor) <= Date.now());

  return (
    <Shell>
      <div className="page tracking">
        <div className="page-header">
          <p className="eyebrow">
            {offline ? 'Reconnecting · showing last update' : live ? <><span className="live-pulse-dot" /> Live</> : 'Live tracking'}
          </p>
          <h1 style={{ fontSize: 24 }}>{data.queueName}</h1>
          <p className="muted"><Ticket size={13} style={{ verticalAlign: -2, marginRight: 4 }} />Token <span className="token-badge">#{data.token.tokenNumber}</span></p>
        </div>

        {status === 'served' && (
          <div className="card" style={{ textAlign: 'center', padding: '30px 20px' }}>
            <div className="illustration-wrap"><SuccessCheckIllustration size={90} /></div>
            <p className="card-title" style={{ marginTop: 10 }}>You've been served!</p>
            <p className="muted">Thanks for using QueueIt.</p>
          </div>
        )}
        {status === 'skipped' && (
          <div className="card" style={{ textAlign: 'center', padding: '30px 20px' }}>
            <XCircle size={36} color="var(--danger)" />
            <p className="card-title" style={{ marginTop: 10 }}>You were marked as a no-show</p>
            <p className="muted">You can rejoin the queue if you're still around.</p>
          </div>
        )}
        {status === 'cancelled' && (
          <div className="card" style={{ textAlign: 'center', padding: '30px 20px' }}>
            <div className="illustration-wrap"><EmptyQueueIllustration size={100} /></div>
            <p className="card-title" style={{ marginTop: 10 }}>This token was cancelled</p>
          </div>
        )}

        {status === 'waiting' && (
          <>
            <div className="card progress-ticket" aria-live="polite">
              {isYourTurn ? (
                <div className="eta-board" style={{ background: 'var(--teal)' }}>
                  <p className="eta-label" style={{ color: 'rgba(255,255,255,0.75)' }}>It's your turn</p>
                  <p className="eta-number" style={{ color: '#fff' }}>NOW</p>
                  <p className="eta-unit">Please head over</p>
                </div>
              ) : (
                <div className="eta-board">
                  <p className="eta-label">Estimated wait</p>
                  <p className="eta-number">{data.estimatedMinutesRemaining}</p>
                  <p className="eta-unit">minutes</p>
                </div>
              )}

              <div className="btn-row" style={{ marginTop: 16, marginBottom: 10 }}>
                <span className="badge neutral"><Users size={12} /> {data.position} ahead of you</span>
                {data.nowServing != null && <span className="badge">Now serving #{data.nowServing}</span>}
                {isBooked && <span className="badge pending">Booked · {new Date(data.token.scheduledFor).toLocaleString([], {day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</span>}
              </div>

              <QueueVisualizer count={data.position + 1} yourPosition={data.position} />
            </div>

            {isBooked && (data.token.checkedIn ? <p className="info-box">Checked in</p> :
              <button className="btn primary block" disabled={checking} onClick={async () => {
                setChecking(true);
                try { await api.checkIn(tokenId); load(); }
                catch (err) { showToast(err.message, 'error'); }
                finally { setChecking(false); }
              }}>{checking ? 'Checking in…' : 'I’ve arrived · Check in'}</button>)}
            <button className="btn ghost block"  onClick={() => setConfirmOpen(true)} style={{ marginTop: 6 }}>
              {isBooked ? 'Cancel booking' : 'Leave queue'}
            </button>
          </>
        )}
        {status !== 'waiting' && <button className="btn primary block" onClick={()=>navigate('/')}>Explore venues</button>}
      </div>

      <ConfirmModal
        open={confirmOpen}
        title={isBooked ? 'Cancel this booking?' : 'Leave the queue?'}
        message={isBooked
          ? "The merchant will be notified and can reassign your slot to someone else."
          : "You'll lose your place in line. You can always rejoin later."}
        confirmLabel={cancelling ? 'Cancelling…' : (isBooked ? 'Cancel booking' : 'Leave queue')}
        onConfirm={handleCancel}
        onCancel={() => setConfirmOpen(false)}
      />
    </Shell>
  );
}
