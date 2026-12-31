// Drift Park · Severny transform, applied directly to ../minus-34.html
// (NO RB22 reskin: the original winter BMW car, cockpit, HUD and engine stay).
// Exports applyDrift(html, { log }) -> html string.
// Every patch asserts a unique anchor so silent drift in minus-34.html fails loudly.
import { routeSource, ROUTE_LENGTH, LAPS } from "./drift-route.mjs";

// ------------------------------------------------------------------ evaluate the route source once (Node side)
function evalRoute() {
  const src = routeSource();
  const smoothEdge = (a, b, x) => {
    let f = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return f * f * (3 - 2 * f);
  };
  const fn = new Function(
    "endless", "rally", "max", "min", "abs", "sqrt", "tanh", "PI", "mix", "smoothEdge", "cos", "sin",
    src + "\nreturn { finishStation, worldEnd, roadX, roadSlope, roadElevation, roadLevel, roadStation, trackDistance, driftRow, driftGladeWidth, roadLamps, verges, routeTable };"
  );
  return fn(false, {}, Math.max, Math.min, Math.abs, Math.sqrt, Math.tanh, Math.PI, (a, b, t) => a + (b - a) * t, smoothEdge, Math.cos, Math.sin);
}
const R = evalRoute();
export const DRIFT_INFO = {
  routeLength: ROUTE_LENGTH,
  laps: LAPS,
  finishStation: R.finishStation,
  worldEnd: R.worldEnd,
  startX: R.roadX(0),
  finishX: R.roadX(R.finishStation),
  lampCount: R.roadLamps.length,
  finishSlope: R.roadSlope(R.finishStation),
  startSlope: R.roadSlope(0),
};

// ------------------------------------------------------------------ row writer
const WRITE_ROW = `      function writeRow(j, s, xyz2, relief2, profile2, base = 0) {
        const x0 = roadX2(s);
        const level = roadElevation(s), tilt2 = roadTilt(s);
        const mr = driftRow(s);
        const baseRow = j * 8;
        profile2[baseRow] = mr.kl;
        profile2[baseRow + 1] = mr.kr;
        profile2[baseRow + 2] = mr.gl;
        profile2[baseRow + 3] = mr.gr;
        for (let side = -1; side <= 1; side += 2) {
          const offset = side < 0 ? 33 : 77;
          const edge = halfWidth + 0.17 * noise(s * 0.126, offset) + 0.1 * noise(s * 0.61, offset) + 0.053 * noise(s * 2.7, offset) + widening(s, side);
          profile2[baseRow + (side > 0 ? 5 : 4)] = edge;
          profile2[baseRow + (side > 0 ? 7 : 6)] = gladeWidth(s, side);
          const kOn = side < 0 ? mr.kl : mr.kr;
          const low = side === -1 ? 0 : cols - 1 >> 1, end = side === -1 ? cols - 1 >> 1 : cols;
          for (let i = low; i < end; i++) {
            const id = j * cols + i, x = xs[i], r = Math.abs(x), wx = x0 + x;
            const d = r - edge;
            let y;
            if (d <= 0) {
              // dry drift-park tarmac: coarse aggregate, a gentle crown, no ruts
              const grain = noise(x * 1.7, s * 0.63), fine = noise(x * 5.3, s * 2.37);
              y = 0.008 + 0.005 * grain + 0.003 * fine - 0.006 * (r / edge) * (r / edge);
              if (kOn > 0.01) {
                const up = ramp(-1.08, -0.82, d), down = 1 - ramp(0.16, 0.46, d);
                y += 0.052 * kOn * up * down;
              }
            } else {
              // dry grass shoulder, then rolling parkland / forest edge
              const lip = 0.052 * kOn * (1 - ramp(0.16, 0.46, d));
              const g = mix(0.008, 0.030, ramp(0, 0.5, d)) + 0.30 * ramp(0.2, 5.4, d);
              const roll = noise(wx * 0.37, s * 0.31) * 0.035 * ramp(0.7, 3.2, d);
              const park = ramp(10, 65, r) * (0.42 + 1.05 * noise(wx * 0.042, s * 0.039));
              y = g + roll + park + lip;
            }
            relief2[id] = y;
            xyz2[id * 3] = wx;
            xyz2[id * 3 + 1] = level + tilt2 * reach[i] + y;
            xyz2[id * 3 + 2] = base - s;
          }
        }
        return x0;
      }`;

