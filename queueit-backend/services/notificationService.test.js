const test = require('node:test');
const assert = require('node:assert/strict');
test('booking confirmation accepts only a successful provider response', async t => {
  process.env.RESEND_API_KEY = 'test';
  process.env.EMAIL_FROM = 'sender@example.org';
  const mail = require('./notificationService');
  const user = { email: 'test@example.org' };
  const queue = { name: 'Example' };
  const ticket = { tokenNumber: 123, scheduledFor: new Date(), _id: 'example' };
  const request = t.mock.method(global, 'fetch', async () => ({ok:true,json:async()=>({id:'test'})}));
  assert.equal((await mail.booking(user,queue,ticket)).status,'Accepted');
  const body = JSON.parse(request.mock.calls[0].arguments[1].body);
  assert.equal(body.to,user.email);
  assert.match(body.text,/track\/example/);
  request.mock.mockImplementation(async()=>({ok:false}));
  assert.equal((await mail.booking(user,queue,ticket)).status,'Failed');
  assert.equal((await mail.headsUp({},queue.name,5)).status,'Invalid recipient');
  assert.equal(request.mock.callCount(),2);
});
