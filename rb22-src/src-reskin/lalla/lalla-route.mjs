// Lalla route description for the "unfolded corridor" winter-engine world.
// All positions a/b are station metres along the corridor (world z = -s);
// trackDistance() converts them to true lap metres so routeLength is the
// official 5.793 km Lalla lap.
//
// Corridor: x = roadX(s) + offset, z = -s.  "right" is +x.  A lap starts at
// station 0 (start/finish gantry / checkered line) and ends at finishStation
// (roadStation(5793) ~ 5194.8), after which the game wraps back to station 0.

export const ROUTE_LENGTH = 3550;
export const LAPS = 1;

// [name, stationStart, stationEnd, headingAfterK, adviceSpeedKmh, options]
// headingAfterK is dx/ds of the corridor centreline after the bend (right = +).
export const BENDS = [
  ["Plateau hairpin 1", 225, 281, 1.16, 38],
  ["Pine sweeper", 420, 495, 0.44, 75],
  ["Cliff hairpin 2", 615, 671, -1.2, 36],
  ["Cliff hairpin 3", 810, 866, 1.2, 38],
  ["Cable-car kink", 998, 1065, 0.56, 85],
  ["Valley hairpin 4", 1185, 1245, -1.24, 35],
  ["Valley hairpin 5", 1388, 1444, 1.16, 40],
  ["Long left", 1575, 1688, -0.52, 80],
  ["Rock hairpin 6", 1815, 1875, 1.28, 34],
  ["Rock hairpin 7", 2010, 2066, -1.16, 38],
  ["Lower sweeper", 2212, 2310, 0.4, 90],
  ["Final hairpin", 2415, 2471, -0.96, 42],
  ["Tlemcen straight", 2550, 2602, 0.0, 130, { exit: true }],
];

// high points [station, elevation] — gentle Lalla-like undulation
export const HIGH_POINTS = [
  [0, 118], [450, 112], [825, 96], [1200, 78], [1575, 60],
  [1950, 42], [2325, 28], [2700, 22], [3300, 22],
];

// open "park" zones: [stationStart, stationEnd, side(0=both), widthBeyondEdge]
export const GLADES = [
  [-150, 320, 0, 30],
  [320, 1125, 0, 15],
  [1125, 1950, 0, 17],
  [1950, 3300, 0, 20],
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
export const PIT = { a: -60, b: 200 };

export function routeSource() {
  const bends = BENDS.map(([name, a, b, k, speed, opt = {}]) => [a, b, k, speed, opt.exit ? 1 : 0]);
  return `    const routeLength = ${ROUTE_LENGTH};
    // ---------- Lalla (unfolded corridor) route data ----------
    const lallaBends = ${JSON.stringify(bends)};
    const routeBends = lallaBends.map((b) => [b[0], b[1], b[2]]);
    const bendSpeeds = lallaBends.map((b) => b[3]);
    const lallaKerbs = ${JSON.stringify(ZONES.kerbs)};
    const lallaGravels = ${JSON.stringify(ZONES.gravel)};
    const lallaGlades = ${JSON.stringify(GLADES)};
    const lallaPit = ${JSON.stringify(PIT)};
    function lallaRow(s) {
      let kl = 0, kr = 0, gl = 0, gr = 0;
      for (const [a, b, side, w] of lallaKerbs) {
        if (s <= a - 2 || s >= b + 2) continue;
        const v = w * smoothEdge(a - 2, a + 1.5, s) * (1 - smoothEdge(b - 1.5, b + 2, s));
        if (side <= 0) kl = max(kl, v);
        if (side >= 0) kr = max(kr, v);
      }
      for (const [a, b, side, w] of lallaGravels) {
        if (s <= a - 3 || s >= b + 3) continue;
        const v = w * smoothEdge(a - 3, a + 2, s) * (1 - smoothEdge(b - 2, b + 3, s));
        if (side <= 0) gl = max(gl, v);
        if (side >= 0) gr = max(gr, v);
      }
      return { kl, kr, gl, gr };
    }
    function lallaGladeWidth(s, side) {
      let w = 0;
      for (const [a, b, sd, width] of lallaGlades) {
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
      return lallaGladeWidth(s, side);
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
      for (let m = -112; m < routeLength + 120; m += 58) {
        list.push([roadStation(m), side, (list.length % 3 === 1) ? 1 : 0]);
        // denser floodlighting along the pit straight
        if (m > -70 && m < 200) list.push([roadStation(m + 22), -side, 0]);
        side = -side;
      }
      return list;
    })();
`;
}