// ------------------------------------------------------------------ dry tarmac fragment shader (GLSL)
// `${WORLD_LIGHT}` is deliberately escaped: it must be interpolated by the engine when the
// material is created, not here.  Everything else is resolved at patch time.
const FIN = R.finishStation.toFixed(3);
const DRY_FRAG_BODY = `
    uniform sampler2D snowGrain;
    varying vec3 vSnowPosition, vSnowNormal;
    varying vec4 vRoadData;
    varying vec2 vWear;
    varying float vGlade;
    varying float beamTransmission;
    \${WORLD_LIGHT}
    float dryBand(float a,float b,float x,float f){return smoothstep(a-f,a+f,x)*(1.-smoothstep(b-f,b+f,x));}
    void main(){
      vec3 P=vSnowPosition;
      vec3 N=normalize(vSnowNormal);
      float x=vRoadData.x,d=vRoadData.y,s=-P.z;
      float kl=vRoadData.z,kr=vRoadData.w,gl=vWear.x,gr=vWear.y;
      float sideK=x<0.?kl:kr,grav=x<0.?gl:gr;
      float r=abs(x);
      // compact pass for the rear capture (fogLimit < 50)
      if(fogLimit<50.){
        float tf=1.-smoothstep(-.05,.03,d);
        float kerbR=smoothstep(-1.14,-.84,d)*(1.-smoothstep(.12,.46,d))*smoothstep(.25,.75,sideK);
        float gravR=smoothstep(0.,.07,d)*smoothstep(.30,.72,grav);
        vec3 b=mix(vec3(.032,.052,.022)+vec3(.012,.010,0.)*step(.5,grav),vec3(.062,.060,.058),tf);
        b=mix(b,vec3(.50,.045,.032),kerbR);
        b=mix(b,vec3(.17,.145,.115),gravR);
        b=mix(b,vec3(.55,.56,.58)*.85,dryBand(-.48,-.12,d,.02)*tf*(1.-kerbR));
        vec3 lit=winterLight(P,N)*b;
        gl_FragColor=vec4(winterFog(lit,P),1.);
        #include <colorspace_fragment>
        return;
      }
      float fw=max(.006,fwidth(d));
      vec4 big=texture2D(snowGrain,P.xz*.043+vec2(.17,.63))-.5;
      vec4 mid=texture2D(snowGrain,P.xz*.19+vec2(.41,.27))-.5;
      vec4 fine=texture2D(snowGrain,P.xz*1.37+vec2(.07,.51))-.5;
      vec4 micro=texture2D(snowGrain,P.xz*5.9+vec2(.33,.19))-.5;
      vec4 farN=texture2D(snowGrain,P.xz*.0105+vec2(.61,.23))-.5;
      // ---------------- surface masks
      float tarmac=1.-smoothstep(-fw,fw,d);
      float kerbMask=smoothstep(-1.14,-.84,d)*(1.-smoothstep(.12,.46,d))*smoothstep(.25,.75,sideK);
      float gravelMask=smoothstep(0.,.07,d)*smoothstep(.30,.72,grav);
      float grassMask=(1.-tarmac)*(1.-gravelMask)*(1.-kerbMask);
      float lineMask=dryBand(-.48,-.12,d,.025)*tarmac*(1.-smoothstep(.35,.8,sideK));
      // start / finish chequered bands (station 0 and the wrap station ${FIN})
      float slA=s,slB=s-${FIN};
      float bandA=1.-smoothstep(.40,.46,abs(slA)),bandB=1.-smoothstep(.40,.46,abs(slB));
      float startBand=max(bandA,bandB);
      float sl=bandA>=bandB?slA:slB;
      float checker=mod(floor((x+13.)/.46)+floor((sl+.46)/.46),2.);
      // wide drift-line rubber and exposed aggregate
      float tr=(r-1.55)/.80;
      float track=exp(-tr*tr);
      float rubber=smoothstep(-.12,.30,mid.b+big.b*.7)*track;
      float agg=smoothstep(-.02,.28,fine.b*.7+micro.b*.6+mid.b*.15);
      // ---------------- colours
      vec3 asphalt=vec3(.075,.073,.070);
      asphalt*=.80+.42*(big.b+.5)+.26*(mid.b+.5);
      asphalt+=vec3(.010,.011,.012)*rubber;
      asphalt+=vec3(.040,.038,.036)*agg;
      float crack=dryBand(-.055,-.022,mid.r+fine.r*.55,.012)*smoothstep(-.1,.25,big.b);
      asphalt*=1.-.45*crack;
      // red / white kerbs, 2.4 m stripes
      float stripe=mod(floor(s/2.4+(x<0.?0.:.5)),2.);
      vec3 kerbCol=mix(vec3(.46,.032,.022),vec3(.62,.63,.62),stripe);
      kerbCol*=.80+.26*(fine.b+.5)+.12*(micro.b+.5);
      kerbCol=mix(kerbCol,vec3(.24,.20,.17),smoothstep(.06,.30,mid.a+.15)*.38);
      // dry gravel and grass
      vec3 gravelCol=mix(vec3(.16,.14,.11),vec3(.34,.30,.24),clamp(micro.b+.5,0.,1.));
      gravelCol*=.70+.40*(fine.b+.5);
      float blade=clamp(fine.b*.5+micro.b*.5+.5,0.,1.);
      vec3 grassCol=mix(vec3(.028,.070,.020),vec3(.075,.150,.042),blade);
      grassCol*=.72+.42*(big.b+.5);
      grassCol=mix(grassCol,vec3(.12,.10,.045),smoothstep(.02,.28,mid.b)*.38*smoothstep(9.,32.,d));
      vec3 base=asphalt*tarmac;
      base=mix(base,kerbCol,kerbMask);
      base=mix(base,gravelCol,gravelMask);
      base=mix(base,grassCol,grassMask);
      base=mix(base,vec3(.62,.63,.62)*(.70+.30*agg),lineMask);
      base=mix(base,mix(vec3(.012,.013,.015),vec3(.68,.69,.70),checker),startBand*tarmac*(1.-kerbMask));
      // ---------------- dry bump (coarse aggregate)
      float rough=clamp(.65+.35*(1.-agg),0.,1.);
      float bump=.05+.12*rough;
      vec3 n=normalize(N+vec3((fine.r+micro.r*.55)*bump+(mid.r+big.r*.5)*.06,0.,(fine.g+micro.g*.55)*bump+(mid.g+big.g*.5)*.06));
      float gloss=clamp(.10+.14*agg,.04,.26)*tarmac;
      gloss=clamp(gloss+.05*kerbMask+.02*gravelMask+.04*grassMask,0.,.6);
      // ---------------- lighting
      vec3 V=normalize(cameraPosition-P);
      float NdotV=max(dot(n,V),0.);
      vec3 lit=winterIncident(P,n,beamTransmission,.055)*base;
      // soft sky ambient
      lit+=base*vec3(.12,.14,.17);
      float fres=clamp(.03+.97*pow(1.-NdotV,5.),0.,1.);
      // sun glint on dry aggregate
      vec3 sunDir=normalize(vec3(-.42,.66,-.62));
      vec3 h=normalize(V+sunDir);
      float spec=pow(clamp(dot(n,h),0.,1.),mix(12.,90.,gloss))*gloss*.6;
      lit+=vec3(1.30,1.20,1.05)*spec*max(dot(n,sunDir),0.)*2.2;
      lit+=base*fres*.10;
      gl_FragColor=vec4(winterFog(lit,P),1.);
      #include <colorspace_fragment>
    }`;

