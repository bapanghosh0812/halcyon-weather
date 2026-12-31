/*
 * Runs before the app, in the plainest JavaScript there is. When a main file
 * cannot be downloaded, or the browser is too old to read it, nothing else is
 * left to say so: this turns the endless splash into a message with a way on.
 * The app replaces everything here as soon as it starts.
 */
(function () {
  var FAILED = 'Halcyon could not start. Check your connection, or update your browser.';
  var SLOW = 'This is taking longer than usual. Check your connection, or update your browser.';

  function help(message) {
    var boot = document.querySelector('.boot');
    if (!boot) return;
    var text = document.getElementById('boot-help');
    if (text) {
      text.textContent = message;
      return;
    }

    text = document.createElement('p');
    text.id = 'boot-help';
    text.textContent = message;
    text.style.cssText = 'max-width:19rem;margin:0;padding:0 24px;line-height:1.5;text-align:center';

    var again = document.createElement('button');
    again.type = 'button';
    again.textContent = 'Try again';
    again.style.cssText = 'min-height:48px;padding:0 28px;border:0;border-radius:999px;background:#f2c98b;color:#1b1406;font:inherit;font-weight:600;cursor:pointer';
    again.onclick = function () {
      location.reload();
    };

    var cities = document.createElement('a');
    cities.href = '/weather';
    cities.textContent = 'Weather by city';
    cities.style.cssText = 'padding:12px;color:inherit';

    boot.style.alignContent = 'center';
    boot.style.gridGap = '20px';
    boot.appendChild(text);
    boot.appendChild(again);
    boot.appendChild(cities);
  }

  /* Only the app's own files count: a blocked visitor counter must not raise the alarm. */
  window.addEventListener(
    'error',
    function (event) {
      var target = event.target;
      var file = target && target.tagName === 'SCRIPT' ? target.src : event.filename;
      if (file && /\/assets\/[^?]*\.js/.test(file)) help(FAILED);
    },
    true
  );

  /* Browsers from before 2018 skip the app's script without an error. */
  if (!('noModule' in document.createElement('script'))) {
    document.addEventListener('DOMContentLoaded', function () {
      help(FAILED);
    });
  }

  setTimeout(function () {
    if (!document.getElementById('boot-help')) help(SLOW);
  }, 15000);
})();
