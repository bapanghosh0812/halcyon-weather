// 404.html answers every address without a file, and some of those are small
// towns that page.js can show live. Until it has looked, the page shows a
// placeholder instead of "Page not found".
(function () {
  var root = document.documentElement;
  if (!/^\/([a-z]{2}\/)?(weather|aqi)\/[a-z0-9-]{1,80}\/?$/i.test(location.pathname)) return;
  root.setAttribute('data-lookup', '');
  setTimeout(function () {
    root.removeAttribute('data-lookup');
  }, 15000);
})();
