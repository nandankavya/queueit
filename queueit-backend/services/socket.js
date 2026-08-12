const { Server } = require('socket.io');

let io = null;

// Rooms used throughout the app:
//   token:<tokenId>   — one customer's live tracking page
//   queue:<queueId>   — a single queue panel on the vendor dashboard
//   venue:<venueId>   — the vendor dashboard as a whole (pending actions, records)
//   admin             — the admin dashboard (pending approvals, live oversight)
const init = (httpServer) => {
  const allowedOrigins = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(',').map((o) => o.trim())
    : '*';

  io = new Server(httpServer, {
    cors: { origin: allowedOrigins }
  });

  io.on('connection', (socket) => {
    socket.on('join', (room) => {
      if (typeof room === 'string' && room.length < 100) socket.join(room);
    });
    socket.on('leave', (room) => {
      if (typeof room === 'string') socket.leave(room);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) {
    // Never crash a request over a missing socket server — real-time push is an
    // enhancement, polling fallbacks on the frontend still work without it.
    return { to: () => ({ emit: () => {} }), emit: () => {} };
  }
  return io;
};

module.exports = { init, getIO };
