// A front door for casual visitors, not real security: the site files stay public.
(function () {
  'use strict';
  var HASH = 'd4887302207605091f37d95157cad0b64fa1ff8f78492fb79cb7d1130848769a';
  var KEY = 'ambition2027.unlock';
  var gate = document.getElementById('gate');
  var msg = document.getElementById('gate-msg');

  function lock(on) {
    Array.prototype.forEach.call(document.body.children, function (n) {
      if (n !== gate && n.tagName !== 'SCRIPT') n.inert = on;
    });
  }
  function open() {
    lock(false);
    gate.remove();
  }
  try { if (window.localStorage.getItem(KEY) === HASH) { open(); return; } } catch (e) { /* storage blocked: ask each time */ }
  lock(true);

  function hash(text) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(text), 'PBKDF2', false, ['deriveBits']).then(function (key) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('markus-rides-gate'), iterations: 310000 }, key, 256);
    }).then(function (bits) {
      return Array.prototype.map.call(new Uint8Array(bits), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  document.getElementById('gate-form').addEventListener('submit', function (e) {
    e.preventDefault();
    msg.textContent = 'Checking...';
    hash(document.getElementById('gate-pw').value).then(function (h) {
      if (h !== HASH) { msg.textContent = 'Wrong password.'; return; }
      try { window.localStorage.setItem(KEY, HASH); } catch (err) { /* ask again next time */ }
      open();
    }).catch(function () { msg.textContent = 'Could not check the password. Open the https link.'; });
  });
})();