const DRESS_CALL =
  `    const roadSurface = updRoad.surface;\n` +
  `    if (typeof window.__driftDress === "function") window.__driftDress({ worldEnd, T, scene: world, roadX, roadLevel, roadAt, roadSurface, roadSlope, roadTilt, trackDistance, roadStation, routeLength, finishStation, driftRow, driftGladeWidth, driftGlades, driftBends, driftKerbs, driftGravels, driftPit, lightUniforms, WORLD_LIGHT });\n`;

const DRIFT_BLOCK = `      const drift = window.__driftState = { lap: 1, laps: ${LAPS}, free: !!window.__driftFreeWanted, lapStart: 0, last: null, best: null, state: "", progress: 0, score: 0, angle: 0, driftTime: 0, maxAngle: 0, _t: 0 };
      const driftWrapDx = roadX(0) - roadX(finishStation);
      function driftCarry() {
        const lt = car.t - drift.lapStart;
        drift.last = lt;
        if (!drift.best || lt < drift.best) drift.best = lt;
        if (!drift.free && drift.lap >= drift.laps) {
          drift.state = "final";
          drift.progress = 1;
          window.__driftHud?.flash(drift.lap, drift.laps, lt, true, false);
          finish();
          return;
        }
        car.s -= finishStation;
        car.x += driftWrapDx;
        car.distance = trackDistance(car.s);
        for (const tr of tracker) {
          if (tr.s !== undefined) tr.s -= finishStation;
          if (tr.x !== undefined) tr.x += driftWrapDx;
          if (tr.distance !== undefined) tr.distance = trackDistance(max(0, tr.s));
        }
        drift.lap += 1;
        drift.lapStart = car.t;
        drift.progress = 0;
        window.__driftHud?.flash(drift.lap, drift.laps, lt, false, drift.free);
      }
      window.__driftClock = () => {
        const t = car.t;
        const dt = max(0, min(0.12, t - (drift._t || t)));
        drift._t = t;
        const spd = car.speed * 3.6;
        const ang = abs(car.beta) * 180 / PI;
        drift.angle = ang;
        if (mode === "run" && !car.crashing && ang > 10 && spd > 22) {
          const mult = 1 + min(2.5, max(0, ang - 10) / 28 + max(0, spd - 40) / 170);
          drift.score += dt * (ang - 8) * mult * (0.6 + spd / 110);
          drift.driftTime += dt;
          if (ang > drift.maxAngle) drift.maxAngle = ang;
        }
        return {
          show: mode === "run" && showHUD && !car.crashing,
          lap: drift.lap,
          laps: drift.laps,
          free: drift.free,
          cur: max(0, car.t - drift.lapStart),
          last: drift.last,
          best: drift.best,
          total: car.t,
          progress: driveClamp(car.distance / routeLength, 0, 1),
          state: drift.state,
          score: drift.score,
          angle: ang,
          speed: spd,
          driftTime: drift.driftTime,
          maxAngle: drift.maxAngle
        };
      };
      window.__driftHud?.create();
`;

