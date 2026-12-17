const nodemailer = require('nodemailer');
const recent = [];
const { RESEND_API_KEY, EMAIL_FROM, SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
const port = Number(process.env.SMTP_PORT) || 587;
const httpsMail = Boolean(RESEND_API_KEY && EMAIL_FROM);
const smtp = !httpsMail && SMTP_HOST && SMTP_USER && SMTP_PASS && nodemailer.createTransport({
  host: SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
  auth: { user: SMTP_USER, pass: SMTP_PASS }, connectionTimeout: 10000, socketTimeout: 15000
});
const provider = httpsMail ? 'Resend' : smtp ? 'SMTP' : 'Disabled';

async function send(to, subject, message, meta = {}) {
  const entry = { to: to || 'Missing address', subject, message, meta, at: new Date(),
    status: 'Sending', delivered: false, id: require('crypto').randomUUID() };
  recent.unshift(entry);
  if (recent.length > 200) recent.pop();
  if (!to || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) {
    entry.status = 'Invalid recipient';
    return entry;
  }
  const mail = { from: EMAIL_FROM || SMTP_USER, to, subject, text: message };
  try {
    if (httpsMail) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(mail), signal: AbortSignal.timeout(12000)
      });
      if (!res.ok || !(await res.json()).id) throw new Error('Provider rejected request');
    } else if (smtp) {
      const result = await smtp.sendMail(mail);
      if (!result.accepted?.length) throw new Error('Recipient rejected');
    } else {
      entry.status = 'Disabled';
      return entry;
    }
    entry.status = 'Accepted';
    entry.delivered = true; // compatibility with earlier clients, provider acceptance only
  } catch (err) {
    entry.status = 'Failed';
    console.error('Mail submission failed', provider, err.code || err.name);
  }
  return entry;
}

module.exports = {
  provider,
  testMode: httpsMail && /onboarding@resend\.dev/i.test(EMAIL_FROM),
  testEmail: to => send(to, 'QueueIt · Email delivery test',
    'Your QueueIt backend sent this test through ' + provider + '. No booking was created. No action is needed.'),

  booking: (user, queue, token) => send(user.email, 'Booking confirmed — ' + queue.name,
    'Token #' + token.tokenNumber + ' for ' + queue.name + ' is booked for ' +
    token.scheduledFor.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST. Track your visit at ' +
    (process.env.FRONTEND_URL || 'https://queueit-kv1.vercel.app').split(',')[0] + '/track/' + token._id),
  vendorApproved: (venue, ownerEmail) =>
    send(ownerEmail || venue.email, 'Your venue is approved!', `Your venue "${venue.name}" has been approved — you're live on QueueIt.`, { venueId: venue._id }),

  vendorRejected: (venue, reason, ownerEmail) =>
    send(ownerEmail || venue.email, 'Your venue application was rejected', `Your venue "${venue.name}" application was rejected: ${reason}`, { venueId: venue._id }),

  headsUp: (user, queueName, minutesAway) =>
    send(user?.email, `Almost your turn — ${queueName}`, `Heads up — you're about ${minutesAway} min away in the ${queueName} queue. Head over soon!`, { userId: user?._id }),

  yourTurn: (user, queueName, tokenNumber) =>
    send(user?.email, `You're up! — ${queueName}`, `You're up! Token #${tokenNumber} — please check in for ${queueName} now.`, { userId: user?._id }),

  slotShifted: (user, queueName, newTime) =>
    send(user?.email, `Your slot time changed — ${queueName}`, `Your slot for ${queueName} moved to ${new Date(newTime).toLocaleTimeString([], { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })}.`, { userId: user?._id }),

  staffAdded: (user, venueName) =>
    send(user?.email, `You've been added to ${venueName} on QueueIt`, `You've been added as staff for ${venueName}. Log in with your email to see your assigned queues.`, { userId: user?._id }),

  getRecent: (limit = 50) => recent.slice(0, limit),
  isLiveSendingEnabled: () => provider !== 'Disabled'
};
