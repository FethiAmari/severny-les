// Monza route description for the "unfolded corridor" winter-engine world.
// All positions a/b are station metres along the corridor (world z = -s);
// trackDistance() converts them to true lap metres so routeLength is the
// official 5.793 km Monza lap.
//
// Corridor: x = roadX(s) + offset, z = -s.  "right" is +x.  A lap starts at
// station 0 (start/finish gantry / checkered line) and ends at finishStation
// (roadStation(5793) ~ 5194.8), after which the game wraps back to station 0.

export const ROUTE_LENGTH = 5793;
export const LAPS = 3;

// [name, stationStart, stationEnd, headingAfterK, adviceSpeedKmh, options]
// headingAfterK is dx/ds of the corridor centreline after the bend (right = +).
export const BENDS = [
  ["Rettifilo 1", 600, 634, 0.55, 88],
  ["Rettifilo 2", 638, 680, -0.25, 80],
  ["Curva Grande", 1000, 1320, 0.30, 235],
  ["Roggia 1", 1480, 1516, -0.34, 92],
  ["Roggia 2", 1522, 1564, 0.20, 86],
  ["Lesmo 1", 1760, 1880, 0.55, 128],
  ["Lesmo 2", 1970, 2090, 0.80, 112],
  ["Ascari 1", 2600, 2640, 0.55, 92],
  ["Ascari 2", 2646, 2692, 0.80, 84],
  ["Ascari 3", 2698, 2742, 0.50, 102],
  ["Parabolica", 3680, 4030, 0.88, 148],
  ["Uscita Lecco", 4350, 4752, 0.0, 240, { exit: true }],
];

// high points [station, elevation] — gentle Monza-like undulation
export const HIGH_POINTS = [
  [0, 0], [1650, 2.1], [2150, 3.5], [2560, 2.3], [3000, 4.6],
  [3600, 2.7], [4150, 1.5], [4700, 0.8], [5300, 0.0], [6800, 0.0],
];

// open "park" zones: [stationStart, stationEnd, side(0=both), widthBeyondEdge]
export const GLADES = [
  [-150, 720, 0, 27],
  [940, 1400, 0, 30],
  [1430, 2160, 0, 25],
  [2520, 2830, 0, 27],
  [3010, 3620, 0, 13],
  [3620, 4150, 0, 33],
  [4230, 4780, 0, 17],
];

function zonesFromBends() {
  const kerbs = [], gravel = [];
  for (const [name, a, b, k, speed, opt = {}] of BENDS) {
    if (opt.exit) continue;
    const long = b - a > 100;
    const ext = long ? 20 : 9;
    // kerbs both sides through the bend and its exit
    kerbs.push([a - 6, b + ext, 0, 1.0]);
    // gravel traps: outside of long corners, both sides of chicanes
    if (long) gravel.push([a - (name === "Parabolica" ? 22 : 12), b + 26, -1, 1]);
    else gravel.push([a - 20, b + 24, 0, 1]);
  }
  return { kerbs, gravel };
}

export const ZONES = zonesFromBends();

// Stations of the pit complex (side +1 along the start/finish straight).
export const PIT = { a: -60, b: 600 };

