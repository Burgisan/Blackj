'use strict';
// Fill in every [BRACKET] before going live.
const OWNER = { name: '[FULL NAME]', street: '[STREET AND NUMBER]', city: '[POSTCODE AND CITY]', email: '[EMAIL]', phone: '[PHONE]', vat: '',
  database: '[DATABASE PROVIDER AND COUNTRY]', authority: 'Bayerisches Landesamt für Datenschutzaufsicht (BayLDA), Ansbach' };
const o = OWNER;
const who = `<p>${o.name}<br>${o.street}<br>${o.city}<br>Germany</p><p>Email: ${o.email}<br>Phone: ${o.phone}${o.vat ? '<br>VAT ID: ' + o.vat : ''}</p>`;
const pages = {
  impressum: ['Impressum', `<p>Information according to § 5 DDG</p>${who}`],
  datenschutz: ['Privacy policy (Datenschutzerklärung)', `<h2>Controller</h2>${who}
<h2>What we process and why</h2><ul>
<li>Account: username, password hash, chips, game statistics, creation date. Needed to provide the game (Art. 6(1)(b) GDPR). Kept until you delete your account. Your username, chips and results are visible to other players.</li>
<li>Login: a session token stored in your browser and, hashed, on our server for up to 30 days. It is strictly necessary (§ 25(2) no. 2 TDDDG).</li>
<li>Ad rewards: transaction ID and time, to credit chips and prevent abuse (Art. 6(1)(b) and (f) GDPR).</li>
<li>Server logs, including IP address, for security and operation (Art. 6(1)(f) GDPR).</li></ul>
<h2>Recipients</h2><p>Hosting: Render Services, Inc., USA. Database: ${o.database}. These providers may process data outside the EU under the safeguards of Art. 44 ff. GDPR.</p>
<h2>Advertising</h2><p>Only if you agree, we load Google AdSense (Google Ireland Limited, Dublin) to show rewarded ads. Google receives your IP address and device data and may use cookies; data may be transferred to the USA (Art. 6(1)(a) GDPR, § 25(1) TDDDG). You can withdraw consent with “Withdraw ad consent” in the multiplayer lobby. More: <a href="https://policies.google.com/technologies/partner-sites">how Google uses data from partner sites</a>.</p>
<h2>Your rights</h2><p>You have the rights of access, rectification, erasure, restriction, data portability and objection (Art. 15–21 GDPR). You can delete your account in the lobby. You may complain to a supervisory authority, for example ${o.authority}.</p>`],
  terms: ['Terms of use', `<p>This is a free game for adults aged 18 or over.</p><p>Chips are virtual. They have no monetary value and cannot be bought, sold, transferred or paid out. There is nothing to win.</p><p>Watching an ad is voluntary. Cheating or automated use may lead to account deletion. The game may change or be unavailable at any time.</p><p>Provider: see the <a href="/impressum">Impressum</a>.</p>`]
};
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#14382d"/><path fill="#e9b949" d="M32 9C25 20 12 27 12 38a10 10 0 0 0 17 7c-1 5-3 8-6 10h18c-3-2-5-5-6-10a10 10 0 0 0 17-7C52 27 39 20 32 9z"/></svg>`;
module.exports = app => {
  app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').send(icon));
  for (const [path, [title, body]] of Object.entries(pages)) app.get('/' + path, (_req, res) => res.send(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" href="/favicon.svg"><body style="font:16px/1.5 system-ui,sans-serif;max-width:40em;margin:auto;padding:20px"><p><a href="/">← Game</a></p><h1>${title}</h1>${body}`));
};
