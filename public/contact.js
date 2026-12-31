// Sends the contact form to Halcyon's report service (the same one the app's Report screen uses).
(function () {
  'use strict';
  var form = document.getElementById('contact');
  var status = document.getElementById('status');
  if (!form || !status || !window.fetch) return;
  var opened = Date.now();
  var EMAIL = /^[^\s@<>()[\]\,;:"]+@[^\s@<>()[\]\,;:"]+\.[^\s@<>()[\]\,;:"]{2,}$/;
  var sending = false;

  function say(text, ok) {
    status.textContent = text;
    status.className = 'status' + (ok ? ' ok' : ' bad');
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (sending) return;
    var message = form.message.value.trim();
    var email = form.email.value.trim();
    if (message.length < 10) return say('Please write at least 10 characters.', false), form.message.focus();
    if (!EMAIL.test(email)) return say('Please enter a valid email address so we can reply.', false), form.email.focus();
    sending = true;
    var button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    say('Sending…', true);
    var body = {
      topic: form.topic.value,
      message: message,
      email: email,
      elapsedMs: Math.min(Date.now() - opened, 86400000),
      context: { version: 'web', screen: 'contact', language: (navigator.language || '').slice(0, 20) },
    };
    if (form.name.value.trim()) body.name = form.name.value.trim().slice(0, 80);
    if (form.website.value) body.website = form.website.value.slice(0, 200);
    fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) { return { ok: response.ok, status: response.status, data: data }; });
      })
      .then(function (result) {
        if (result.ok && result.data && result.data.ok) {
          form.reset();
          say('Thank you, your message reached us' + (result.data.ticket ? ' (reference ' + result.data.ticket + ')' : '') + '. We will reply by email.', true);
        } else if (result.status === 429 && result.data && result.data.error && result.data.error.message) {
          // A daily limit: trying again in a minute would not help, so the server's own reason is shown.
          say(result.data.error.message + ' You can also write to support@halcyonweather.com.', false);
        } else {
          say('Your message could not be sent just now. Please try again in a minute, or write to support@halcyonweather.com.', false);
        }
      })
      .catch(function () {
        say('You seem to be offline. Please try again, or write to support@halcyonweather.com.', false);
      })
      .then(function () {
        sending = false;
        button.disabled = false;
      });
  });
})();
