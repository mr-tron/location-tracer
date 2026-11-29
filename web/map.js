const terminatorMargin = 10 / 6371.0088; // 10 km in radians.
const fadeAngle = 100 / 6371.0088;
let reports = [];
let transitions = [];

function updateMap(observations) {
  reports = [];
  transitions = [];
  for (const {timestamp, night, changed} of observations) {
    const {lat, lon} = sunPosition(timestamp);
    const sign = night ? 1 : -1;
    const radius = 93 * Math.PI / 180 - sign * terminatorMargin;
    const limit = Math.cos(radius);
    const sin = Math.sin(lat), cos = Math.cos(lat);
    reports.push({
      sign, limit, span: Math.abs(Math.cos(radius - sign * fadeAngle) - limit),
      sin, cos, lon, cosLon: Math.cos(lon), sinLon: Math.sin(lon)
    });
    if (changed) transitions.push({night, lon, sin, cos});
  }
  redraw();
}

// Low-precision apparent solar coordinates, relative to Greenwich, in radians.
function sunPosition(timestamp) {
  const rad = Math.PI / 180;
  const days = timestamp / 86400000 - 10957.5; // Days since J2000.0
  const anomaly = (357.528 + 0.9856003 * days) * rad;
  const ecliptic = (280.460 + 0.9856474 * days +
    1.915 * Math.sin(anomaly) + 0.020 * Math.sin(2 * anomaly)) * rad;
  const tilt = (23.439 - 0.0000004 * days) * rad;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic));
  const hourAngle = ra - (280.46061837 + 360.98564736629 * days) * rad;
  return {
    lat: Math.asin(Math.sin(tilt) * Math.sin(ecliptic)),
    lon: Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle))
  };
}

// At each latitude, find the longitude where the rising or setting Sun crossed
// -3° at the time of the first changed report. The ±10 km band gives a range.
function crossingBand(t, sl, cl) {
  const angle = 93 * Math.PI / 180;
  const a = (Math.cos(angle + terminatorMargin) - sl*t.sin) / (cl*t.cos);
  const b = (Math.cos(angle - terminatorMargin) - sl*t.sin) / (cl*t.cos);
  if (a > 1 || b < -1) return null;
  const low = Math.acos(Math.min(1, b)), high = Math.acos(Math.max(-1, a));
  const minutesPerRad = 720 / Math.PI;
  return {
    center: (t.lon + (t.night ? 1 : -1) * (low + high) / 2) * minutesPerRad,
    tolerance: (high - low) / 2 * minutesPerRad
  };
}

function transitionWeight(longitudeMinutes, band) {
  // Positive offset means the solar event preceded the observed change.
  if (!band) return 0.5;
  const offset = longitudeMinutes - band.center;
  const age = offset - 1440 * Math.round(offset / 1440);
  // Symmetric timing uncertainty. One confirmed switch costs at most one bit;
  // consistent mismatches across separate switches accumulate.
  const residual = Math.max(0, Math.abs(age) - band.tolerance) / 10;
  return 0.5 + 0.5 / (1 + residual*residual);
}

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const land = document.querySelector(".map img");
const closer = document.querySelector("#closer");
const farther = document.querySelector("#farther");
const reset = document.querySelector("#reset");
const view = { x: 0, y: 0, zoom: 1 };
// Latitude bounds of the cropped land.svg viewport.
const northLatitude = 75;
const latitudeSpan = 150;
const maxZoom = 64;
let frame = 0;

function redraw() {
  if (!frame) frame = requestAnimationFrame(draw);
}