const MENU_CSS =
  "<style id=\"drift-base-css\">" +
  ".fireMenu #fireSprint{display:none!important}" +
  ".fireMenu.pickingTrack #intro #chooseMode{grid-template-columns:minmax(0,1fr)}" +
  ".fireMenu.pickingTrack #intro #chooseMode:after{display:none}" +
  ".fireMenu #backTracks{left:calc(50% - 8px);transform:translateX(-100%)}" +
  ".fireMenu #driftFree{position:absolute;bottom:17vh;left:calc(50% + 8px);z-index:2;" +
  "background:#124a5ecc;border:1px solid #ffb43a80;color:#f7f2e8;display:inline-flex;align-items:center;padding:0 17px;gap:10px;height:44px;" +
  "font-size:14px;letter-spacing:.02em;backdrop-filter:blur(8px);border-radius:8px}" +
  ".fireMenu #driftFree svg{width:24px;height:24px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}" +
  ".fireMenu #driftFree:is(:hover,:focus-visible){background:#1b6a86ee;border-color:#ffcf8a}" +
  ".fireMenu #driftFree[hidden]{display:none!important}" +
  "@media(max-height:500px){.fireMenu #driftFree{font-size:13px}}" +
  // The north/home title draws a painted "-34°" SVG via ::before: show the real heading text instead.
  "html body.fireMenu.north.home #intro h1[dir]{color:#fffefa!important;text-shadow:0 2px 17px #000b!important}" +
  "html body.fireMenu.north.home #intro h1[dir]::before{display:none!important}" +
  "</style>\n";

