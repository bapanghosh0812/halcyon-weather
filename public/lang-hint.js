// Halcyon weather pages: offers this page in the visitor's own language when it
// exists, going by the languages their browser asks for. Never redirects, sets no
// cookies and sends nothing anywhere; dismissing it is remembered in this browser only.
(function () {
  'use strict';
  var KEY = 'halcyon-lang-hint-dismissed';
  try {
    if (localStorage.getItem(KEY) === '1') return;
  } catch (e) {
    /* storage blocked: offer anyway */
  }
  var page = (document.documentElement.lang || '').toLowerCase();
  var links = document.querySelectorAll('nav.langs a[hreflang][data-hint]');
  if (!links.length) return;
  var byTag = {};
  for (var i = 0; i < links.length; i++) byTag[links[i].getAttribute('hreflang').toLowerCase()] = links[i];

  var wanted = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
  var pick = null;
  for (var j = 0; j < wanted.length && !pick; j++) {
    var tag = String(wanted[j] || '').toLowerCase();
    var base = tag.split('-')[0];
    // Already reading a language the visitor prefers at least as much: nothing to offer.
    if (tag === page || base === page.split('-')[0]) return;
    if (base === 'zh') {
      // The Chinese pages are in Simplified characters.
      if (/hant|tw|hk|mo/.test(tag)) continue;
      pick = byTag['zh-hans'] || null;
    } else {
      pick = byTag[tag] || byTag[base] || null;
    }
  }
  if (!pick) return;

  var bar = document.createElement('p');
  bar.className = 'hint';
  bar.lang = pick.getAttribute('lang') || '';
  bar.dir = 'auto';
  var link = document.createElement('a');
  link.href = pick.getAttribute('href');
  link.textContent = pick.getAttribute('data-hint');
  var close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', pick.getAttribute('data-close') || 'Close');
  close.addEventListener('click', function () {
    bar.remove();
    try {
      localStorage.setItem(KEY, '1');
    } catch (e) {
      /* nothing to remember it in */
    }
  });
  bar.appendChild(link);
  bar.appendChild(close);
  var main = document.querySelector('main');
  if (main) main.insertBefore(bar, main.firstChild);
})();