// At fixed latitude, dot(sun, location) = a + b*cos(lon - sunLon).
// Sum the clipped linear penalties with range additions over longitude arcs.
function paintRegion(w, h, palette) {
  if (!reports.length) return;
  const width = canvas.width, height = canvas.height;
  const tau = 2 * Math.PI;
  const worldPixels = width * view.zoom;
  const sinLon = new Float64Array(width), cosLon = new Float64Array(width);
  for (let x = 0; x < width; x++) {
    const lon = (view.x - 0.5 + (x + 0.5) / worldPixels) * tau;
    sinLon[x] = Math.sin(lon);
    cosLon[x] = Math.cos(lon);
  }
  const base = new Float64Array(width + 1);
  const cosine = new Float64Array(width + 1), sine = new Float64Array(width + 1);
  const [red, green, blue] = palette.getPropertyValue("--heat").trim().split(/\s+/).map(Number);
  const pixels = ctx.createImageData(width, height);
  function add(left, right, c, u, v) {
    base[left] += c; base[right] -= c;
    cosine[left] += u; cosine[right] -= u;
    sine[left] += v; sine[right] -= v;
  }
  function column(worldX) {
    return Math.max(0, Math.min(width, Math.ceil((worldX - view.x) * worldPixels - 0.5)));
  }
  // Add coefficients wherever cos(lon - center) exceeds k.
  function addArc(center, k, c, u, v) {
    if (k >= 1) return;
    if (k <= -1) { add(0, width, c, u, v); return; }
    const half = Math.acos(k) / tau;
    const start = (center - half + 1) % 1;
    const end = start + 2 * half;
    add(column(start), column(Math.min(1, end)), c, u, v);
    if (end > 1) add(0, column(end - 1), c, u, v);
  }
  const outline = new Path2D();
  let previous = new Uint8Array(width), current = new Uint8Array(width);
  const dx = w / width, dy = h / height;
  for (let y = 0; y < height; y++) {
    base.fill(0); cosine.fill(0); sine.fill(0);
    const mapY = view.y + (y + 0.5) / (height * view.zoom);
    const lat = (northLatitude - mapY * latitudeSpan) * Math.PI / 180;
    const sl = Math.sin(lat), cl = Math.cos(lat);
    for (const r of reports) {
      // penalty = clamp(c + u*cos(lon) + v*sin(lon), 0, 1)
      const c = r.sign * (sl * r.sin - r.limit) / r.span;
      const amplitude = cl * r.cos / r.span;
      const u = r.sign * amplitude * r.cosLon, v = r.sign * amplitude * r.sinLon;
      const center = (r.lon / tau + (r.sign === 1 ? 0.5 : 1)) % 1;
      addArc(center, -c / amplitude, c, u, v);
      addArc(center, (1-c) / amplitude, 1-c, -u, -v);
    }
    const bands = transitions.map(t => crossingBand(t, sl, cl));
    let c = 0, u = 0, v = 0;
    for (let x = 0; x < width; x++) {
      c += base[x]; u += cosine[x]; v += sine[x];
      const penalty = Math.max(0, c + u * cosLon[x] + v * sinLon[x]);
      const longitudeMinutes = (view.x - 0.5 + (x+0.5)/worldPixels) * 1440;
      let weight = 2 ** -penalty;
      for (let j = 0; j < transitions.length && weight > 0.002; j++) {
        weight *= transitionWeight(longitudeMinutes, bands[j]);
      }
      const i = (y * width + x) * 4;
      pixels.data[i] = red; pixels.data[i+1] = green; pixels.data[i+2] = blue;
      pixels.data[i+3] = 180 * weight;
      current[x] = weight >= 0.5 - 1e-8 ? 1 : 0;
      if (x && current[x] !== current[x-1]) {
        outline.moveTo(x*dx, y*dy); outline.lineTo(x*dx, (y+1)*dy);
      }
      if (y && current[x] !== previous[x]) {
        outline.moveTo(x*dx, y*dy); outline.lineTo((x+1)*dx, y*dy);
      }
    }
    [previous, current] = [current, previous];
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.strokeStyle = palette.getPropertyValue("--outline").trim();
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.stroke(outline);
}

function paintLabels(w, h, palette) {
  const cityColor = palette.getPropertyValue("--city").trim();
  const countryColor = palette.getPropertyValue("--country").trim();
  ctx.strokeStyle = palette.getPropertyValue("--page").trim();
  const occupied = [];
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const [name, lon, lat, minZoom, city] of labels) {
    if (view.zoom < minZoom) continue;
    const x = ((lon + 180) / 360 - view.x) * w * view.zoom;
    const y = ((northLatitude - lat) / latitudeSpan - view.y) * h * view.zoom;
    if (x < 0 || x > w || y < 0 || y > h) continue;
    ctx.font = city ? "11px system-ui" : "bold 12px system-ui";
    const width = ctx.measureText(name).width;
    const left = city ? x + 5 : x - width / 2;
    const right = left + width;
    if (occupied.some(b => left < b.right + 4 && right > b.left - 4 && Math.abs(y - b.y) < 15)) continue;
    occupied.push({left, right, y});
    ctx.fillStyle = city ? cityColor : countryColor;
    ctx.lineWidth = 3;
    ctx.strokeText(name, left, y);
    ctx.fillText(name, left, y);
    if (city) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, 2*Math.PI);
      ctx.fill();
    }
  }
}

function draw() {
  frame = 0;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * devicePixelRatio);
  canvas.height = Math.round(h * devicePixelRatio);
  ctx.scale(devicePixelRatio, devicePixelRatio);
  land.style.transform = `scale(${view.zoom}) translate(${-view.x * 100}%, ${-view.y * 100}%)`;
  const palette = getComputedStyle(canvas);
  paintRegion(w, h, palette);
  paintLabels(w, h, palette);
  closer.disabled = view.zoom >= maxZoom;
  farther.disabled = reset.disabled = view.zoom <= 1;
}

function move(x, y) {
  const limit = 1 - 1 / view.zoom;
  view.x = Math.max(0, Math.min(limit, x));
  view.y = Math.max(0, Math.min(limit, y));
  redraw();
}

function zoom(factor, x = 0.5, y = 0.5) {
  const old = 1 / view.zoom;
  view.zoom = Math.max(1, Math.min(maxZoom, view.zoom * factor));
  move(view.x + x * (old - 1/view.zoom), view.y + y * (old - 1/view.zoom));
}

closer.onclick = () => zoom(2);
farther.onclick = () => zoom(0.5);
reset.onclick = () => zoom(1/view.zoom);
canvas.addEventListener("wheel", e => {
  e.preventDefault();
  const bounds = canvas.getBoundingClientRect();
  zoom(e.deltaY < 0 ? 1.25 : 0.8, (e.clientX-bounds.left)/bounds.width, (e.clientY-bounds.top)/bounds.height);
}, { passive: false });
let drag;
canvas.onpointerdown = e => {
  if (e.button !== 0 || !e.isPrimary) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, originX: view.x, originY: view.y };
};
canvas.onpointermove = e => {
  if (drag?.id !== e.pointerId) return;
  move(drag.originX + (drag.x-e.clientX)/(canvas.clientWidth*view.zoom),
       drag.originY + (drag.y-e.clientY)/(canvas.clientHeight*view.zoom));
};
canvas.onlostpointercapture = () => { drag = null; };
land.addEventListener("load", redraw);
new ResizeObserver(redraw).observe(canvas);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);
