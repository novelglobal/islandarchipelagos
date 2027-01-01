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
      el.innerHTML = '<svg width="108" height="108" viewBox="-54 -54 108 108" style="position:absolute;left:-54px;top:-54px;display:block"><defs><radialGradient id="faceg" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="50"><stop offset=".2" stop-color="#1F6FEB" stop-opacity=".9"/><stop offset="1" stop-color="#1F6FEB" stop-opacity="0"/></radialGradient></defs><path fill="url(#faceg)" d="M' + P(9, -1) + 'L' + P(50, -1) + 'A50 50 0 0 1 ' + P(50, 1) + 'L' + P(9, 1) + 'A9 9 0 0 0 ' + P(9, -1) + 'Z"/></svg>'; }
    if (cur == null) cur = a; cur += ((a - cur) % 360 + 540) % 360 - 180; el.style.display = ''; el.style.transform = 'translate(' + pos[1] + 'px,' + pos[2] + 'px) rotate(' + cur.toFixed(1) + 'deg)'; }
  var evs = ['deviceorientation', 'deviceorientationabsolute'];
  function listen(y) { evs.forEach(function (n) { window[y ? 'addEventListener' : 'removeEventListener'](n, hear); }); if (!y) { v = null; cur = null; if (el) el.style.display = 'none'; } }
  D.addEventListener('visibilitychange', function () { if (on) listen(!D.hidden); });
  function go() { if (!on) { on = 1; listen(!D.hidden); } }
  return { start: function () { if (on || ask || !DO) return; try { if (typeof DO.requestPermission === 'function') { ask = 1; DO.requestPermission().then(function (r) { if (r === 'granted') go(); }, function () { ask = 0; /* asked with no tap: the next one asks */ }); } else go(); } catch (e) { ask = 0; } },
    stop: function () { if (on) { on = 0; listen(0); } }, at: function (cv, x, y) { pos = cv ? [cv, x, y] : null; if (!cv) { if (el) el.style.display = 'none'; } else if (on && v) draw(); },
    /* whether it shows, and the way it points, for the page's own tests */ now: function () { return on && v && pos && el && el.style.display !== 'none' ? { deg: (cur % 360 + 360) % 360, half: half } : null; } };
})();

/* THE MAP KEEPS ITS SHAPE, on /pinetum and /farm. A browser, and another app's own browser most of all, can change the room the map has without saying so, or say so
   before the change is made; the picture was then stretched into the new room until the page was started again. So the room is measured whenever it changes and each
   time the page comes back, and the map drawn again to fit it. A phone short of memory lets go of what was painted while the page was away: what was kept is looked at
   on coming back, and painted again if it is gone. Two fingers on a button made the whole page larger, and it stayed so: only the map itself is made larger now.
   o: cv the map, dpr() its sharpness, size() gives the map its room, draw() paints it now, made() a few kept drawings with paint in their middle, drop() lets all go */
window.MAPFIT = function (o) {
  var D = document, W = window, cv = o.cv, vv = W.visualViewport, T = [], away = 0, busy = 0;
  var off = function () { var w = cv.clientWidth, h = cv.clientHeight, d = o.dpr(); return w > 0 && h > 0 && (Math.abs(cv.width - w * d) > 1.5 || Math.abs(cv.height - h * d) > 1.5); };
  var fit = function () { if (busy || !off()) return false; busy = 1; try { o.size(); o.draw(); } finally { busy = 0; } return true; };
  var gone = function (c) { try { if (!c.width) return true; /* a crown may be open at its middle: a whole line across it and one down it are looked along */ var g = c.getContext('2d'), E = function (d) { for (var i = 3; i < d.length; i += 4) if (d[i]) return false; return true; }; return E(g.getImageData(0, c.height >> 1, c.width, 1).data) && E(g.getImageData(c.width >> 1, 0, 1, c.height).data); } catch (e) { return false; } };
  var shed = 0, look = function () { var M = o.made(); if (Date.now() - shed > 20000 && M.some(gone)) { shed = Date.now(); o.drop(); return true; } return false; };
  /* a page left larger than the screen is put back, unless someone is writing in it */
  var plain = function () { if (!vv || vv.scale < 1.02) return; var a = D.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; var m = D.querySelector('meta[name=viewport]'); if (!m) return; var c = m.content; if (/maximum-scale/.test(c)) return; m.content = c + ', minimum-scale=1, maximum-scale=1'; var n = 0, t = setInterval(function () { if (vv.scale < 1.02 || ++n > 12) { clearInterval(t); m.content = c; } }, 200); };
  var soon = function () { T.forEach(clearTimeout); T = [0, 120, 400, 1000, 2200].map(function (t) { return setTimeout(fit, t); }); };
  var back = function () { if (D.hidden) { away = Date.now(); return; } if (away) { /* long away, a phone may have taken the map's own picture back too: it is asked for anew */ if (Date.now() - away > 4000) { cv.width = 0; away = 0; look(); o.size(); o.draw(); } else { away = 0; look(); o.draw(); } } plain(); soon(); };
  if (W.ResizeObserver) { var ro = new W.ResizeObserver(function () { fit(); }); ro.observe(cv); if (cv.parentElement) ro.observe(cv.parentElement); } /* and looked at now and then, whatever the browser says */ setInterval(function () { if (!D.hidden) fit(); }, 1500);
  ['resize', 'orientationchange', 'focus'].forEach(function (k) { W.addEventListener(k, soon); }); W.addEventListener('pageshow', function (e) { if (e.persisted) away = 1; back(); }); D.addEventListener('visibilitychange', back);
  if (vv) vv.addEventListener('resize', function () { soon(); clearTimeout(vv._t); vv._t = setTimeout(plain, 500); });
  cv.addEventListener('contextrestored', function () { o.drop(); o.size(); o.draw(); });
  ['gesturestart', 'gesturechange'].forEach(function (k) { D.addEventListener(k, function (e) { e.preventDefault(); }, { passive: false }); });
  return { fit: fit, off: off, made: o.made, back: back };
};