export function routeSource() {
  const bends = BENDS.map(([name, a, b, k, speed, opt = {}]) => [a, b, k, speed, opt.exit ? 1 : 0]);
  return `    const routeLength = ${ROUTE_LENGTH};
    // ---------- Monza (unfolded corridor) route data ----------
    const monzaBends = ${JSON.stringify(bends)};
    const routeBends = monzaBends.map((b) => [b[0], b[1], b[2]]);
    const bendSpeeds = monzaBends.map((b) => b[3]);
    const monzaKerbs = ${JSON.stringify(ZONES.kerbs)};
    const monzaGravels = ${JSON.stringify(ZONES.gravel)};
    const monzaGlades = ${JSON.stringify(GLADES)};
    const monzaPit = ${JSON.stringify(PIT)};
    function monzaRow(s) {
      let kl = 0, kr = 0, gl = 0, gr = 0;
      for (const [a, b, side, w] of monzaKerbs) {
        if (s <= a - 2 || s >= b + 2) continue;
        const v = w * smoothEdge(a - 2, a + 1.5, s) * (1 - smoothEdge(b - 1.5, b + 2, s));
        if (side <= 0) kl = max(kl, v);
        if (side >= 0) kr = max(kr, v);
      }
      for (const [a, b, side, w] of monzaGravels) {
        if (s <= a - 3 || s >= b + 3) continue;
        const v = w * smoothEdge(a - 3, a + 2, s) * (1 - smoothEdge(b - 2, b + 3, s));
        if (side <= 0) gl = max(gl, v);
        if (side >= 0) gr = max(gr, v);
      }
      return { kl, kr, gl, gr };
    }
    function monzaGladeWidth(s, side) {
      let w = 0;
      for (const [a, b, sd, width] of monzaGlades) {
        if (side !== undefined && side !== 0 && sd !== 0 && sd !== side) continue;
        if (s <= a - 24 || s >= b + 24) continue;
        w = max(w, width * smoothEdge(a - 24, a + 6, s) * (1 - smoothEdge(b - 6, b + 24, s)));
      }
      return w;
    }
    function roadSlope(s) {
      if (endless) return rally.x(s, true);
      let prev = 0;
      for (const [a, b, k] of routeBends) {
        if (s <= a) return prev;
        if (s < b) return prev + (k - prev) * (0.5 - 0.5 * cos(PI * (s - a) / (b - a)));
        prev = k;
      }
      return prev;
    }
    function roadX(s) {
      if (endless) return rally.x(s);
      let x = -6, prev = 0;
      for (const [a, b, k] of routeBends) {
        if (s <= a) break;
        const length = b - a, u2 = min(1, (s - a) / length);
        x += (k - prev) * (0.5 * length * (u2 - sin(PI * u2) / PI) + max(0, s - b));
        prev = k;
      }
      return x;
    }
    const highPoints = ${JSON.stringify(HIGH_POINTS)};
    function contour(t) {
      return t * t * t * (10 + t * (6 * t - 15));
    }
    function profileAt(s, grade) {
      if (endless) return rally.profile(s, grade);
      let [a, y] = highPoints[0];
      if (s <= a) return grade ? 0 : y;
      for (let i = 1; i < highPoints.length; i++) {
        const [b, z] = highPoints[i];
        if (s < b) {
          const t = (s - a) / (b - a);
          return grade ? (z - y) * 30 * t * t * (1 - t) * (1 - t) / (b - a) : mix(y, z, contour(t));
        }
        a = b;
        y = z;
      }
      return grade ? 0 : y;
    }
    function roadElevation(s) {
      return profileAt(s, false);
    }
    const bankedTurns = [];
    function roadTilt(s) {
      const k = roadSlope(s), d = 1 + k * k;
      let tilt2 = profileAt(s, true) * k / d;
      if (endless) return tilt2 + rally.bank(s) / sqrt(d);
      return tilt2;
    }
    function bankReach(off) {
      const x = abs(off);
      return x <= 8 ? off : Math.sign(off) * (8 + 4 * Math.tanh((x - 8) / 4));
    }
    function roadLevel(s, off = 0) {
      return roadElevation(s) + bankReach(off) * roadTilt(s);
    }
    function roadAt(s, x) {
      return roadLevel(s, x - roadX(s));
    }
    const stationLimit = routeLength + 192;
    const routeTable = endless ? null : new Float64Array(stationLimit * 4 + 1);
    if (!endless) for (let i = 1; i < routeTable.length; i++) routeTable[i] = routeTable[i - 1] + Math.hypot(0.25, roadX(i * 0.25) - roadX((i - 1) * 0.25), roadElevation(i * 0.25) - roadElevation((i - 1) * 0.25));
    function trackDistance(s) {
      if (endless) return rally.dist(s);
      if (s <= 0) return s;
      let i = Math.floor(s * 4);
      if (i >= routeTable.length - 1) return routeTable[routeTable.length - 1] + s - stationLimit;
      return mix(routeTable[i], routeTable[i + 1], 4 * s - i);
    }
    const verges = endless ? [] : routeBends.map(([a, b, k], i) => {
      const prev = routeBends[i - 1]?.[2] ?? 0, mid = (k + prev) * 0.5;
      const radius = 2 * (b - a) * (1 + mid * mid) ** 1.5 / (PI * abs(k - prev));
      const start = trackDistance(a), end = trackDistance(b), length = end - start;
      const tight = radius <= 100;
      const next = routeBends[i + 1];
      const until = tight ? min(end + 25, next ? trackDistance(next[0]) : routeLength) : end;
      return { start, end, length, until, tight, outside: -Math.sign(k - prev) };
    });
    function outerWidening(s, side) {
      if (endless) {
        const delta = rally.width(s);
        if (delta) return delta;
      }
      const m = trackDistance(s);
      for (const v of endless ? rally.sector(s).turns : verges) {
        if (m <= v.start) return 0;
        if (m >= v.until) continue;
        if (side !== v.outside) return 0;
        const u2 = (m - v.start) / v.length;
        if (v.tight) {
          const entry = 1 + (m - v.start - 0.55 * v.length) / 24;
          const exit = (v.until - m) / (v.until - v.end + 5);
          return 2.5 * contour(max(0, min(1, entry, exit)));
        }
        const t = max(0, min(1, (u2 - 0.34) / 0.21, (1 - u2) / 0.35));
        return 2 * t * t * (3 - 2 * t);
      }
      return 0;
    }
    const sprintRanges = routeBends.map(([a, b]) => ({ a, b }));
    function bendTreeSetback(s) {
      return 0;
    }
    // Remaining legacy names referenced by the (non-endless) winter builders.
    const gladeBounds = [];
    const openSnowStart = 1e9;
    const waveForestStart = 1e9, waveForestFull = 1e9 + 300;
    function waveWoodland(m) {
      return 1;
    }
    function lanternDensity(m, brush = false) {
      return 1;
    }
    function gladeWidth(s, side, planting = false) {
      if (endless) {
        const gap = rally.glade(s, side);
        return gap;
      }
      return monzaGladeWidth(s, side);
    }
    function roadStation(m) {
      if (endless) return rally.station(m);
      if (m <= 0) return m;
      let a = 0, b = routeTable.length - 1;
      if (m >= routeTable[b]) return stationLimit + m - routeTable[b];
      while (a + 1 < b) {
        let k = a + b >> 1;
        if (routeTable[k] < m) a = k;
        else b = k;
      }
      return 0.25 * (a + (m - routeTable[a]) / (routeTable[b] - routeTable[a]));
    }
    const finishStation = endless ? 0 : roadStation(routeLength);
    const worldEnd = Math.ceil(finishStation) + 156;
    const bendNotes = endless ? [] : routeBends.map(([a, b, k], i) => {
      const direction = Math.sign(k - (i ? routeBends[i - 1][2] : 0));
      const from = trackDistance(a), to = trackDistance(b);
      const restartAt = Math.floor(from - 19);
      return [Math.round(trackDistance((a + b) * 0.5)), to, direction, bendSpeeds[i], restartAt];
    });
    const roadLamps = endless ? [] : (() => {
      const list = [];
      let side = 1;
      for (let m = -112; m < routeLength + 120; m += 44) {
        list.push([roadStation(m), side, (list.length % 3 === 1) ? 1 : 0]);
        // denser floodlighting along the pit straight
        if (m > -70 && m < 700) list.push([roadStation(m + 22), -side, 0]);
        side = -side;
      }
      return list;
    })();
`;
}
