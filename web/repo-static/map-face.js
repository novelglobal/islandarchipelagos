/* WHICH WAY YOU FACE: a soft short fan on the blue dot that turns with the phone, on /pinetum and /farm. Shown only once the phone gives a heading, and only where the
   map says the dot is (at). start() belongs in the tap on Near me: an iPhone asks there, once; a no, or a phone with no compass, leaves the plain dot and says nothing.
   The maps stay north up. Listening stops while the page is hidden */
window.FACING = (function () {
  var D = document, DO = window.DeviceOrientationEvent, R = Math.PI / 180, on = 0, ask = 0, v = null, acc = 25, t = 0, el = null, pos = null, half = 0, cur = null, raf = 0;
  var DEC = 22; /* a compass points to magnetic north, here about 22 degrees east of the map's */
  var turn = function () { var o = screen.orientation && screen.orientation.angle; return o == null ? +window.orientation || 0 : o; };
  /* the way the top of the screen points over the ground, and the way the back of the phone looks: lying flat it is the first, held up the second, and between them they agree */
  function head(e) { if (e.webkitCompassHeading != null) { if (e.webkitCompassAccuracy != null && e.webkitCompassAccuracy < 0) return null; acc = e.webkitCompassAccuracy || 25; return e.webkitCompassHeading + turn(); }
    if (!e.absolute || e.alpha == null) return null; var a = e.alpha * R, b = (e.beta || 0) * R, c = (e.gamma || 0) * R, o = turn() * R, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), sc = Math.sin(c), cc = Math.cos(c);
    var ux = Math.cos(o) * -cb * sa + Math.sin(o) * (cc * ca - sc * sb * sa), uy = Math.cos(o) * cb * ca + Math.sin(o) * (cc * sa + sc * sb * ca), bx = -ca * sc - sa * sb * cc, by = -sa * sc + ca * sb * cc, x = ux + bx, y = uy + by; acc = 25; return Math.hypot(x, y) < 0.15 ? null : Math.atan2(x, y) / R; }
  function hear(e) { var h = head(e), n = Date.now(); if (h == null || h !== h) return; h = (h + DEC) * R; var k = !v || n - t > 1500 ? 1 : Math.min(0.5, (n - t) / 220); t = n; v = v || [0, 0]; v = [v[0] + (Math.sin(h) - v[0]) * k, v[1] + (Math.cos(h) - v[1]) * k]; if (!raf) raf = requestAnimationFrame(draw); }
  function draw() { raf = 0; var show = on && v && pos && Math.hypot(v[0], v[1]) > 0.2; if (!show) { if (el) el.style.display = 'none'; return; }
    if (!el || el.previousSibling !== pos[0]) { if (el) el.remove(); el = D.createElement('i'); el.className = 'face'; el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;will-change:transform'; pos[0].after(el); half = 0; }
    var w = acc > 45 ? 50 : acc > 25 ? 38 : 27, a = Math.atan2(v[0], v[1]) / R; if (w !== half) { half = w; var s = Math.sin(w * R), c = Math.cos(w * R), P = function (r, i) { return (i * r * s).toFixed(1) + ' ' + (-r * c).toFixed(1); };
      el.innerHTML = '<svg width="100" height="100" viewBox="-50 -50 100 100" style="position:absolute;left:-50px;top:-50px;display:block"><defs><radialGradient id="faceg" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="44"><stop offset=".2" stop-color="#1F6FEB" stop-opacity=".62"/><stop offset="1" stop-color="#1F6FEB" stop-opacity="0"/></radialGradient></defs><path fill="url(#faceg)" d="M' + P(9, -1) + 'L' + P(44, -1) + 'A44 44 0 0 1 ' + P(44, 1) + 'L' + P(9, 1) + 'A9 9 0 0 0 ' + P(9, -1) + 'Z"/></svg>'; }
    if (cur == null) cur = a; cur += ((a - cur) % 360 + 540) % 360 - 180; el.style.display = ''; el.style.transform = 'translate(' + pos[1] + 'px,' + pos[2] + 'px) rotate(' + cur.toFixed(1) + 'deg)'; }
  var evs = ['deviceorientation', 'deviceorientationabsolute'];
  function listen(y) { evs.forEach(function (n) { window[y ? 'addEventListener' : 'removeEventListener'](n, hear); }); if (!y) { v = null; cur = null; if (el) el.style.display = 'none'; } }
  D.addEventListener('visibilitychange', function () { if (on) listen(!D.hidden); });
  function go() { if (!on) { on = 1; listen(!D.hidden); } }
  return { start: function () { if (on || ask || !DO) return; try { if (typeof DO.requestPermission === 'function') { ask = 1; DO.requestPermission().then(function (r) { if (r === 'granted') go(); }, function () { ask = 0; /* asked with no tap: the next one asks */ }); } else go(); } catch (e) { ask = 0; } },
    stop: function () { if (on) { on = 0; listen(0); } }, at: function (cv, x, y) { pos = cv ? [cv, x, y] : null; if (!cv) { if (el) el.style.display = 'none'; } else if (on && v) draw(); },
    /* whether it shows, and the way it points, for the page's own tests */ now: function () { return on && v && pos && el && el.style.display !== 'none' ? { deg: (cur % 360 + 360) % 360, half: half } : null; } };
})();
