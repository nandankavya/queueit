require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const connectDB = require('./config/db');
const socket = require('./services/socket');

const authRoutes = require('./routes/authRoutes');
const vendorRoutes = require('./routes/vendorRoutes');
const queueRoutes = require('./routes/queueRoutes');
const adminRoutes = require('./routes/adminRoutes');
const publicRoutes = require('./routes/publicRoutes');

const app = express();

connectDB();

// FRONTEND_URL can be a single origin or a comma-separated list (useful when you
// have both a production Vercel domain and preview deployment URLs). Left unset,
// this defaults to allowing any origin — fine for local development, but set it
// once you have a real deployed frontend URL.
const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((o) => o.trim())
  : true;

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

app.get('/', (req, res) => res.send('QueueIt API is running'));

app.use('/api/auth', authRoutes);
app.use('/api/vendor', vendorRoutes);
app.use('/api', queueRoutes); // /api/queues/:id/join, /api/slots/:slotId/book, /api/tokens/:tokenId/...
app.use('/api', publicRoutes); // /api/venues, /api/venues/:id
app.use('/api/admin', adminRoutes);

// 404 fallback for unmatched routes
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Basic error handler (catches anything thrown outside try/catch in controllers)
app.use((err, req, res, next) => {
  console.error(err.stack);

  if (err.name === 'ValidationError') {
    const firstError = Object.values(err.errors)[0]?.message || 'Invalid input';
    return res.status(400).json({ message: firstError });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid ID format' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: 'That value is already in use' });
  }

  res.status(500).json({ message: 'Something went wrong', error: err.message });
});

const httpServer = http.createServer(app);
socket.init(httpServer);

const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => console.log(`QueueIt server running on port ${PORT} (HTTP + Socket.IO)`));