export function applyDrift(htmlInput, { log = true } = {}) {
  let html = htmlInput.replace(/\r\n/g, "\n");
  const note = (name) => { if (log) console.log("drift patched", name, html.length); };

  function expectCount(name, find, expected) {
    let n = 0, i = 0;
    while ((i = html.indexOf(find, i)) >= 0) { n++; i += find.length; }
    if (n !== expected) throw new Error("drift patch " + name + ": expected " + expected + " occurrence(s), found " + n + " :: " + JSON.stringify(find.slice(0, 100)));
  }
  function replaceOnce(name, find, replace) {
    expectCount(name, find, 1);
    html = html.replace(find, () => replace);
    note(name);
  }
  function replaceAll(name, find, replace, expected) {
    expectCount(name, find, expected);
    html = html.split(find).join(replace);
    note(name);
  }
  function replaceSpan(name, startMarker, endMarker, replacement) {
    expectCount(name + " (start)", startMarker, 1);
    const a = html.indexOf(startMarker);
    const b = html.indexOf(endMarker, a + startMarker.length);
    if (b < 0) throw new Error("drift patch " + name + ": end anchor not found after start");
    html = html.slice(0, a) + replacement + html.slice(b);
    note(name);
  }
  // The older (non-winter) engine earlier in the file shares some road/physics code.
  // Winter-scoped anchors therefore patch the LAST occurrence (the winter engine is last).
  function replaceWinter(name, find, replace) {
    let n = 0, i = 0, last = -1;
    while ((i = html.indexOf(find, i)) >= 0) { n++; last = i; i += find.length; }
    if (n !== 1 && n !== 2) throw new Error("drift patch " + name + ": expected 1 or 2 occurrence(s), found " + n + " :: " + JSON.stringify(find.slice(0, 100)));
    html = html.slice(0, last) + replace + html.slice(last + find.length);
    note(name + " x" + n);
  }

  const KM = (ROUTE_LENGTH / 1000).toFixed(2).replace(".", ",");
  const KM_DOT = (ROUTE_LENGTH / 1000).toFixed(2);

  // ------------------------------------------------------------------ (l) title / menu text
  {
    const m = html.match(/<title>[^<]*<\/title>/);
    if (!m) throw new Error("drift title not found");
    html = html.replace(m[0], "<title>Drift Park · Severny · 3 laps</title>");
    note("title");
  }
  replaceOnce("apple title", '<meta name="apple-mobile-web-app-title" content="−34°">', '<meta name="apple-mobile-web-app-title" content="Drift">');
  replaceOnce("document.title", "   document.title='−34° · '+tr('Ралли и спринт')+' · v119 · Pioneer';", "   document.title='Drift Park · Severny · 3 laps';");
  replaceAll("h1 text", '<h1 dir="ltr">−34°</h1>', '<h1 dir="ltr">DRIFT</h1>', 1);
  replaceOnce("chooseSprint static", "Спринт · 2,28 км</button>", `Дрифт · ${KM} км</button>`);
  replaceOnce("pause tag", '<div id="pauseMode" class="tag">−34° &nbsp; / &nbsp; 2,28 км</div>', `<div id="pauseMode" class="tag">Drift Park · Severny &nbsp; / &nbsp; ${KM} км</div>`);
  replaceAll("intro title var", 'title.textContent = "\\u221234\\xB0";', 'title.textContent = "DRIFT";', 2);
  replaceAll("chooseSprint label",
    'get("chooseSprint").innerHTML = symbol("M22 7 42 27 22 47 M42 7 62 27 42 47 M62 7 82 27 62 47") + "<span>\\u0421\\u043F\\u0440\\u0438\\u043D\\u0442</span>";',
    'get("chooseSprint").innerHTML = symbol("M22 7 42 27 22 47 M42 7 62 27 42 47 M62 7 82 27 62 47") + "<span>\\u0414\\u0440\\u0438\\u0444\\u0442</span>";', 2);
  replaceOnce("track winterSprint",
    '["winterSprint", "\\u0417\\u0438\\u043C\\u043D\\u044F\\u044F \\u043D\\u043E\\u0447\\u044C", 2.5, "M48 4v46M41 10l7 6 7-6M41 44l7-6 7 6M28 15.5l40 23M30 25l8-4.5-1-9M59 42.5l-1-9 8-4.5M28 38.5l40-23M30 29l8 4.5-1 9M59 11.5l-1 9 8 4.5"]',
    `["winterSprint", "Drift Park · Severny", ${KM_DOT}, "M16 28C16 14 26 8 42 8s28 8 28 20-10 20-26 20-26-4-26-12 8-10 20-10 22 2 22 8-8 10-18 8"]`);
  replaceOnce("winterSprint size label",
    '            get("winterSprint").querySelector("small").textContent = unitText(2.5, "\\u043A\\u043C");\n',
    `            get("winterSprint").querySelector("small").textContent = unitText(${KM_DOT}, "\\u043A\\u043C");\n`);
  // Track picker: add a compact "Free drift" session under the 3-lap track.
  replaceOnce("showTracks ids",
    '        for (const id of ["winterSprint", "fireSprint", "backTracks"]) get(id).hidden = !show;\n',
    '        for (const id of ["winterSprint", "fireSprint", "backTracks", "driftFree"]) get(id).hidden = !show;\n');
  replaceOnce("free drift button",
    '          get("intro").append(back);\n' +
    '          get("chooseSprint").setAttribute("aria-expanded", "false");\n' +
    '          get("chooseSprint").setAttribute("aria-controls", "winterSprint fireSprint");\n' +
    '          click("winterSprint", () => openWinter(false));\n',
    '          get("intro").append(back);\n' +
    '          const driftFree = document.createElement("button");\n' +
    '          driftFree.id = "driftFree";\n' +
    '          driftFree.type = "button";\n' +
    '          driftFree.hidden = true;\n' +
    '          driftFree.innerHTML = symbol("M16 28C16 14 26 8 42 8s28 8 28 20-10 20-26 20-26-4-26-12 8-10 20-10 22 2 22 8-8 10-18 8") + "<span>Free drift</span>";\n' +
    '          get("intro").append(driftFree);\n' +
    '          get("chooseSprint").setAttribute("aria-expanded", "false");\n' +
    '          get("chooseSprint").setAttribute("aria-controls", "winterSprint fireSprint driftFree");\n' +
    '          click("winterSprint", () => { window.__driftFreeWanted = false; openWinter(false); });\n' +
    '          click("driftFree", () => { window.__driftFreeWanted = true; openWinter(false); });\n');
  replaceAll("sign text", 'brush.fillText("\\u221234\\xB0", 0, 47.55, 32.2);', 'brush.fillText("DRIFT", 0, 47.55, 32.2);', 2);
  replaceOnce("wheel panel title", '<div class="swTop"><b>\\u221234\\xB0</b>', '<div class="swTop"><b>DRIFT</b>');
  replaceOnce("menu css", "</head>", MENU_CSS + "</head>");

  // ------------------------------------------------------------------ (a) route block
  replaceSpan("route block",
    "    const routeLength = 2500;\n",
    "    const driveMass = 1445, frontDist = 1.35, rearDist = 1.411, driveWB = frontDist + rearDist;\n",
    routeSource());
  // wider drift tarmac (engine default 4.86 m half-width -> 9.72 m road; 6.9 -> ~13.8 m)
  replaceWinter("wide road halfWidth", "      const halfWidth = 4.86;\n", "      const halfWidth = 6.9;\n");

  // ------------------------------------------------------------------ (b) road row writer + surface sample
  {
    const startMarker = "      function writeRow(j, s, xyz2, relief2, profile2, base = 0) {\n";
    const endMarker = "      for (let j = 0; j < rows; j++) writeRow(j, start + j / steps, xyz, relief, profile);\n";
    expectCount("writeRow start", startMarker, 1);
    const a = html.indexOf(startMarker);
    const b = html.indexOf(endMarker, a);
    if (b < 0) throw new Error("drift patch writeRow: end anchor not found");
    html = html.slice(0, a) + WRITE_ROW + "\n" + html.slice(b);
    note("writeRow");
  }
  replaceOnce("sample rut",
    "        const a = profile2[n] + v * (profile2[n + 8] - profile2[n]);\n" +
    "        const b = profile2[n + 1] + v * (profile2[n + 9] - profile2[n + 1]);\n" +
    "        const d = profile2[n + 2] + v * (profile2[n + 10] - profile2[n + 2]);\n" +
    "        const rut = bell2((Math.abs(x - a) - 0.783) / 0.18) + 0.57 * bell2((Math.abs(x - b) - 0.803) / 0.215) + 0.5 * bell2((Math.abs(x - d) - 0.764) / 0.221);\n",
    "        const rut = bell2((Math.abs(x) - 0.82) / 0.30);\n");

  // ------------------------------------------------------------------ (c) dry tarmac fragment shader
  {
    // The same road builder exists in the older (non-winter) engine as well: the
    // winter copy is the one right before the unique "Powder, ice and wheel ruts" material.
    const startMarker = '      const fragmentShader = `\n    ${lastLantern ? "uniform vec4 lanternArc;" : ""}\n';
    const endMarker = '      const materialName = "Powder, ice and wheel ruts";\n';
    expectCount("road fragment shader", startMarker, 2);
    expectCount("road fragment shader end", endMarker, 1);
    const end = html.indexOf(endMarker);
    const a = html.lastIndexOf(startMarker, end);
    if (a < 0) throw new Error("drift patch road fragment shader: winter copy not found");
    if (a > end) throw new Error("drift patch road fragment shader: unexpected order");
    html = html.slice(0, a) + "      const fragmentShader = `" + DRY_FRAG_BODY + "`;\n" + html.slice(end);
    note("road fragment shader");
  }

  // ------------------------------------------------------------------ (d) drift physics (dry, RWD)
  replaceWinter("mu drift",
    "        const mu = (0.583 + 0.026 * rut + 0.019 * sin(ws * 0.131) + 9e-3 * sin(ws * 0.333 + off) - 0.157 * loose) * (front ? 1 : 1.034);\n",
    "        const mu = (1.02 + 0.02 * rut - 0.72 * loose) * (front ? 1.05 : 0.94);\n");
  replaceWinter("brake demand",
    "        const brakeDemand = c.brake * (front ? 0.32 : 0.18) * mass * 7.7;\n",
    "        const brakeDemand = c.brake * (front ? 0.32 : 0.18) * mass * 11.5;\n");
  replaceWinter("tyre stiffness",
    "        const flex = Math.tanh(angle * (front ? 14 * (1 + 0.066 * set + 0.048 * offGas) : 15.5 * (1 + 0.05 * offGas))) * (1 - 0.15 * smoothEdge(0.135, 0.51, abs(angle)));\n",
    "        const flex = Math.tanh(angle * (front ? 17 * (1 + 0.066 * set + 0.048 * offGas) : 15.2 * (1 + 0.05 * offGas))) * (1 - 0.15 * smoothEdge(0.135, 0.51, abs(angle)));\n");
  replaceWinter("surfaceDrag dry",
    "        const surfaceDrag = (0.014 + 0.047 * loose + (0.025 + 0.075 * smoothEdge(4, 17, spd)) * deep) * fz;\n",
    "        const surfaceDrag = (0.012 + 0.10 * loose + (0.025 + 0.09 * smoothEdge(4, 17, spd)) * deep) * fz;\n");
  replaceWinter("yaw damping",
    "      M -= c.yawRate * (470 + 1700 * sat(abs(c.beta) * 2.5) + max(0, 4 - spd) * 375);\n",
    "      M -= c.yawRate * (300 + 1000 * sat(abs(c.beta) * 2.5) + max(0, 4 - spd) * 375);\n");
  replaceWinter("aero drag",
    "      F -= 0.448 * c.u * abs(c.u);\n      L -= 0.84 * c.v * abs(c.v);\n",
    "      F -= 0.40 * c.u * abs(c.u);\n      L -= 0.46 * c.v * abs(c.v);\n");
  replaceWinter("steering lock",
    "      const low = smoothEdge(0.5, 7, spd), maxLock = 0.066 + 0.497 / (1 + 0.012 * spd * spd);\n",
    "      const low = smoothEdge(0.5, 7, spd), maxLock = 0.085 + 0.56 / (1 + 0.008 * spd * spd);\n");
  replaceWinter("rack speed",
    "      const rackSpeed = 1.72 + 1.08 * recovery + manualCatch * (0.42 + 0.76 * sustainedCatch);\n",
    "      const rackSpeed = 2.6 + 1.1 * recovery + manualCatch * (0.42 + 0.76 * sustainedCatch);\n");
  replaceWinter("handbrake lock",
    "        const lock = -0.78 * cap / max(1.7, Math.hypot(lat, long));\n",
    "        const lock = -1.22 * cap / max(1.7, Math.hypot(lat, long));\n");
  // 5-speed box toward 190 km/h (same gear count as the winter BMW, longer legs)
  replaceWinter("gear ratios",
    "    const gearRatios = [0, 11.45, 7.36, 5.09, 3.98, 3.1];\n    const topSpeedKmh = 150;\n    const upshiftRpm = [0, 5300, 5300, 5300, 4750];\n",
    "    const gearRatios = [0, 9.2, 6.0, 4.2, 3.25, 2.55];\n    const topSpeedKmh = 190;\n    const upshiftRpm = [0, 5300, 5300, 5300, 4750];\n");
  replaceWinter("engine torque",
    "      const torque = 195 + 43 * bell(c.rpm, 3900, 1880) - 36 * smoothEdge(5450, 6500, c.rpm);\n",
    "      const torque = 340 + 72 * bell(c.rpm, 4100, 2200) - 40 * smoothEdge(5400, 6400, c.rpm);\n");
  replaceWinter("drive cap",
    "      const drive = (reverse ? -1 : 1) * min(5500, torque * ratio * 0.89 / 0.318)",
    "      const drive = (reverse ? -1 : 1) * min(9500, torque * ratio * 0.89 / 0.318)");

  // ------------------------------------------------------------------ (e) no precipitation (dry)
  replaceWinter("rain alpha off", "    alpha=.46*smoothstep(.0,.6,q.y-ground)*(1.-smoothstep(27.,48.,length(q-car)))*clear;\n", "    alpha=0.;\n");
  replaceWinter("rain streak alpha off", "   alpha*=clamp(radius/(radius+len)*2.1,.16,1.)*smoothstep(.55,1.42,-v.z);\n", "   alpha=0.;\n");
  // clean, dry glass: disable the winter film, wiper marks, water beads and frost grit
  replaceWinter("clean glass",
    "   }else{\n" +
    "     float wet=dir.x<0.?sideWet.x:sideWet.y;\n" +
    "     drops=glassGrain(glass,46.,.019+.106*wet)+glassGrain(glass,137.,.056+.212*wet);\n" +
    "   }\n",
    "   }else{\n" +
    "     float wet=dir.x<0.?sideWet.x:sideWet.y;\n" +
    "     drops=glassGrain(glass,46.,.019+.106*wet)+glassGrain(glass,137.,.056+.212*wet);\n" +
    "   }\n" +
    "   state=vec4(0.);marks=vec4(0.);slope=vec2(0.);drops=vec3(0.);grit=0.;\n");

  // ------------------------------------------------------------------ (f) clear afternoon sun, blue sky, light haze
  replaceWinter("sun + ambient",
    " vec3 light=head*vec3(1.,.84,.706);\n",
    " vec3 light=head*vec3(.05,.045,.038);\n" +
    " vec3 sunDir=normalize(vec3(-.42,.66,-.62));\n" +
    " light+=vec3(1.32,1.22,1.06)*max(dot(n,sunDir),0.)*(1.-.5*air);\n" +
    " light+=mix(vec3(.13,.11,.08),vec3(.28,.34,.44),clamp(n.y*.5+.5,0.,1.));\n");
  replaceWinter("lamp dim",
    "   float k=(.35+.65*cone)*vis*60./(rad+5.)*(1.-smoothstep(230.,1250.,rad));\n",
    "   float k=(.35+.65*cone)*vis*60./(rad+5.)*(1.-smoothstep(230.,1250.,rad))*.05;\n");
  replaceWinter("fog clear",
    "  return exp(-meters*(.014+.005*skyGlow+.000053*meters))*\n",
    "  return exp(-meters*(.0014+.00025*skyGlow+.000008*meters))*\n");
  replaceWinter("fog haze",
    " vec3 haze=vec3(.028,.026,.023)*pow(scatter,34.)*(1.-exp(-len*.044));\n",
    " vec3 haze=vec3(.10,.09,.07)*pow(scatter,48.)*(1.-exp(-len*.004));\n");
  replaceWinter("fog air",
    " vec3 air=vec3(.00020,.00029,.00044)+clearing*low*vec3(.00155,.00185,.00215);\n",
    " vec3 air=vec3(.34,.47,.68)+clearing*low*vec3(.03,.035,.04);\n");
  replaceWinter("lamp mist off", " for(int i=0;i<6;i++)haze+=fogAtLamp(i,r,len);\n", " for(int i=0;i<6;i++)haze+=vec3(0.);\n");
  replaceWinter("sky background", "      world.background = skyBase.setRGB(0.035 + 0.104 * sky, 0.044 + 0.106 * sky, 0.061 + 0.109 * sky);\n",
    "      world.background = skyBase.setRGB(0.33 + 0.20 * sky, 0.50 + 0.16 * sky, 0.76 + 0.10 * sky);\n");

  // ------------------------------------------------------------------ (g) dry sunlit trees (no snow load)
  replaceWinter("bark snow (older copy)",
    "          float snowCover = smoothstep(.54,.91,n.y + .44*(base.g-.37));\n" +
    "          base*=vec3(.82,.66,.55);\n",
    "          base*=vec3(.62,.66,.55)*(.86+.28*smoothstep(.3,.9,n.y));\n");
  replaceWinter("bark snow (winter)",
    "          float snowCover = smoothstep(.54,.91,n.y + .44*(base.g-.37));\n" +
    "          base=mix(base,vec3(.85,.87,.9),snowCover);\n",
    "          base*=vec3(.62,.66,.55)*(.86+.28*smoothstep(.3,.9,n.y));\n");
  replaceWinter("bough snow",
    "          vec3 base=sampleTree.rgb/max(.001,sampleTree.a);\n" +
    "          n=normalize(n+vec3(0.,max(.0,base.g-.27)*.62,0.));\n",
    "          vec3 base=sampleTree.rgb/max(.001,sampleTree.a);\n" +
    "          float frost=smoothstep(.17,.42,min(base.r,base.g))*smoothstep(.10,.34,base.b);\n" +
    "          base=mix(base,vec3(.045,.085,.035),frost*.93);\n" +
    "          base*=vec3(.92,1.02,.78);\n" +
    "          n=normalize(n+vec3(0.,max(.0,base.g-.27)*.62,0.));\n");

  // ------------------------------------------------------------------ (g2) look into the drift
  replaceWinter("look into bend",
    "      c.look = respond(c.look, (-0.37 * driveClamp(c.beta, -0.39, 0.39) - 0.11 * c.yawRate) * smoothEdge(2, 10, c.u), 7.8, h2);\n",
    "      c.look = respond(c.look, (-0.55 * driveClamp(c.beta, -0.39, 0.39) - 0.16 * c.yawRate) * smoothEdge(2, 10, c.u), 7.8, h2);\n");

  // ------------------------------------------------------------------ (h)/(i) fixtures + drift park dressing
  replaceWinter("wire poles",
    "      let previous = null;\n      for (let s = -86; s < worldEnd - 12; s += 36) {\n",
    "      let previous = null;\n      for (let s = 0; s < 0; s += 36) {\n");
  replaceWinter("marker wire poles",
    "        for (const [s] of roadLamps) poles.push(trackDistance(s));\n        for (let s = -86; s < worldEnd - 12; s += 36) poles.push(trackDistance(s));\n",
    "        for (const [s] of roadLamps) poles.push(trackDistance(s));\n        for (let s = 0; s < 0; s += 36) poles.push(trackDistance(s));\n");
  replaceWinter("finish flags", "    if (!endless) finishFlags();\n", "    if (!endless && false) finishFlags();\n");
  replaceWinter("drift dress", "    const roadSurface = updRoad.surface;\n", DRESS_CALL);

  // ------------------------------------------------------------------ (j)/(k) laps, HUD, online off
  replaceWinter("lap wrap",
    "        if (!endless && car.distance >= routeLength && !car.crashing) finish();\n",
    "        if (!endless && car.distance >= routeLength && !car.crashing) driftCarry();\n");
  replaceWinter("sprint guide/splits stubs",
    "      const sprintGuide = endless ? null : createSprintGuide(get);\n" +
    "      const sprintSplits = endless ? null : createSprintSplits(get);\n",
    "      const sprintGuide = () => {};\n" +
    "      const sprintSplits = { reset() {}, paint() {}, cross() {}, finish() {} };\n");
  replaceWinter("drift state block",
    "        o.nextGear = c.nextGear;\n      };\n",
    "        o.nextGear = c.nextGear;\n      };\n" + DRIFT_BLOCK);
  replaceWinter("restart reset",
    "        lastNote = -1;\n        practice = false;\n",
    "        lastNote = -1;\n        practice = false;\n" +
    "        if (window.__driftState) {\n" +
    "          const ds = window.__driftState;\n" +
    "          ds.lap = 1; ds.laps = " + LAPS + "; ds.lapStart = 0; ds.last = null; ds.best = null; ds.state = \"\"; ds.progress = 0;\n" +
    "          ds.score = 0; ds.angle = 0; ds.driftTime = 0; ds.maxAngle = 0; ds._t = 0;\n" +
    "        }\n");
  replaceWinter("online start",
    '            if (!exportingMovie && (endless || !practice)) rankedRun = onlineBoard.start(endless ? "rally" : "sprint");\n',
    '            if (!exportingMovie && endless) rankedRun = onlineBoard.start("rally");\n');
  replaceWinter("online active",
    '            onlineBoard.active(now, endless ? "rally" : "sprint");\n',
    '            if (endless) onlineBoard.active(now, "rally");\n');

  return html;
}
