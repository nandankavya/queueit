// Every notification in QueueIt is now email (moved off the earlier SMS mock —
// email is what registration actually requires, so it's the one channel every
// user is guaranteed to have). If SMTP_HOST/SMTP_USER/SMTP_PASS are set in .env,
// this sends real mail via Nodemailer. If not, it falls back to logging the
// email to the console + an in-memory feed (GET /api/admin/notifications) so the
// whole app still works end-to-end with zero setup.

const nodemailer = require('nodemailer');

const recent = [];
const MAX_LOG = 200;

let transporter = null;
const smtpConfigured = process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS;

if (smtpConfigured) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}

const send = async (to, subject, message, meta = {}) => {
  const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, to: to || 'unknown', subject, message, meta, at: new Date(), delivered: false };

  if (transporter && to) {
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"QueueIt" <${process.env.SMTP_USER}>`,
        to,
        subject,
        text: message
      });
      entry.delivered = true;
    } catch (err) {
      console.error(`[EMAIL FAILED] to ${to}:`, err.message);
    }
  } else {
    console.log(`[MOCK EMAIL] -> ${entry.to} | ${subject} | ${message}`);
  }

  recent.unshift(entry);
  if (recent.length > MAX_LOG) recent.length = MAX_LOG;
  return entry;
};

module.exports = {
  vendorApproved: (venue, ownerEmail) =>
    send(ownerEmail || venue.email, 'Your venue is approved!', `Your venue "${venue.name}" has been approved — you're live on QueueIt.`, { venueId: venue._id }),

  vendorRejected: (venue, reason, ownerEmail) =>
    send(ownerEmail || venue.email, 'Your venue application was rejected', `Your venue "${venue.name}" application was rejected: ${reason}`, { venueId: venue._id }),

  headsUp: (user, queueName, minutesAway) =>
    send(user?.email, `Almost your turn — ${queueName}`, `Heads up — you're about ${minutesAway} min away in the ${queueName} queue. Head over soon!`, { userId: user?._id }),

  yourTurn: (user, queueName, tokenNumber) =>
    send(user?.email, `You're up! — ${queueName}`, `You're up! Token #${tokenNumber} — please check in for ${queueName} now.`, { userId: user?._id }),

  slotShifted: (user, queueName, newTime) =>
    send(user?.email, `Your slot time changed — ${queueName}`, `Your slot for ${queueName} moved to ${new Date(newTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`, { userId: user?._id }),

  staffAdded: (user, venueName) =>
    send(user?.email, `You've been added to ${venueName} on QueueIt`, `You've been added as staff for ${venueName}. Log in with your email to see your assigned queues.`, { userId: user?._id }),

  getRecent: (limit = 50) => recent.slice(0, limit),
  isLiveSendingEnabled: () => Boolean(smtpConfigured)
};
