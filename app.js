(function () {
  'use strict';

  var STORE_KEY = 'ambition2027.v1';
  var MS_HOUR = 3600000;
  var DARK_FROM = 19 * 60;       // 19:00 in minutes after midnight
  var DARK_UNTIL = 5 * 60 + 30;  // 05:30
  var ACCENT = '#ff4518';
  var FLY_SECONDS = 60;
  var CARD_W = 1080;
  var CARD_H = 1350;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  var ZONE_LEVELS = {
    r: { color: '#c1121f', label: 'Recent serious incidents' },
    o: { color: '#e0a526', label: 'Older or single report' },
    p: { color: '#8a5a9e', label: 'Judgement call' }
  };
  var BASEMAPS = [
    { key: 'street', service: 'World_Street_Map', label: 'Street map' },
    { key: 'imagery', service: 'World_Imagery', label: 'Satellite imagery' },
    { key: 'topo', service: 'World_Topo_Map', label: 'Topo map' }
  ];
  // [name, approximate km for that day]. Coords come from DATA.towns.
  var PLAN = [
    ['Carletonville', 176], ['Klerksdorp', 105], ['Bloemhof', 145], ['Kimberley', 169],
    ['Hopetown', 123], ['Britstown', 130], ['Victoria West', 104], ['Beaufort West', 137],
    ['Leeu Gamka', 76], ['Laingsburg', 125], ['Touws River', 83], ['Worcester', 76],
    ['Wellington', 63], ['V&A Waterfront', 80]
  ];
  var MILESTONES = [
    { id: 'm0', label: '96 km' },
    { id: 'm1', label: '160 km' },
    { id: 'm2', label: '3 days of 120 km' },
    { id: 'm3', label: '200 km' },
    { id: 'm4', label: '300 km' },
    { id: 'm5', label: '400 km' },
    { id: 'm6', label: '600 km' }
  ];
  var PACKING = [
    'Lights, front and rear', 'Spare lights', 'Reflective vest', '2 tubes and plugs',
    'Pump', 'Multitool', '3 water bottles or more', 'Food', 'Rain jacket',
    'ID and medical card', 'Power bank', 'Support vehicle contact'
  ];
  var DEFAULTS = {
    target: '2027-04-02',
    longest: 96,
    milestones: { m0: true },
    packing: {},
    ride: { speed: 22, sleep: 6, brk: 10, stops: 15, start: '2027-04-02T05:00', plan: 'stages' },
    layers: { stage0: true, stage1: true, stage2: true, zones: true, towns: true, overnight: true, plan: false },
    basemap: 'street'
  };

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function fmtDT(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fmtHM(hours) {
    var mins = Math.round(hours * 60);
    return Math.floor(mins / 60) + ' h ' + pad(mins % 60) + ' min';
  }

  function fmtElapsed(ms) {
    var mins = Math.round(ms / 60000);
    return Math.floor(mins / 1440) + ' d ' + Math.floor((mins % 1440) / 60) + ' h ' + pad(mins % 60) + ' min';
  }

  function isDark(d) {
    var m = d.getHours() * 60 + d.getMinutes();
    return m >= DARK_FROM || m <= DARK_UNTIL;
  }

  function popup(title, text) {
    var box = el('div', 'popup');
    box.appendChild(el('strong', null, title));
    if (text) box.appendChild(el('p', null, text));
    return box;
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function merge(base, saved) {
    Object.keys(saved || {}).forEach(function (k) {
      if (!(k in base)) return;
      var sv = saved[k];
      if (sv && typeof sv === 'object' && !Array.isArray(sv) && base[k] && typeof base[k] === 'object') {
        Object.keys(sv).forEach(function (kk) { base[k][kk] = sv[kk]; });
      } else if (typeof sv === typeof base[k]) {
        base[k] = sv;
      }
    });
    return base;
  }

  function loadStore() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  var state = merge(clone(DEFAULTS), loadStore());

  function saveStore() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage blocked: keep in memory */ }
  }

  function showBootError(msg) {
    var b = $('boot-error');
    b.textContent = msg;
    b.hidden = false;
  }

  var D = window.DATA;
  if (!D || !Array.isArray(D.stages) || !Array.isArray(D.towns) || !Array.isArray(D.zones)) {
    showBootError('data.js did not load or has an unexpected shape.');
    return;
  }

  // ---------- data prep ----------
  var MAIN = D.towns.filter(function (t) { return t.main; });
  var ALL_LINE = [];
  D.stages.forEach(function (s) { s.line.forEach(function (p) { ALL_LINE.push(p); }); });
  var TOTAL_KM = D.stages.reduce(function (sum, s) { return sum + s.km; }, 0);

  function townAt(name) {
    for (var i = 0; i < D.towns.length; i++) {
      var t = D.towns[i];
      if (t.name === name || t.name.endsWith(': ' + name)) return t.at;
    }
    return null;
  }
  var PLAN_STOPS = PLAN.map(function (p) { return { name: p[0], km: p[1], at: townAt(p[0]) }; });

  function nearestIndex(pt) {
    var best = 0, bd = Infinity, cos = Math.cos(pt[0] * Math.PI / 180);
    for (var i = 0; i < ALL_LINE.length; i++) {
      var dLat = ALL_LINE[i][0] - pt[0];
      var dLon = (ALL_LINE[i][1] - pt[1]) * cos;
      var d = dLat * dLat + dLon * dLon;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // Zone geometry: slice of concatenated stage lines between nearest points to from and to.
  function zoneLine(z) {
    var a = nearestIndex(z.from), b = nearestIndex(z.to);
    var line = ALL_LINE.slice(Math.min(a, b), Math.max(a, b) + 1);
    return line.length < 2 ? [z.from, z.to] : line;
  }

  function haversineKm(a, b) {
    var R = 6371, toR = Math.PI / 180;
    var dLat = (b[0] - a[0]) * toR, dLon = (b[1] - a[1]) * toR;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  // Cumulative distance (km) along each stage line, for flyover interpolation.
  // A track is the goal ride's stages, or one loop as a single stage.
  function makeTrack(stages) {
    var t = { stages: stages, cum: [], len: [], before: [], total: 0, line: 0 };
    stages.forEach(function (s, i) {
      var cum = [0];
      for (var k = 1; k < s.line.length; k++) cum.push(cum[k - 1] + haversineKm(s.line[k - 1], s.line[k]));
      t.cum[i] = cum;
      t.len[i] = cum[cum.length - 1];
      t.line += t.len[i];
      t.before[i] = t.total;
      t.total += s.km;
    });
    return t;
  }
  var GOAL = makeTrack(D.stages);
  var track = GOAL;
  var picked = null; // the selected loop; null means the goal ride

  function pointAt(stage, dist) {
    var line = track.stages[stage].line, cum = track.cum[stage];
    if (dist <= 0) return line[0];
    if (dist >= cum[cum.length - 1]) return line[line.length - 1];
    var k = 1;
    while (cum[k] < dist) k++;
    var seg = cum[k] - cum[k - 1];
    var t = seg > 0 ? (dist - cum[k - 1]) / seg : 0;
    return [line[k - 1][0] + (line[k][0] - line[k - 1][0]) * t, line[k - 1][1] + (line[k][1] - line[k - 1][1]) * t];
  }

  // ---------- ride model ----------
  function rideStart() {
    var d = new Date(state.ride.start);
    return isNaN(d.getTime()) ? new Date(2027, 3, 2, 5, 0) : d;
  }

  // legs: [{label, km, arriveAt}]. Sleep after every leg except the last.
  function simulate(legs, o) {
    var total = legs.reduce(function (s, l) { return s + l.km; }, 0);
    var t = o.start, rows = [];
    legs.forEach(function (leg, i) {
      var last = i === legs.length - 1;
      var rideH = leg.km / o.speed + o.brk * (leg.km / total);
      var depart = t;
      var arrive = new Date(depart.getTime() + rideH * MS_HOUR);
      var sleepH = last ? 0 : o.sleep;
      rows.push({ label: leg.label, arriveAt: leg.arriveAt, km: leg.km, rideH: rideH, depart: depart, arrive: arrive, dark: isDark(arrive), sleepH: sleepH });
      t = new Date(arrive.getTime() + sleepH * MS_HOUR);
    });
    return { rows: rows, start: o.start, finish: rows[rows.length - 1].arrive };
  }

  function rideOpts() {
    return { start: rideStart(), speed: +state.ride.speed, sleep: +state.ride.sleep, brk: +state.ride.brk };
  }

  function stageLegs() {
    return D.stages.map(function (s, i) {
      return { label: s.name, km: s.km, arriveAt: MAIN[i + 1] ? MAIN[i + 1].name : 'Stop ' + (i + 1) };
    });
  }

  function stageSim() { return simulate(stageLegs(), rideOpts()); }

  function loopSim() {
    var o = rideOpts();
    o.brk = +state.ride.stops / 60;
    return simulate([{ label: picked.name, km: picked.km, arriveAt: 'back at the start' }], o);
  }

  function flySim() { return picked ? loopSim() : stageSim(); }

  function loopLabel(r) { return r.name.indexOf(' km') > -1 ? r.name : r.name + ', ' + r.km + ' km'; }

  // Map, Ride and Train all follow the ride picked in Loops.
  function setPicked(r) {
    flyPause();
    picked = r;
    track = r ? makeTrack([{ name: r.name, km: r.km, line: r.line, color: ACCENT }]) : GOAL;
    flyF = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.goal-only'), function (n) { n.hidden = !!r; });
    Array.prototype.forEach.call(document.querySelectorAll('.loop-only'), function (n) { n.hidden = !r; });
    $('ride-for').textContent = r ? loopLabel(r) : "Markus's 2027 Ambition, " + TOTAL_KM + ' km';
    $('loop-info').textContent = r ? loopLabel(r) + (r.gravel === undefined ? '' : ', about ' + r.gravel + ' km gravel') : '';
    if (dimEl) dimEl.classList.remove('is-night');
    document.querySelector('.fly-panel').hidden = !(r || ambitionOn);
    if (flyMarker) {
      if (r || ambitionOn) flyMarker.addTo(map); else flyMarker.remove();
    }
    renderRide();
    renderGauge();
    renderShare();
  }

  // ---------- map ----------
  var map = null;
  var overlays = {};
  var baseLayer = null;
  var scaleCtl = null;
  var scaleOn = false;
  var locateDot = null;
  var zoneLayers = [];
  var stageLayers = [];
  var flyMarker = null;
  var dimEl = null;

  function visibleSheetHeight() {
    if (document.body.classList.contains('sheet-down')) return 52;
    var open = document.querySelector('.sheet:not([hidden])');
    return open ? open.offsetHeight : 0;
  }

  function fitTo(bounds, maxZoom) {
    if (!map) return;
    var desktop = window.matchMedia('(min-width: 900px)').matches;
    map.fitBounds(bounds, {
      paddingTopLeft: [20, 20],
      paddingBottomRight: desktop ? [20, 20] : [20, visibleSheetHeight() + 80],
      maxZoom: maxZoom || 12
    });
  }

  function setBasemap(key) {
    var b = BASEMAPS.filter(function (x) { return x.key === key; })[0] || BASEMAPS[0];
    if (baseLayer) map.removeLayer(baseLayer);
    baseLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/' + b.service + '/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles (c) Esri',
      maxZoom: 19
    });
    baseLayer.addTo(map);
    state.basemap = b.key;
    saveStore();
  }

  function setOverlay(key, on) {
    var o = overlays[key];
    if (!o) return;
    if (on) {
      if (!map.hasLayer(o.layer)) o.layer.addTo(map);
    } else if (map.hasLayer(o.layer)) {
      map.removeLayer(o.layer);
    }
    o.input.checked = on;
    state.layers[key] = on;
    saveStore();
  }

  function buildLayers() {
    var list = $('layer-list');

    function register(key, label, layer) {
      var input = el('input');
      input.type = 'checkbox';
      input.id = 'lyr-' + key;
      input.checked = !!state.layers[key];
      var row = el('label', 'check');
      row.appendChild(input);
      row.appendChild(el('span', null, label));
      list.appendChild(row);
      overlays[key] = { layer: layer, input: input };
      if (input.checked) layer.addTo(map);
      input.addEventListener('change', function () { setOverlay(key, input.checked); });
    }

    D.stages.forEach(function (s, i) {
      var line = L.polyline(s.line, { color: s.color, weight: 5, opacity: 0.9 });
      stageLayers[i] = line;
      register('stage' + i, s.name + ' (' + s.km + ' km)', line);
    });

    var zg = L.layerGroup();
    D.zones.forEach(function (z, i) {
      var lv = ZONE_LEVELS[z.level] || ZONE_LEVELS.p;
      var pl = L.polyline(zoneLine(z), {
        color: lv.color, weight: 7, opacity: 0.85,
        dashArray: z.level === 'p' ? '8 6' : null
      });
      zoneLayers[i] = pl;
      zg.addLayer(pl);
    });
    register('zones', 'Caution zones (' + D.zones.length + ')', zg);

    var townG = L.layerGroup(), overG = L.layerGroup(), planG = L.layerGroup();
    var nonMainCount = 0;
    D.towns.forEach(function (t) {
      if (t.main) {
        overG.addLayer(L.marker(t.at, {
          icon: L.divIcon({ className: 'ov-marker', html: '<span class="ov-diamond"></span>', iconSize: [18, 18], iconAnchor: [9, 9] }),
          alt: t.name, title: t.name
        }).bindPopup(popup(t.name, 'Overnight stop')));
      } else {
        nonMainCount++;
        townG.addLayer(L.circleMarker(t.at, { bubblingMouseEvents: false, radius: 5, color: '#1b1b21', weight: 2, fillColor: '#6c757d', fillOpacity: 1 })
          .bindPopup(popup(t.name, 'Town')));
      }
    });
    PLAN_STOPS.forEach(function (p, i) {
      if (!p.at) return;
      planG.addLayer(L.circleMarker(p.at, { bubblingMouseEvents: false, radius: 7, color: '#ffffff', weight: 2, fillColor: ACCENT, fillOpacity: 1 })
        .bindPopup(popup('Day ' + (i + 1) + ': ' + p.name, p.km + ' km from previous stop (approximate)')));
    });

    register('towns', 'Towns (' + nonMainCount + ')', townG);
    register('overnight', 'Overnight stops (' + MAIN.length + ')', overG);
    register('plan', '14-day plan stops (' + PLAN_STOPS.length + ')', planG);
  }

  function buildLegend() {
    var ul = $('legend');
    ul.replaceChildren();
    D.stages.forEach(function (s) {
      var li = el('li');
      var sw = el('span', 'swatch');
      sw.style.background = s.color;
      li.appendChild(sw);
      li.appendChild(el('span', null, s.name + ', ' + s.km + ' km'));
      ul.appendChild(li);
    });
    Object.keys(ZONE_LEVELS).forEach(function (k) {
      var li = el('li');
      var sw = el('span', 'swatch');
      sw.style.background = ZONE_LEVELS[k].color;
      li.appendChild(sw);
      li.appendChild(el('span', null, ZONE_LEVELS[k].label));
      ul.appendChild(li);
    });
    var markers = [
      ['lg-town', 'Town'],
      ['lg-ov', 'Overnight stop'],
      ['lg-plan', '14-day plan stop']
    ];
    markers.forEach(function (m) {
      var li = el('li');
      var sym = el('span', m[0]);
      li.appendChild(sym);
      li.appendChild(el('span', null, m[1]));
      ul.appendChild(li);
    });
  }

  // ---------- area info ----------
  var areaOn = true;
  var areaIdx = null;
  var RATINGS = {
    r: { score: 1, name: 'High risk' },
    o: { score: 2, name: 'Caution' },
    p: { score: 3, name: 'Possible concern' }
  };

  function areaIndex() {
    if (areaIdx) return areaIdx;
    areaIdx = {
      towns: D.towns.map(function (t) {
        return { name: t.name.replace(/^[^:]+: /, ''), at: t.at, i: nearestIndex(t.at) };
      }).sort(function (a, b) { return a.i - b.i; }),
      zones: D.zones.map(function (z) {
        return { z: z, from: nearestIndex(z.from), to: nearestIndex(z.to) };
      })
    };
    return areaIdx;
  }

  function showArea(latlng) {
    var idx = areaIndex();
    var i = nearestIndex([latlng.lat, latlng.lng]);
    var onRoute = map.latLngToLayerPoint(latlng).distanceTo(map.latLngToLayerPoint(ALL_LINE[i])) <= 24;
    var box = el('div', 'popup area');
    if (!onRoute) {
      var near = null;
      idx.towns.forEach(function (t) {
        var m = map.distance(latlng, t.at);
        if (!near || m < near.m) near = { name: t.name, m: m };
      });
      box.appendChild(el('h3', null, 'Off route, near ' + near.name));
      box.appendChild(el('p', null, 'About ' + Math.round(near.m / 1000) + ' km in a straight line from ' + near.name + '.'));
      box.appendChild(el('p', 'rating', 'Safety: not rated'));
    } else {
      var before = idx.towns[0], after = idx.towns[idx.towns.length - 1];
      idx.towns.forEach(function (t) { if (t.i <= i) before = t; });
      for (var n = idx.towns.length - 1; n >= 0; n--) { if (idx.towns[n].i >= i) after = idx.towns[n]; }
      box.appendChild(el('h3', null, before === after || before.name === after.name ? before.name : before.name + ' to ' + after.name));
      var hits = idx.zones.filter(function (z) { return i >= z.from && i <= z.to; })
        .sort(function (a, b) { return RATINGS[a.z.level].score - RATINGS[b.z.level].score; });
      if (!hits.length) {
        box.appendChild(el('p', 'rating', 'Safety: not rated'));
        box.appendChild(el('p', null, 'No report found for this stretch. That does not mean it is safe.'));
      } else {
        var r = RATINGS[hits[0].z.level];
        var head = el('p', 'rating', 'Safety index: ' + r.score + ' of 3, ' + r.name);
        head.style.borderColor = ZONE_LEVELS[hits[0].z.level].color;
        box.appendChild(head);
        hits.forEach(function (h) { box.appendChild(el('p', null, h.z.label)); });
      }
      box.appendChild(el('p', 'muted', 'Our planning rating (1 is worst), not an official index.'));
    }
    L.popup({ maxWidth: 260, autoPanPaddingBottomRight: [10, visibleSheetHeight() + 80] })
      .setLatLng(latlng).setContent(box).openOn(map);
  }

  function focusZone(i) {
    clearLoop();
    setAmbition(true);
    var pl = zoneLayers[i];
    var b = pl.getBounds();
    fitTo(b, 13);
    if (!window.matchMedia('(min-width: 900px)').matches) setSheet(true);
    fitTo(b, 13);
    var pts = pl.getLatLngs();
    showArea(pts[pts.length >> 1]);
  }

  function buildZoneList() {
    var ul = $('zone-list');
    D.zones.forEach(function (z, i) {
      var lv = ZONE_LEVELS[z.level] || ZONE_LEVELS.p;
      var li = el('li');
      var btn = el('button', 'zone-btn');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Zoom to caution zone. ' + lv.label + '. ' + z.label);
      btn.appendChild(el('span', 'chip chip-' + (z.level in ZONE_LEVELS ? z.level : 'p'), lv.label));
      btn.appendChild(el('span', 'zone-text', z.label));
      btn.addEventListener('click', function () { focusZone(i); });
      li.appendChild(btn);
      ul.appendChild(li);
    });
  }

  function buildBasemapList() {
    var list = $('basemap-list');
    BASEMAPS.forEach(function (b) {
      var input = el('input');
      input.type = 'radio';
      input.name = 'basemap';
      input.value = b.key;
      input.checked = state.basemap === b.key;
      input.addEventListener('change', function () { if (input.checked) setBasemap(b.key); });
      var row = el('label', 'check');
      row.appendChild(input);
      row.appendChild(el('span', null, b.label));
      list.appendChild(row);
    });
  }

  function locateMe() {
    var msg = $('locate-msg');
    if (!navigator.geolocation) {
      msg.textContent = 'Location is not available in this browser.';
      return;
    }
    msg.textContent = 'Finding you...';
    navigator.geolocation.getCurrentPosition(function (pos) {
      var ll = [pos.coords.latitude, pos.coords.longitude];
      if (!locateDot) {
        locateDot = L.circleMarker(ll, { radius: 8, color: '#ffffff', weight: 3, fillColor: '#1c7ed6', fillOpacity: 1 }).addTo(map);
      } else {
        locateDot.setLatLng(ll);
      }
      map.setView(ll, Math.max(map.getZoom(), 13));
      msg.textContent = 'Showing your position. Accuracy about ' + Math.round(pos.coords.accuracy) + ' m.';
    }, function (err) {
      msg.textContent = 'Location error: ' + (err && err.message ? err.message : 'permission denied or unavailable') + '.';
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }

  function toggleScale() {
    scaleOn = !scaleOn;
    if (scaleOn) scaleCtl.addTo(map); else scaleCtl.remove();
    $('btn-scale').setAttribute('aria-pressed', scaleOn ? 'true' : 'false');
  }

  function wireMapButtons() {
    var info = $('btn-area');
    info.addEventListener('click', function () {
      areaOn = !areaOn;
      info.setAttribute('aria-pressed', areaOn ? 'true' : 'false');
      if (!areaOn) map.closePopup();
    });
    map.on('click', function (e) {
      if (avoidAdding) { placeZone(e.latlng); return; }
      if (areaOn && ambitionOn) showArea(e.latlng);
    });
    $('btn-fit').addEventListener('click', function () {
      if (picked) { fitTo(L.latLngBounds(picked.line), 13); return; }
      clearLoop();
      setAmbition(true);
      fitTo(L.latLngBounds(ALL_LINE), 10);
    });
    [0, 1, 2].forEach(function (i) {
      $('btn-focus-' + i).addEventListener('click', function () {
        clearLoop();
        setAmbition(true);
        fitTo(L.latLngBounds(D.stages[i].line), 12);
      });
    });
    $('btn-locate').addEventListener('click', locateMe);
    $('btn-scale').addEventListener('click', toggleScale);
  }

  // ---------- flyover ----------
  var flyF = 0;
  var flyPlaying = false;
  var flyRaf = null;
  var flyLast = 0;

  function flyState(f) {
    var target = Math.min(1, Math.max(0, f)) * track.line;
    var i = 0, acc = 0;
    while (i < track.stages.length - 1 && target > acc + track.len[i]) { acc += track.len[i]; i++; }
    var within = track.len[i] > 0 ? Math.min(1, (target - acc) / track.len[i]) : 0;
    return { stage: i, within: within, latlng: pointAt(i, within * track.len[i]) };
  }

  function stat(value, label) {
    var d = el('span', 'stat');
    d.appendChild(el('b', null, value));
    d.appendChild(el('small', null, label));
    return d;
  }

  function flyRender(sim) {
    var st = flyState(flyF);
    var row = sim.rows[st.stage];
    var t = new Date(row.depart.getTime() + st.within * row.rideH * MS_HOUR);
    var kmDone = track.before[st.stage] + st.within * track.stages[st.stage].km;
    var night = isDark(t);
    var dim = night && (flyPlaying || flyF > 0);
    if (flyMarker) flyMarker.setLatLng(st.latlng);
    if (dimEl) dimEl.classList.toggle('is-night', dim);
    var readout = $('fly-readout');
    var clock = fmtDT(t).split(' ');
    readout.replaceChildren(
      stat(kmDone.toFixed(0) + ' km', 'of ' + track.total + (picked ? '' : ', stage ' + (st.stage + 1))),
      stat(clock[1], clock[0]),
      stat(night ? 'Night' : 'Day', 'light')
    );
    $('fly-scrub').value = String(Math.round(flyF * 1000));
  }

  function flyStep(ts) {
    if (!flyPlaying) return;
    if (!flyLast) flyLast = ts;
    var dt = (ts - flyLast) / 1000;
    flyLast = ts;
    flyF += dt / FLY_SECONDS;
    if (flyF >= 1) {
      flyF = 1;
      flyPlaying = false;
      $('fly-play').textContent = 'Play';
      $('fly-play').setAttribute('aria-pressed', 'false');
      flyRender(flySim());
      return;
    }
    flyRender(flySim());
    flyRaf = window.requestAnimationFrame(flyStep);
  }

  function flyPause() {
    flyPlaying = false;
    if (flyRaf) window.cancelAnimationFrame(flyRaf);
    $('fly-play').textContent = 'Play';
    $('fly-play').setAttribute('aria-pressed', 'false');
  }

  function buildFlyover() {
    var panel = $('panel-map');
    var sec = el('div', 'fly-panel');
    sec.appendChild(el('h2', null, 'Flyover'));
    var btn = el('button', 'btn is-primary fly-btn', 'Play');
    btn.type = 'button';
    btn.id = 'fly-play';
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function () {
      if (flyPlaying) { flyPause(); return; }
      if (flyF >= 1) flyF = 0;
      flyPlaying = true;
      flyLast = 0;
      btn.textContent = 'Pause';
      btn.setAttribute('aria-pressed', 'true');
      flyRaf = window.requestAnimationFrame(flyStep);
    });
    var scrub = el('input');
    scrub.type = 'range';
    scrub.id = 'fly-scrub';
    scrub.min = '0';
    scrub.max = '1000';
    scrub.step = '1';
    scrub.value = '0';
    scrub.setAttribute('aria-label', 'Flyover position along the route');
    scrub.addEventListener('input', function () {
      flyPause();
      flyF = (+scrub.value) / 1000;
      flyRender(flySim());
    });
    var readout = el('div', 'stats');
    readout.id = 'fly-readout';
    readout.setAttribute('role', 'group');
    readout.setAttribute('aria-label', 'Flyover position');
    var row = el('div', 'fly-controls');
    row.appendChild(btn);
    row.appendChild(scrub);
    sec.appendChild(readout);
    sec.appendChild(row);
    panel.insertBefore(sec, panel.querySelector('h2'));
  }

  function initFlyover() {
    buildFlyover();
    dimEl = el('div', 'dim-overlay');
    $('map-wrap').appendChild(dimEl);
    flyMarker = L.marker(D.stages[0].line[0], {
      icon: L.divIcon({ className: 'ov-marker', html: '<span class="rider-dot" style="display:block"></span>', iconSize: [16, 16], iconAnchor: [8, 8] }),
      interactive: false,
      keyboard: false
    }).addTo(map);
    flyRender(flySim());
  }

  function initMap() {
    map = L.map('map', { zoomControl: false });
    map.setView([-29.0, 24.0], 5);
    L.control.zoom({ position: 'topright' }).addTo(map);
    scaleCtl = L.control.scale({ imperial: false, position: 'topleft' });
    setBasemap(state.basemap);
    buildLayers();
    buildLegend();
    buildZoneList();
    buildBasemapList();
    wireMapButtons();
    initFlyover();
    setAmbition(false);
    var near = [];
    (window.RIDES || []).forEach(function (r) { near = near.concat(r.line); });
    fitTo(L.latLngBounds(near.length ? near : ALL_LINE), 11);
  }

  // ---------- tabs ----------
  var tabButtons = Array.prototype.slice.call(document.querySelectorAll('.tabbar [data-tab]'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.sheet'));

  function showTab(name) {
    tabButtons.forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-tab') !== name; });
    // the zone tools live on whichever of Map or Loops is open
    var slot = document.querySelector('#panel-' + name + ' .zone-slot');
    if (slot) slot.appendChild($('zone-tools'));
  }

  function setSheet(down) {
    document.body.classList.toggle('sheet-down', down);
    panels.forEach(function (p) {
      var h = p.querySelector('.grab');
      h.setAttribute('aria-expanded', down ? 'false' : 'true');
      h.setAttribute('aria-label', down ? 'Show panel' : 'Hide panel');
      h.textContent = down ? 'Show panel' : 'Hide panel';
      if (down) p.scrollTop = 0;
    });
  }

  // Tap toggles. Swipe follows the finger and closes or opens on distance or a quick flick.
  function dragSheet(sheet, handle) {
    var id = null, y0 = 0, t0 = 0, dy = 0, swiped = false;
    function isDown() { return document.body.classList.contains('sheet-down'); }
    handle.addEventListener('pointerdown', function (e) {
      if (id !== null || window.matchMedia('(min-width: 900px)').matches) return;
      id = e.pointerId; y0 = e.clientY; t0 = e.timeStamp; dy = 0; swiped = false;
      handle.setPointerCapture(id);
    });
    handle.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      dy = e.clientY - y0;
      if (Math.abs(dy) < 6 && !swiped) return;
      swiped = true;
      var travel = sheet.offsetHeight - 52;
      var pos = (isDown() ? travel : 0) + dy;
      if (pos < 0) pos = pos / 4;
      sheet.style.transition = 'none';
      sheet.style.transform = 'translateY(' + Math.min(pos, travel) + 'px)';
    });
    function end(e) {
      if (e.pointerId !== id) return;
      id = null;
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (!swiped || e.type === 'pointercancel') return;
      var far = Math.abs(dy) > 60 || Math.abs(dy) / (e.timeStamp - t0) > 0.11;
      if (far) setSheet(dy > 0);
    }
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('click', function (e) {
      if (swiped && e.detail !== 0) { swiped = false; return; }
      setSheet(!isDown());
    });
  }

  panels.forEach(function (p) {
    var h = el('button', 'grab');
    h.type = 'button';
    dragSheet(p, h);
    p.insertBefore(h, p.firstChild);
  });
  setSheet(false);

  tabButtons.forEach(function (b, idx) {
    b.addEventListener('click', function () {
      var active = b.getAttribute('aria-selected') === 'true';
      setSheet(active ? !document.body.classList.contains('sheet-down') : false);
      showTab(b.getAttribute('data-tab'));
    });
    b.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        var next = tabButtons[(idx + (e.key === 'ArrowRight' ? 1 : tabButtons.length - 1)) % tabButtons.length];
        next.focus();
        next.click();
        e.preventDefault();
      }
    });
  });

  // ---------- ride ----------
  function renderRide() {
    var r = state.ride;
    var opts = rideOpts();
    var legs;
    if (picked) {
      var lap = loopSim(), row = lap.rows[0];
      $('ride-summary').replaceChildren(
        stat(fmtHM(row.rideH), 'incl. stops'),
        stat(fmtDT(lap.finish).split(' ')[1], 'back home'),
        stat(row.dark || isDark(row.depart) ? 'Yes' : 'No', 'in the dark')
      );
      $('ride-out').replaceChildren();
      if (flyMarker) flyRender(lap);
      return;
    }
    if (r.plan === 'days') {
      legs = PLAN_STOPS.map(function (p, i) { return { label: 'Day ' + (i + 1), km: p.km, arriveAt: p.name }; });
    } else {
      legs = stageLegs();
    }
    var sim = simulate(legs, opts);
    var dark = sim.rows.filter(function (x) { return x.dark; }).length;
    $('ride-summary').replaceChildren(
      stat(fmtElapsed(sim.finish - opts.start), 'total time'),
      stat(fmtDT(sim.finish), 'finish'),
      stat(String(dark), 'dark arrivals')
    );

    var ol = $('ride-out');
    ol.replaceChildren();
    sim.rows.forEach(function (row, i) {
      var li = el('li', 'ride-row');
      if (r.plan !== 'days') li.style.setProperty('--stage', D.stages[i].color);
      li.appendChild(el('h3', null, row.label + ' (' + row.km + ' km)'));
      li.appendChild(el('p', null, 'Leave ' + fmtDT(row.depart) + '. Time on road incl. breaks ' + fmtHM(row.rideH) + '.'));
      var arr = el('p', null, 'Arrive ' + row.arriveAt + ': ' + fmtDT(row.arrive) + '. ');
      if (row.dark) arr.appendChild(el('span', 'flag-dark', 'In the dark'));
      li.appendChild(arr);
      if (row.sleepH > 0) li.appendChild(el('p', 'muted', 'Sleep ' + row.sleepH + ' h at ' + row.arriveAt + '.'));
      ol.appendChild(li);
    });
    $('btn-plan-stages').setAttribute('aria-pressed', r.plan === 'days' ? 'false' : 'true');
    $('btn-plan-days').setAttribute('aria-pressed', r.plan === 'days' ? 'true' : 'false');
    if (flyMarker) flyRender(stageSim());
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = el('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function downloadGpx(s, file) {
    var pts = s.line.map(function (p) {
      return '      <trkpt lat="' + p[0].toFixed(6) + '" lon="' + p[1].toFixed(6) + '"/>';
    }).join('\n');
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx version="1.1" creator="Ambition 2027 planning sketch" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      '  <metadata><name>' + esc(s.name) + '</name><desc>Planning sketch, check before riding</desc></metadata>\n' +
      '  <trk>\n    <name>' + esc(s.name) + '</name>\n    <trkseg>\n' + pts + '\n    </trkseg>\n  </trk>\n</gpx>\n';
    downloadBlob(new Blob([xml], { type: 'application/gpx+xml' }), file);
  }

  function wireRide() {
    var r = state.ride;
    function bindRange(id, key, fmt) {
      var input = $(id), out = $(id + '-out');
      input.value = String(r[key]);
      out.textContent = fmt(r[key]);
      input.addEventListener('input', function () {
        r[key] = +input.value;
        out.textContent = fmt(r[key]);
        saveStore();
        renderRide();
        renderShare();
      });
    }
    bindRange('r-speed', 'speed', function (v) { return v + ' km/h'; });
    bindRange('r-sleep', 'sleep', function (v) { return v + ' h'; });
    bindRange('r-break', 'brk', function (v) { return v + ' h total'; });
    bindRange('r-stops', 'stops', function (v) { return v + ' min'; });
    $('btn-loop-gpx').addEventListener('click', function () { if (picked) downloadGpx(picked, picked.id + '.gpx'); });

    var start = $('r-start');
    start.value = r.start;
    start.addEventListener('change', function () {
      if (!start.value) return;
      r.start = start.value;
      saveStore();
      renderRide();
    });

    function setMode(mode) {
      r.plan = mode;
      saveStore();
      renderRide();
    }
    $('btn-plan-stages').addEventListener('click', function () { setMode('stages'); });
    $('btn-plan-days').addEventListener('click', function () { setMode('days'); });

    var gl = $('gpx-list');
    D.stages.forEach(function (s, i) {
      var btn = el('button', 'btn', 'Stage ' + (i + 1));
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Download GPX for ' + s.name + '. Planning sketch, check before riding.');
      btn.addEventListener('click', function () { downloadGpx(D.stages[i], 'stage-' + (i + 1) + '-planning-sketch.gpx'); });
      gl.appendChild(btn);
    });
    renderRide();
  }

  // ---------- loops ----------
  var loopLayer = null;
  var ambitionOn = false;

  function clearLoop() {
    if (loopLayer) map.removeLayer(loopLayer);
    loopLayer = null;
  }

  function subtitle(text) {
    document.querySelector('.app-title p').textContent = text;
  }

  // The Cape Town ride is one of the rides: its layers show only when picked.
  function setAmbition(on) {
    ambitionOn = on;
    ['stage0', 'stage1', 'stage2', 'zones', 'towns', 'overnight'].forEach(function (k) { setOverlay(k, on); });
    if (!on) {
      setOverlay('plan', false);
      map.closePopup();
    } else {
      subtitle("Markus's 2027 Ambition: Midstream to Cape Town");
    }
    setPicked(on ? null : picked);
  }

  function showAmbition() {
    if (!map) return;
    clearLoop();
    setAmbition(true);
    if (!window.matchMedia('(min-width: 900px)').matches) setSheet(true);
    fitTo(L.latLngBounds(ALL_LINE), 10);
  }

  function showLoop(r) {
    if (!map) return;
    setAmbition(false);
    clearLoop();
    setPicked(r);
    subtitle(loopLabel(r));
    loopLayer = L.layerGroup([
      L.polyline(r.line, { color: '#1b1b21', weight: 8, bubblingMouseEvents: false }),
      L.polyline(r.line, { color: ACCENT, weight: 4, bubblingMouseEvents: false })
        .bindPopup(popup(r.name, r.km + ' km')),
      L.circleMarker(r.line[0], { radius: 7, color: '#1b1b21', weight: 3, fillColor: '#f6f1ea', fillOpacity: 1, bubblingMouseEvents: false })
        .bindPopup(popup('Start and finish', r.name))
    ]).addTo(map);
    map.closePopup();
    if (!window.matchMedia('(min-width: 900px)').matches) setSheet(true);
    fitTo(L.latLngBounds(r.line), 13);
  }

  // Deleted loops are only hidden on this device, so they can be restored.
  var GONE_KEY = 'ambition2027.deleted';
  var gone = [];
  try { gone = [].concat(JSON.parse(window.localStorage.getItem(GONE_KEY) || '[]')); } catch (e) { gone = []; }

  var TAGS = { all: 'All', road: 'Road', gravel: 'Gravel', mtb: 'MTB', mixed: 'Mixed' };
  var tagOn = 'all';

  function tagText(r) { return (r.tags || []).map(function (t) { return TAGS[t]; }).join(' / '); }

  function applyGone() {
    var items = document.querySelectorAll('#rides-list > li[data-id]'), n = 0;
    Array.prototype.forEach.call(items, function (li) {
      var deleted = gone.indexOf(li.getAttribute('data-id')) > -1;
      if (deleted) n++;
      li.hidden = deleted || (tagOn !== 'all' && li.getAttribute('data-tags').split(' ').indexOf(tagOn) < 0);
    });
    $('btn-restore').hidden = !n;
    $('btn-restore').textContent = 'Restore deleted loops (' + n + ')';
  }

  function saveGone(message) {
    try { window.localStorage.setItem(GONE_KEY, JSON.stringify(gone)); } catch (e) { /* storage blocked: keep in memory */ }
    applyGone();
    $('loops-msg').textContent = message;
  }

  function deleteLoop(r) {
    gone.push(r.id);
    if (picked && picked.id === r.id) {
      clearLoop();
      setPicked(null);
      subtitle('Pick a ride in Loops.');
    }
    saveGone(r.name + ' deleted.');
  }

  function buildLoops() {
    var first = el('li');
    first.appendChild(el('h3', null, "Markus's 2027 Ambition"));
    first.appendChild(el('p', null, 'Midstream to V&A Waterfront, ' + TOTAL_KM + ' km. The big goal.'));
    var go = el('button', 'btn is-primary', 'Show on map');
    go.type = 'button';
    go.setAttribute('aria-label', "Show Markus's 2027 Ambition on the map");
    go.addEventListener('click', showAmbition);
    first.appendChild(go);
    $('rides-list').appendChild(first);
    (window.RIDES || []).forEach(function (r) {
      r.orig = { line: r.line, km: r.km, gravel: r.gravel };
      if (fixed[r.id]) useRoute(r, fixed[r.id]);
      var li = el('li');
      li.setAttribute('data-id', r.id);
      li.setAttribute('data-tags', (r.tags || []).join(' '));
      li.appendChild(el('h3', null, r.name));
      li.appendChild(el('p', 'tags', tagText(r)));
      li.appendChild(el('p', 'meta', metaText(r)));
      li.appendChild(el('p', 'muted', r.why));
      var row = el('div', 'row');
      var see = el('button', 'btn is-primary', 'Show on map');
      var gpx = el('button', 'btn', 'GPX');
      see.type = gpx.type = 'button';
      see.setAttribute('aria-label', 'Show ' + r.name + ' on the map');
      gpx.setAttribute('aria-label', 'Download GPX for ' + r.name);
      see.addEventListener('click', function () { showLoop(r); });
      gpx.addEventListener('click', function () { downloadGpx(r, r.id + '-planning-sketch.gpx'); });
      row.appendChild(see);
      row.appendChild(gpx);
      var del = el('button', 'btn', 'Delete');
      del.type = 'button';
      del.setAttribute('aria-label', 'Delete ' + r.name);
      del.addEventListener('click', function () { deleteLoop(r); });
      row.appendChild(del);
      li.appendChild(row);
      $('rides-list').appendChild(li);
    });
    Object.keys(TAGS).forEach(function (key) {
      var chip = el('button', 'btn', TAGS[key]);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', key === tagOn ? 'true' : 'false');
      chip.addEventListener('click', function () {
        tagOn = key;
        Array.prototype.forEach.call($('tag-filter').children, function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
        applyGone();
      });
      $('tag-filter').appendChild(chip);
    });
    $('btn-restore').addEventListener('click', function () {
      gone = [];
      saveGone('Deleted loops restored.');
    });
    applyGone();
  }

  // ---------- rerouting around no-go zones ----------
  var FIX_KEY = 'ambition2027.fixed';
  var fixed = {};
  try { fixed = JSON.parse(window.localStorage.getItem(FIX_KEY) || '{}') || {}; } catch (e) { fixed = {}; }
  // [lat, lon, radius m] of townships every reroute stays out of
  var TOWNSHIPS = [[-26.155,28.42,4500],[-26.12,28.48,4000],[-26.22,28.3,2000],[-25.715,28.395,5500],[-25.755,28.375,2200],[-25.71,28.31,1800],[-26.104,28.097,2000],[-26.035,28.19,1800],[-25.912,28.095,1800],[-25.996,28.215,4000],[-25.99,28.19,1800],[-25.933,28.012,2500],[-26.022,27.927,2000],[-25.772,28.072,3000],[-26.255,27.865,9500],[-26.22,27.85,4000],[-26.165,27.785,3500],[-26.075,27.755,1500],[-26.225,27.69,2800],[-26.28,27.69,2000],[-26.335,27.33,3000],[-26.5,27.46,1800],[-26.715,27.035,2500]];

  var despur = (function () {
    var m = (a, b) => Math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * Math.cos(a[0] * Math.PI / 180));
    var length = l => l.reduce((s, p, i) => (i ? s + m(l[i - 1], p) : 0), 0);
    
    // points every ~12 m so a road ridden twice lines up with itself
    var densify = l => l.flatMap((p, i) => {
      if (!i) return [p];
      var q = l[i - 1], n = Math.max(1, Math.ceil(m(q, p) / 12));
      return Array.from({ length: n }, (_, k) => [q[0] + (p[0] - q[0]) * (k + 1) / n, q[1] + (p[1] - q[1]) * (k + 1) / n]);
    });
    
    // share of a section that runs along another part of the same section
    var retraced = seg => {
      let hit = 0, total = 0;
      for (let a = 0; a < seg.length; a += 3) {
        total++;
        if (seg.some((p, b) => Math.abs(b - a) > 6 && m(seg[a], p) < 22)) hit++;
      }
      return hit / total;
    };
    
    // cut every section that leaves a point, comes back to it, and mostly doubles back on itself
    var despur = line => {
      var d = densify(line), out = [];
      for (let i = 0; i < d.length; i++) {
        out.push(d[i]);
        var max = Math.min(d.length - 1, i + 1700); // about 20 km
        for (let j = max; j > i + 4; j--) {
          if (j - i > d.length * 0.6 || m(d[i], d[j]) > 14) continue;
          if (j - i < 50 || retraced(d.slice(i, j + 1)) > 0.65) { i = j; break; }
        }
      }
      return out;
    };
    return despur;
  })();

  function metaText(r) {
    return r.km + ' km' + (r.gravel === undefined ? '' : ', about ' + r.gravel + ' km gravel') + '. ' + r.level + '. ' + r.start + '.' + (r.line === r.orig.line ? '' : ' Rerouted.');
  }

  function useRoute(r, route) {
    r.line = route.line;
    r.km = route.km;
    r.gravel = route.gravel;
  }

  function refreshLoops(changed) {
    var items = document.querySelectorAll('#rides-list > li[data-id]');
    (window.RIDES || []).forEach(function (r, i) { items[i].querySelector('.meta').textContent = metaText(r); });
    try { window.localStorage.setItem(FIX_KEY, JSON.stringify(fixed)); } catch (e) { /* storage blocked: keep in memory */ }
    markRides();
    if (picked && changed.indexOf(picked.id) > -1) showLoop(picked);
  }

  function crosses(line, zones) {
    return zones.some(function (z) { return lineDistance(line, z) <= z.r; });
  }

  // Route again through points of the original loop that lie outside every zone.
  function rerouteLoop(r, zones) {
    var line = r.orig.line, pts = [line[0]], gone = 0;
    for (var i = 1; i < line.length; i++) {
      gone += haversineKm(line[i - 1], line[i]);
      if (gone >= 5) { pts.push(line[i]); gone = 0; }
    }
    pts.push(line[line.length - 1]);
    pts = pts.filter(function (p) {
      return !zones.some(function (z) { return haversineKm(p, [z.lat, z.lon]) * 1000 <= z.r + 300; });
    });
    if (pts.length < 3) return Promise.reject(new Error('inside zones'));
    var nogos = TOWNSHIPS.concat(zones.map(function (z) { return [z.lat, z.lon, Math.round(z.r)]; }));
    var url = 'https://brouter.de/brouter?lonlats=' + pts.map(function (p) { return p[1] + ',' + p[0]; }).join('|') +
      '&nogos=' + nogos.map(function (n) { return n[1] + ',' + n[0] + ',' + n[2]; }).join('|') +
      '&profile=trekking&alternativeidx=0&format=geojson';
    return window.fetch(url).then(function (res) { return res.json(); }).then(function (json) {
      var f = json.features[0], head = f.properties.messages[0], gravel = 0;
      f.properties.messages.slice(1).forEach(function (row) {
        if (/surface=(unpaved|gravel|dirt|compacted|fine_gravel|ground|sand)|highway=track/.test(row[head.indexOf('WayTags')])) gravel += +row[head.indexOf('Distance')];
      });
      var out = despur(f.geometry.coordinates.map(function (c) { return [c[1], c[0]]; }));
      if (crosses(out, zones)) throw new Error('still crosses');
      var km = 0;
      for (var i = 1; i < out.length; i++) km += haversineKm(out[i - 1], out[i]);
      return {
        km: Math.round(km), gravel: Math.min(Math.round(km), Math.round(gravel / 1000)),
        line: out.filter(function (p, i) { return i % 4 === 0 || i === out.length - 1; }).map(function (p) { return [+p[0].toFixed(5), +p[1].toFixed(5)]; })
      };
    });
  }

  function fixLoops() {
    var zones = avoid.filter(function (z) { return !z.safe; });
    var msg = $('avoid-msg'), button = $('btn-fix');
    var todo = (window.RIDES || []).filter(function (r) { return crosses(r.line, zones); });
    if (!todo.length) { msg.textContent = zones.length ? 'No loop crosses a no-go zone.' : 'Add a no-go zone first.'; return; }
    var changed = [], failed = [];
    button.disabled = true;
    todo.reduce(function (chain, r, i) {
      return chain.then(function () {
        msg.textContent = 'Rerouting ' + (i + 1) + ' of ' + todo.length + '...';
        return rerouteLoop(r, zones).then(function (route) {
          fixed[r.id] = route;
          useRoute(r, route);
          changed.push(r.id);
        }, function () { failed.push(r.name); });
      });
    }, Promise.resolve()).then(function () {
      button.disabled = false;
      refreshLoops(changed);
      msg.textContent = 'Rerouted ' + changed.length + ' of ' + todo.length + '.' + (failed.length ? ' No way round found for: ' + failed.join(', ') + '.' : '');
    });
  }

  function unfixLoops() {
    var changed = Object.keys(fixed);
    (window.RIDES || []).forEach(function (r) { if (fixed[r.id]) useRoute(r, r.orig); });
    fixed = {};
    refreshLoops(changed);
    $('avoid-msg').textContent = 'Original routes are back.';
  }

  // ---------- no-go zones ----------
  var AVOID_KEY = 'ambition2027.avoid';
  var avoid = [];
  var avoidAdding = false;
  var avoidLayer = null;
  try {
    avoid = JSON.parse(window.localStorage.getItem(AVOID_KEY) || '[]').filter(function (z) {
      return z && isFinite(z.lat) && isFinite(z.lon) && z.r > 0;
    });
  } catch (e) { avoid = []; }

  // shortest distance in metres from a zone centre to a ride line
  function lineDistance(line, z) {
    var k = Math.cos(z.lat * Math.PI / 180) * 111320, best = Infinity;
    for (var i = 1; i < line.length; i++) {
      var ax = (line[i - 1][1] - z.lon) * k, ay = (line[i - 1][0] - z.lat) * 110540;
      var dx = (line[i][1] - z.lon) * k - ax, dy = (line[i][0] - z.lat) * 110540 - ay;
      var t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return best;
  }

  function markRides() {
    var lines = [ALL_LINE].concat((window.RIDES || []).map(function (r) { return r.line; }));
    Array.prototype.forEach.call(document.querySelectorAll('#rides-list > li'), function (li, i) {
      var hit = avoid.filter(function (z) { return lineDistance(lines[i], z) <= z.r; });
      var n = hit.filter(function (z) { return !z.safe; }).length;
      var ok = hit.length - n;
      var flag = li.querySelector('.avoid-flag');
      if (!flag) {
        flag = el('p', 'avoid-flag');
        li.insertBefore(flag, li.querySelector('h3').nextSibling);
      }
      var text = [];
      if (n) text.push('Crosses ' + n + ' no-go zone' + (n > 1 ? 's' : ''));
      if (ok) text.push('Passes ' + ok + ' safe area' + (ok > 1 ? 's' : ''));
      flag.textContent = text.join('. ');
      flag.classList.toggle('is-safe', !n);
      flag.hidden = !hit.length;
    });
  }

  function zoneName(z, i) { return (z.safe ? 'Safe area ' : 'No-go zone ') + (i + 1); }

  function drawAvoid() {
    if (!map) return;
    if (!avoidLayer) avoidLayer = L.layerGroup().addTo(map);
    avoidLayer.clearLayers();
    avoid.forEach(function (z, i) {
      var circle = L.circle([z.lat, z.lon], { radius: z.r, color: z.safe ? '#1f8a4c' : '#c1121f', weight: 2, dashArray: z.safe ? null : '6 4', fillOpacity: 0.2, interactive: false }).addTo(avoidLayer);
      var pin = L.marker([z.lat, z.lon], {
        draggable: true, autoPan: true, title: 'Hold and drag to move ' + zoneName(z, i),
        icon: L.divIcon({ className: z.safe ? 'avoid-num is-safe' : 'avoid-num', html: String(i + 1), iconSize: [34, 34] })
      }).addTo(avoidLayer);
      pin.on('drag', function () { circle.setLatLng(pin.getLatLng()); });
      pin.on('dragend', function () {
        z.lat = +pin.getLatLng().lat.toFixed(5);
        z.lon = +pin.getLatLng().lng.toFixed(5);
        saveAvoid();
        $('avoid-msg').textContent = zoneName(z, i) + ' moved.';
      });
    });
  }

  function saveAvoid() {
    try { window.localStorage.setItem(AVOID_KEY, JSON.stringify(avoid)); } catch (e) { /* storage blocked: keep in memory */ }
    drawAvoid();
    markRides();
  }

  function listAvoid() {
    var ul = $('avoid-list');
    ul.replaceChildren();
    avoid.forEach(function (z, i) {
      var li = el('li', z.safe ? 'is-safe' : null);
      var label = el('label', null, zoneName(z, i) + ': ' + (z.r / 1000).toFixed(1) + ' km radius');
      var range = el('input');
      range.type = 'range';
      range.id = 'avoid-r-' + i;
      range.min = '200';
      range.max = '8000';
      range.step = '100';
      range.value = String(z.r);
      label.setAttribute('for', range.id);
      range.addEventListener('input', function () {
        z.r = +range.value;
        label.textContent = zoneName(z, i) + ': ' + (z.r / 1000).toFixed(1) + ' km radius';
        saveAvoid();
      });
      var see = el('button', 'btn', 'Show');
      var del = el('button', 'btn', 'Remove');
      see.type = del.type = 'button';
      see.setAttribute('aria-label', 'Show zone ' + (i + 1) + ' on the map');
      del.setAttribute('aria-label', 'Remove zone ' + (i + 1));
      see.addEventListener('click', function () {
        if (!window.matchMedia('(min-width: 900px)').matches) setSheet(true);
        fitTo(L.latLng(z.lat, z.lon).toBounds(z.r * 4), 15);
      });
      del.addEventListener('click', function () {
        avoid.splice(i, 1);
        saveAvoid();
        listAvoid();
      });
      var row = el('div', 'row');
      row.appendChild(see);
      row.appendChild(del);
      li.appendChild(label);
      li.appendChild(range);
      li.appendChild(row);
      ul.appendChild(li);
    });
  }

  function setAdding(kind) {
    avoidAdding = kind;
    [['btn-avoid', 'nogo', 'Add no-go zone'], ['btn-safe', 'safe', 'Add safe area']].forEach(function (b) {
      $(b[0]).setAttribute('aria-pressed', kind === b[1] ? 'true' : 'false');
      $(b[0]).textContent = kind === b[1] ? 'Cancel' : b[2];
    });
    $('avoid-msg').textContent = kind ? 'Tap the map to place it.' : '';
  }

  function placeZone(latlng) {
    var z = { lat: +latlng.lat.toFixed(5), lon: +latlng.lng.toFixed(5), r: 1000 };
    if (avoidAdding === 'safe') z.safe = true;
    avoid.push(z);
    setAdding(null);
    saveAvoid();
    listAvoid();
    setSheet(false);
    $('avoid-msg').textContent = zoneName(z, avoid.length - 1) + ' added. Set its size below.';
  }

  function copyZones() {
    var msg = $('avoid-msg');
    if (!avoid.length) { msg.textContent = 'No zones yet.'; return; }
    var text = 'My zones: ' + JSON.stringify(avoid);
    var fallback = function () { window.prompt('Copy this text', text); };
    if (!navigator.clipboard) { fallback(); return; }
    navigator.clipboard.writeText(text).then(function () { msg.textContent = 'Copied. Paste it to Claude to reroute.'; }, fallback);
  }

  function wireAvoid() {
    [['btn-avoid', 'nogo'], ['btn-safe', 'safe']].forEach(function (b) {
      $(b[0]).addEventListener('click', function () {
        setAdding(avoidAdding === b[1] ? null : b[1]);
        if (avoidAdding && map && !window.matchMedia('(min-width: 900px)').matches) setSheet(true);
      });
    });
    $('btn-avoid-copy').addEventListener('click', copyZones);
    $('btn-fix').addEventListener('click', fixLoops);
    $('btn-unfix').addEventListener('click', unfixLoops);
    listAvoid();
    drawAvoid();
    markRides();
  }

  // ---------- train ----------
  function daysToTarget() {
    var target = new Date(state.target + 'T00:00:00');
    if (isNaN(target.getTime())) return null;
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }

  function targetLabel() {
    var t = new Date(state.target + 'T00:00:00');
    if (isNaN(t.getTime())) return state.target;
    return t.getDate() + ' ' + MONTHS[t.getMonth()] + ' ' + t.getFullYear();
  }

  function renderCountdown() {
    var days = daysToTarget();
    var msg;
    if (days === null) msg = 'Pick a valid target date.';
    else if (days > 0) msg = days + ' days to go';
    else if (days === 0) msg = 'Target day is today';
    else msg = 'Target date passed ' + (-days) + ' days ago';
    $('countdown').textContent = msg;
  }

  function renderProgress() {
    var done = MILESTONES.filter(function (m) { return state.milestones[m.id]; }).length;
    var pct = Math.round(done / MILESTONES.length * 100);
    $('ms-bar').style.transform = 'scaleX(' + pct / 100 + ')';
    $('ms-track').setAttribute('aria-valuenow', String(done));
    $('ms-count').textContent = done + ' of ' + MILESTONES.length + ' milestones done';
  }

  function buildMilestones() {
    var ul = $('ms-list');
    MILESTONES.forEach(function (m) {
      var input = el('input');
      input.type = 'checkbox';
      input.id = 'ms-' + m.id;
      input.checked = !!state.milestones[m.id];
      input.addEventListener('change', function () {
        state.milestones[m.id] = input.checked;
        saveStore();
        renderProgress();
      });
      var lab = el('label', 'check');
      lab.appendChild(input);
      lab.appendChild(el('span', null, m.label));
      var li = el('li');
      li.appendChild(lab);
      ul.appendChild(li);
    });
    renderProgress();
  }

  function renderPackCount() {
    var done = PACKING.filter(function (_, i) { return state.packing['p' + i]; }).length;
    $('pk-count').textContent = done + ' of ' + PACKING.length + ' packed';
  }

  function buildPacking() {
    var ul = $('pk-list');
    PACKING.forEach(function (label, i) {
      var key = 'p' + i;
      var input = el('input');
      input.type = 'checkbox';
      input.id = 'pk-' + i;
      input.checked = !!state.packing[key];
      input.addEventListener('change', function () {
        state.packing[key] = input.checked;
        saveStore();
        renderPackCount();
      });
      var lab = el('label', 'check');
      lab.appendChild(input);
      lab.appendChild(el('span', null, label));
      var li = el('li');
      li.appendChild(lab);
      ul.appendChild(li);
    });
    renderPackCount();
  }

  // "Can I do it?" gauge
  function renderGauge() {
    var longest = +state.longest;
    var input = $('g-longest');
    var out = $('g-out');
    if (!out) return;
    out.replaceChildren();
    if (!(longest > 0)) {
      out.textContent = 'Enter your longest ride in km (above 0).';
      return;
    }
    var plans = picked ? [{ label: picked.name, biggest: picked.km, note: 'distance' }] : [
      { label: '3 stages', biggest: Math.max.apply(null, D.stages.map(function (s) { return s.km; })), note: 'biggest stage' },
      { label: '14 days', biggest: Math.max.apply(null, PLAN.map(function (p) { return p[1]; })), note: 'biggest day' }
    ];
    plans.forEach(function (p) {
      var ratio = p.biggest / longest;
      var wrap = el('div', 'gauge');
      wrap.appendChild(el('h3', null, p.label));
      wrap.appendChild(el('p', null, p.note + ': ' + p.biggest + ' km, ' + ratio.toFixed(1) + 'x your longest ride.'));
      var track = el('div', 'bar-track');
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', 'Your longest ride is ' + Math.round(Math.min(100, longest / p.biggest * 100)) + ' percent of the ' + p.note + ' for ' + p.label);
      var fill = el('div', 'bar-fill');
      fill.style.transform = 'scaleX(' + Math.min(1, longest / p.biggest).toFixed(3) + ')';
      track.appendChild(fill);
      wrap.appendChild(track);
      out.appendChild(wrap);
    });
    input.value = String(state.longest);
  }

  // Share card (canvas, no map tiles, so it stays untainted)
  function fitFont(ctx, text, maxW, size, weight) {
    var s = size;
    do {
      ctx.font = weight + ' ' + s + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      if (ctx.measureText(text).width <= maxW) break;
      s -= 2;
    } while (s > 20);
    return s;
  }

  function drawCard(canvas) {
    var ctx = canvas.getContext('2d');
    var FONT = 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    var PAPER = '#f6f1ea', SAND = '#c9b99a', INK = '#1b1b21';
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.textAlign = 'left';

    function write(text, x, y, size, color, weight, maxW) {
      fitFont(ctx, text, maxW || CARD_W - 160, size, weight || 'normal');
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    }
    write("MARKUS'S RIDES", 72, 104, 30, ACCENT, 'bold');
    write(picked ? picked.name.replace(/^(Your loop|Park|Mix): /, '') : '2027 Ambition', 72, 196, 84, PAPER, 'bold', CARD_W - 144);
    write(picked ? picked.start + (picked.tags ? ', ' + tagText(picked) : '') : 'Midstream to V&A Waterfront, Cape Town', 72, 254, 34, SAND);

    // route panel
    ctx.fillStyle = '#004d36';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(48, 300, CARD_W - 96, 740, 32); else ctx.rect(48, 300, CARD_W - 96, 740);
    ctx.fill();

    var x0 = 120, y0 = 370, bw = CARD_W - 240, bh = 600;
    var minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    (picked ? picked.line : ALL_LINE).forEach(function (p) {
      minLat = Math.min(minLat, p[0]);
      maxLat = Math.max(maxLat, p[0]);
      minLon = Math.min(minLon, p[1]);
      maxLon = Math.max(maxLon, p[1]);
    });
    var kx = Math.cos((minLat + maxLat) / 2 * Math.PI / 180);
    var lonSpan = (maxLon - minLon) * kx, latSpan = maxLat - minLat;
    var scale = Math.min(bw / lonSpan, bh / latSpan);
    var offX = x0 + (bw - lonSpan * scale) / 2, offY = y0 + (bh - latSpan * scale) / 2;
    function project(p) { return [offX + (p[1] - minLon) * kx * scale, offY + (maxLat - p[0]) * scale]; }

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    track.stages.forEach(function (s) {
      s.line.forEach(function (p, i) {
        var q = project(p);
        if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
      });
    });
    ctx.strokeStyle = INK;
    ctx.lineWidth = 22;
    ctx.stroke();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 10;
    ctx.stroke();
    var lastLine = track.stages[track.stages.length - 1].line;
    [track.stages[0].line[0], lastLine[lastLine.length - 1]].forEach(function (p) {
      var q = project(p);
      ctx.beginPath();
      ctx.arc(q[0], q[1], 16, 0, Math.PI * 2);
      ctx.fillStyle = PAPER;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = INK;
      ctx.stroke();
    });

    // three figures under the route
    var days = daysToTarget();
    var figures = [['Distance', track.total + ' km']];
    if (picked) {
      figures.push(['Ride time', fmtHM(loopSim().rows[0].rideH)]);
      figures.push(picked.gravel === undefined ? ['Speed', state.ride.speed + ' km/h'] : ['Gravel', picked.gravel + ' km']);
    } else {
      figures.push(['Days to go', days === null || days < 0 ? '-' : String(days)]);
      figures.push(['Target', targetLabel()]);
    }
    figures.forEach(function (f, i) {
      var x = 72 + i * 328;
      write(f[0], x, 1134, 30, SAND, 'normal', 290);
      write(f[1], x, 1214, 68, i ? PAPER : ACCENT, 'bold', 290);
    });
    ctx.fillStyle = ACCENT;
    ctx.fillRect(0, CARD_H - 18, CARD_W, 18);
    return canvas;
  }

  function renderShare() {
    if ($('share-canvas')) drawCard($('share-canvas'));
  }

  function saveCard() {
    var canvas = drawCard(document.createElement('canvas'));
    var msg = $('share-msg');
    var name = 'ambition-2027-share.png';
    canvas.toBlob(function (blob) {
      if (!blob) { msg.textContent = 'Could not make the image.'; return; }
      var canShareFile = false;
      try {
        var file = new File([blob], name, { type: 'image/png' });
        canShareFile = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
        if (canShareFile) {
          msg.textContent = 'Opening share sheet...';
          navigator.share({ files: [file], title: "Markus's 2027 Ambition" }).then(function () {
            msg.textContent = 'Shared.';
          }).catch(function (err) {
            if (err && err.name === 'AbortError') { msg.textContent = 'Share cancelled.'; return; }
            downloadBlob(blob, name);
            msg.textContent = 'Share failed, PNG downloaded.';
          });
          return;
        }
      } catch (e) { /* fall through to download */ }
      downloadBlob(blob, name);
      msg.textContent = 'PNG downloaded.';
    }, 'image/png');
  }

  function buildGauge() {
    var panel = $('panel-train');
    var sec = el('div', 'gauge-block');
    sec.appendChild(el('h2', null, 'Can I do it?'));
    var field = el('div', 'field');
    var lab = el('label', null, 'Your longest ride (km)');
    lab.setAttribute('for', 'g-longest');
    var input = el('input');
    input.type = 'number';
    input.id = 'g-longest';
    input.min = '1';
    input.max = '1000';
    input.step = '1';
    input.value = String(state.longest);
    input.addEventListener('input', function () {
      var v = +input.value;
      if (v > 0) { state.longest = v; saveStore(); }
      renderGauge();
    });
    field.appendChild(lab);
    field.appendChild(input);
    sec.appendChild(field);
    var out = el('div', 'gauge-out');
    out.id = 'g-out';
    sec.appendChild(out);
    panel.appendChild(sec);
    renderGauge();
  }

  function buildShare() {
    var panel = $('panel-train');
    var sec = el('div', 'share-block');
    sec.appendChild(el('h2', null, 'Share card'));
    var canvas = el('canvas', 'share-preview');
    canvas.id = 'share-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Share card preview: route, total km, target date and days to go');
    sec.appendChild(canvas);
    var btn = el('button', 'btn is-primary', 'Save or share PNG');
    btn.type = 'button';
    btn.addEventListener('click', saveCard);
    sec.appendChild(btn);
    sec.appendChild(el('p', 'muted', 'Uses the share sheet where supported, otherwise downloads a PNG.'));
    var msg = el('p', 'muted');
    msg.id = 'share-msg';
    msg.setAttribute('role', 'status');
    sec.appendChild(msg);
    panel.appendChild(sec);
    renderShare();
  }

  function wireTrain() {
    var t = $('t-target');
    t.value = state.target;
    t.addEventListener('change', function () {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t.value)) return;
      state.target = t.value;
      saveStore();
      renderCountdown();
      renderShare();
    });
    buildMilestones();
    buildPacking();
    renderCountdown();
    buildGauge();
    buildShare();
  }

  // ---------- boot ----------
  wireRide();
  wireTrain();
  buildLoops();
  if (typeof window.L === 'undefined') {
    showBootError('Leaflet did not load. The map needs internet access to unpkg.com. Ride and Train still work.');
  } else {
    initMap();
  }
  showTab('rides');
  wireAvoid();
  window.addEventListener('resize', function () { if (map) map.invalidateSize(); });
})();
