// Monza golden-hour transform, applied on top of the RB22 reskin output.
// Exports applyMonza(html, { log }) -> html string.
// Every patch asserts a unique anchor so silent drift in minus-34.html fails loudly.
import { routeSource, ROUTE_LENGTH, LAPS } from "./monza-route.mjs";

// ------------------------------------------------------------------ evaluate the route source once (Node side)
function evalRoute() {
  const src = routeSource();
  const smoothEdge = (a, b, x) => {
    let f = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return f * f * (3 - 2 * f);
  };
  const fn = new Function(
    "endless", "rally", "max", "min", "abs", "sqrt", "tanh", "PI", "mix", "smoothEdge", "cos", "sin",
    src + "\nreturn { finishStation, worldEnd, roadX, roadSlope, roadElevation, roadLevel, roadStation, trackDistance, monzaRow, monzaGladeWidth, roadLamps, verges, routeTable };"
  );
  return fn(false, {}, Math.max, Math.min, Math.abs, Math.sqrt, Math.tanh, Math.PI, (a, b, t) => a + (b - a) * t, smoothEdge, Math.cos, Math.sin);
}
const R = evalRoute();
export const MONZA_INFO = {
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

// ------------------------------------------------------------------ textures / row writer
const WRITE_ROW = `      function writeRow(j, s, xyz2, relief2, profile2, base = 0) {
        const x0 = roadX2(s);
        const level = roadElevation(s), tilt2 = roadTilt(s);
        const mr = monzaRow(s);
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
              // flat rain-soaked tarmac: fine aggregate, a gentle crown and worn wheel ruts
              const grain = noise(x * 1.7, s * 0.63), fine = noise(x * 5.3, s * 2.37);
              y = 0.008 + 0.005 * grain + 0.003 * fine - 0.006 * (r / edge) * (r / edge);
              if (kOn > 0.01) {
                const up = ramp(-1.08, -0.82, d), down = 1 - ramp(0.16, 0.46, d);
                y += 0.052 * kOn * up * down;
              }
              y -= 0.007 * bell2((r - 0.82) / 0.36) * (0.55 + 0.45 * noise(wx * 0.33, s * 0.21));
            } else {
              // dry grass shoulder, then rolling parkland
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
      // compact wet mirror pass for the rear capture (fogLimit < 50)
      if(fogLimit<50.){
        float tf=1.-smoothstep(-.05,.03,d);
        float kerbR=smoothstep(-1.14,-.84,d)*(1.-smoothstep(.12,.46,d))*smoothstep(.25,.75,sideK);
        float gravR=smoothstep(0.,.07,d)*smoothstep(.30,.72,grav);
        vec3 b=mix(vec3(.030,.052,.020)+vec3(.012,.010,0.)*step(.5,grav),vec3(.058,.055,.052),tf);
        b=mix(b,vec3(.52,.045,.032),kerbR);
        b=mix(b,vec3(.16,.135,.105),gravR);
        b=mix(b,vec3(.52,.54,.56)*.8,dryBand(-.48,-.12,d,.02)*tf*(1.-kerbR));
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
      // racing-line rubber and exposed aggregate
      float tr=(r-.82)/.46;
      float track=exp(-tr*tr);
      float rubber=smoothstep(-.14,.30,mid.b+big.b*.7)*track;
      float agg=smoothstep(-.02,.28,fine.b*.7+micro.b*.6+mid.b*.15);
      // ---------------- colours
      vec3 asphalt=vec3(.058,.055,.052);
      asphalt*=.80+.42*(big.b+.5)+.26*(mid.b+.5);
      asphalt+=vec3(.008,.009,.010)*rubber;
      asphalt+=vec3(.045,.043,.040)*agg;
      float crack=dryBand(-.055,-.022,mid.r+fine.r*.55,.012)*smoothstep(-.1,.25,big.b);
      asphalt*=1.-.5*crack;
      // red / white kerbs, 2.4 m stripes
      float stripe=mod(floor(s/2.4+(x<0.?0.:.5)),2.);
      vec3 kerbCol=mix(vec3(.42,.026,.018),vec3(.54,.55,.54),stripe);
      kerbCol*=.80+.26*(fine.b+.5)+.12*(micro.b+.5);
      kerbCol=mix(kerbCol,vec3(.21,.17,.14),smoothstep(.06,.30,mid.a+.15)*.42);
      // wet gravel and grass
      vec3 gravelCol=mix(vec3(.13,.11,.085),vec3(.30,.26,.20),clamp(micro.b+.5,0.,1.));
      gravelCol*=.70+.40*(fine.b+.5);
      float blade=clamp(fine.b*.5+micro.b*.5+.5,0.,1.);
      vec3 grassCol=mix(vec3(.020,.048,.014),vec3(.052,.105,.030),blade);
      grassCol*=.72+.42*(big.b+.5);
      grassCol=mix(grassCol,vec3(.085,.070,.030),smoothstep(.02,.28,mid.b)*.42*smoothstep(9.,32.,d));
      vec3 base=asphalt*tarmac;
      base=mix(base,kerbCol,kerbMask);
      base=mix(base,gravelCol,gravelMask);
      base=mix(base,grassCol,grassMask);
      base=mix(base,vec3(.52,.54,.56)*(.62+.38*agg),lineMask);
      base=mix(base,mix(vec3(.010,.011,.013),vec3(.58,.60,.62),checker),startBand*tarmac*(1.-kerbMask));
      // ---------------- water: sheets, puddles in the ruts, pools at the kerb and on the verge
      float pn=big.b*.85+mid.b*.55+fine.b*.22+.22*farN.b;
      float puddle=0.;
      float edgePool=0.;
      puddle=max(puddle,edgePool*.82);
      puddle*=tarmac*(1.-kerbMask)*(1.-lineMask*.6)*(1.-startBand*.7);
      puddle=clamp(puddle,0.,1.);
      float gwater=0.;
      float gpool=0.;
      float water=clamp(max(max(puddle,gwater*.85),gpool),0.,1.);
      base*=mix(1.,.62,puddle);
      base=mix(base,base*.55,gwater);
      // ---------------- wet normal
      float rough=clamp((1.-water)*(.55+.45*(1.-agg)),0.,1.);
      float bump=.035+.075*rough;
      vec3 n=normalize(N+vec3((fine.r+micro.r*.55)*bump+(mid.r+big.r*.5)*.075*rough,0.,(fine.g+micro.g*.55)*bump+(mid.g+big.g*.5)*.075*rough));
      float gloss=clamp(.16+.20*agg,.05,.42);
      gloss*=tarmac; // kerbs, gravel and grass are matte
      gloss=clamp(gloss+.42*kerbMask+.07*gravelMask+.16*grassMask*(1.-gpool),0.,.98);
      gloss*=1.-.55*water*(gravelMask+grassMask);
      // ---------------- lighting
      vec3 V=normalize(cameraPosition-P);
      float NdotV=max(dot(n,V),0.);
      vec3 lit=winterIncident(P,n,beamTransmission,.071)*base;
      // ambient cloud-glow from the lit park and sky
      lit+=base*vec3(.085,.062,.040)*(1.10+.90*clearing);
      float fres=clamp(.035+.965*pow(1.-NdotV,5.),0.,1.);
      vec3 spec=vec3(0.);
      // mirror of the headlights on the wet film
      vec3 tc=car-P; float cd2=max(dot(tc,tc),.05); vec3 lc=tc*inversesqrt(cd2);
      vec3 hc=normalize(V+lc);
      float coneCar=smoothstep(.18,.9,dot(-lc,aim));
      float spCar=pow(clamp(dot(n,hc),0.,1.),mix(10.,80.,gloss));
      spec+=vec3(1.,.72,.44)*spCar*coneCar*beamTransmission*gloss*.30*min(1.5,150./cd2);
      // the six nearest floodlights
      for(int i=0;i<6;i++){
        vec4 L=lamps[i];
        if(L.w<0.)continue;
        vec3 lv=L.xyz-P; float ld2=max(dot(lv,lv),.05);
        if(ld2>1250.)continue;
        vec3 l=lv*inversesqrt(ld2);
        float ndl=max(dot(n,l),0.);
        if(ndl<=0.)continue;
        vec3 h=normalize(V+l);
        float ndh=clamp(dot(n,h),0.,1.);
        float k=min(1.35,62./ld2)*(1.-smoothstep(230.,1250.,ld2));
        float tight=pow(ndh,mix(24.,380.,gloss));
        float broad=pow(ndh,mix(4.,22.,gloss));
        float lobe=mix(.12,1.5,gloss*gloss);
        vec3 tint=lampSurfaceColor(L.w);
        spec+=tint*k*smoothstep(0.,.55,ndl)*(tight*lobe+broad*.10*gloss);
      }
      // Fresnel sky sheen on standing water
      lit+=vec3(.16,.085,.038)*fres*(.18+.50*gloss);
      lit+=spec*(.22+.78*fres);
      // wet kerbs and white paint throw back a little of the glare
      lit+=base*fres*.30*(.4+.6*gloss);
      gl_FragColor=vec4(winterFog(lit,P),1.);
      #include <colorspace_fragment>
    }`;

const DRESS_CALL =
  `    const roadSurface = updRoad.surface;\n` +
  `    if (typeof window.__monzaDress === "function") window.__monzaDress({ worldEnd, T, scene: world, roadX, roadLevel, roadAt, roadSurface, roadSlope, roadTilt, trackDistance, roadStation, routeLength, finishStation, monzaRow, monzaGladeWidth, monzaGlades, monzaBends, monzaKerbs, monzaGravels, monzaPit, lightUniforms, WORLD_LIGHT });\n`;

const MONZA_BLOCK = `      const monza = window.__monzaState = { lap: 1, laps: ${LAPS}, lapStart: 0, last: null, best: null, state: "", progress: 0 };
      const monzaWrapDx = roadX(0) - roadX(finishStation);
      function monzaCarry() {
        const lt = car.t - monza.lapStart;
        monza.last = lt;
        if (!monza.best || lt < monza.best) monza.best = lt;
        if (monza.lap >= monza.laps) {
          monza.state = "final";
          monza.progress = 1;
          window.__monzaHud?.flash(monza.lap, monza.laps, lt, true);
          finish();
          return;
        }
        car.s -= finishStation;
        car.x += monzaWrapDx;
        car.distance = trackDistance(car.s);
        for (const tr of tracker) {
          if (tr.s !== undefined) tr.s -= finishStation;
          if (tr.x !== undefined) tr.x += monzaWrapDx;
          if (tr.distance !== undefined) tr.distance = trackDistance(max(0, tr.s));
        }
        monza.lap += 1;
        monza.lapStart = car.t;
        monza.progress = 0;
        window.__monzaHud?.flash(monza.lap, monza.laps, lt);
      }
      window.__monzaClock = () => ({
        show: mode === "run" && showHUD && !car.crashing,
        lap: monza.lap,
        laps: monza.laps,
        cur: max(0, car.t - monza.lapStart),
        last: monza.last,
        best: monza.best,
        total: car.t,
        progress: driveClamp(car.distance / routeLength, 0, 1),
        state: monza.state
      });
      window.__monzaHud?.create();
`;

const MENU_CSS =
  "<style id=\"monza-base-css\">" +
  ".fireMenu #fireSprint{display:none!important}" +
  ".fireMenu.pickingTrack #intro #chooseMode{grid-template-columns:minmax(0,1fr)}" +
  ".fireMenu.pickingTrack #intro #chooseMode:after{display:none}" +
  // The north/home title draws a painted "-34°" SVG via ::before: show the real heading text instead.
  "html body.fireMenu.north.home #intro h1[dir]{color:#fffefa!important;text-shadow:0 2px 17px #000b!important}" +
  "html body.fireMenu.north.home #intro h1[dir]::before{display:none!important}" +
  "</style>\n";

export function applyMonza(htmlInput, { log = true } = {}) {
  let html = htmlInput.replace(/\r\n/g, "\n");
  const note = (name) => { if (log) console.log("monza patched", name, html.length); };

  function expectCount(name, find, expected) {
    let n = 0, i = 0;
    while ((i = html.indexOf(find, i)) >= 0) { n++; i += find.length; }
    if (n !== expected) throw new Error("monza patch " + name + ": expected " + expected + " occurrence(s), found " + n + " :: " + JSON.stringify(find.slice(0, 100)));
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
    if (b < 0) throw new Error("monza patch " + name + ": end anchor not found after start");
    html = html.slice(0, a) + replacement + html.slice(b);
    note(name);
  }
  // The older (non-winter) engine earlier in the file shares some road/physics code.
  // Winter-scoped anchors therefore patch the LAST occurrence (the winter engine is last).
  function replaceWinter(name, find, replace) {
    let n = 0, i = 0, last = -1;
    while ((i = html.indexOf(find, i)) >= 0) { n++; last = i; i += find.length; }
    if (n !== 1 && n !== 2) throw new Error("monza patch " + name + ": expected 1 or 2 occurrence(s), found " + n + " :: " + JSON.stringify(find.slice(0, 100)));
    html = html.slice(0, last) + replace + html.slice(last + find.length);
    note(name + " x" + n);
  }

  // ------------------------------------------------------------------ (l) title / menu text
  {
    const m = html.match(/<title>[^<]*<\/title>/);
    if (!m) throw new Error("monza title not found");
    html = html.replace(m[0], "<title>Monza · Golden Hour · 3 laps</title>");
    note("title");
  }
  replaceOnce("apple title", '<meta name="apple-mobile-web-app-title" content="−34°">', '<meta name="apple-mobile-web-app-title" content="Monza">');
  replaceOnce("document.title", "   document.title='−34° · '+tr('Ралли и спринт')+' · v119 · Pioneer';", "   document.title='Monza · Golden Hour · 3 laps';");
  replaceAll("h1 text", '<h1 dir="ltr">−34°</h1>', '<h1 dir="ltr">MONZA</h1>', 1);
  replaceOnce("chooseSprint static", "Спринт · 2,28 км</button>", "Гонка · 5,79 км</button>");
  replaceOnce("pause tag", '<div id="pauseMode" class="tag">−34° &nbsp; / &nbsp; 2,28 км</div>', '<div id="pauseMode" class="tag">Monza · Golden Hour &nbsp; / &nbsp; 5,79 км</div>');
  replaceAll("intro title var", 'title.textContent = "\\u221234\\xB0";', 'title.textContent = "MONZA";', 2);
  replaceAll("chooseSprint label",
    'get("chooseSprint").innerHTML = symbol("M22 7 42 27 22 47 M42 7 62 27 42 47 M62 7 82 27 62 47") + "<span>\\u0421\\u043F\\u0440\\u0438\\u043D\\u0442</span>";',
    'get("chooseSprint").innerHTML = symbol("M22 7 42 27 22 47 M42 7 62 27 42 47 M62 7 82 27 62 47") + "<span>\\u0413\\u043E\\u043D\\u043A\\u0430</span>";', 2);
  replaceOnce("track winterSprint",
    '["winterSprint", "\\u0417\\u0438\\u043C\\u043D\\u044F\\u044F \\u043D\\u043E\\u0447\\u044C", 2.5, "M48 4v46M41 10l7 6 7-6M41 44l7-6 7 6M28 15.5l40 23M30 25l8-4.5-1-9M59 42.5l-1-9 8-4.5M28 38.5l40-23M30 29l8 4.5-1 9M59 11.5l-1 9 8 4.5"]',
    '["winterSprint", "Monza · Golden Hour", 5.793, "M30 6v42M30 9h38l-9 10 9 10H30M22 15l-4 8M15 22l-4 8M22 31l-4 8"]');
  replaceOnce("winterSprint size label",
    '            get("winterSprint").querySelector("small").textContent = unitText(2.5, "\\u043A\\u043C");\n',
    '            get("winterSprint").querySelector("small").textContent = unitText(5.793, "\\u043A\\u043C");\n');
  replaceOnce("aria-controls", 'get("chooseSprint").setAttribute("aria-controls", "winterSprint fireSprint");', 'get("chooseSprint").setAttribute("aria-controls", "winterSprint");');
  replaceAll("sign text", 'brush.fillText("\\u221234\\xB0", 0, 47.55, 32.2);', 'brush.fillText("MONZA", 0, 47.55, 32.2);', 2);
  replaceOnce("wheel panel title", '<div class="swTop"><b>\\u221234\\xB0</b>', '<div class="swTop"><b>MONZA</b>');
  replaceOnce("menu css", "</head>", MENU_CSS + "</head>");

  // ------------------------------------------------------------------ (a) route block
  replaceSpan("route block",
    "    const routeLength = 2500;\n",
    "    const driveMass = 1445, frontDist = 1.35, rearDist = 1.411, driveWB = frontDist + rearDist;\n",
    routeSource());

  // ------------------------------------------------------------------ (b) road row writer + surface sample
  {
    const startMarker = "      function writeRow(j, s, xyz2, relief2, profile2, base = 0) {\n";
    const endMarker = "      for (let j = 0; j < rows; j++) writeRow(j, start + j / steps, xyz, relief, profile);\n";
    expectCount("writeRow start", startMarker, 1);
    const a = html.indexOf(startMarker);
    const b = html.indexOf(endMarker, a);
    if (b < 0) throw new Error("monza patch writeRow: end anchor not found");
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
    if (a < 0) throw new Error("monza patch road fragment shader: winter copy not found");
    if (a > end) throw new Error("monza patch road fragment shader: unexpected order");
    html = html.slice(0, a) + "      const fragmentShader = `" + DRY_FRAG_BODY + "`;\n" + html.slice(end);
    note("road fragment shader");
  }

  // ------------------------------------------------------------------ (d) F1 slick physics (dry, downforce, 8 gears)
  // Snow mu 0.583 / wet 0.452 slides; an F1 slick is ~1.65 before downforce.
  // Downforce adds wheel load ~ speed^2: +1.2x car weight at 320 km/h, so
  // lateral/braking caps reach ~3.5-3.8g there and ~1.6g at chicane speed.
  // Brake demand 24 (was 7.7) is capped by mu*fz: ~2.3g from 320, ~1.55g low
  // speed -> 320->80 km/h in roughly 160-180 m, Monza Rettifilo territory,
  // still touch-drivable because the tyre cap, not the pedal, sets the limit.
  replaceWinter("mu slick",
    "        const mu = (0.583 + 0.026 * rut + 0.019 * sin(ws * 0.131) + 9e-3 * sin(ws * 0.333 + off) - 0.157 * loose) * (front ? 1 : 1.034);\n",
    "        const mu = (1.65 + 0.02 * rut - 0.85 * loose) * (front ? 1 : 1.02);\n");
  replaceWinter("downforce fz",
    "        const fz = max(420, mass * ((front ? rearDist : frontDist) * 9.81 + (front ? -1 : 1) * 0.52 * c.az) / driveWB * 0.5 - w2.side * mass * 0.52 * c.ax / (front ? 2.77 : 3.18));\n",
    "        const fz = max(420, mass * ((front ? rearDist : frontDist) * 9.81 + (front ? -1 : 1) * 0.52 * c.az) / driveWB * 0.5 - w2.side * mass * 0.52 * c.ax / (front ? 2.77 : 3.18)) + (front ? 0.48 : 0.62) * spd * spd;\n");
  replaceWinter("brake demand",
    "        const brakeDemand = c.brake * (front ? 0.32 : 0.18) * mass * 7.7;\n",
    "        const brakeDemand = c.brake * (front ? 0.32 : 0.18) * mass * 24;\n");
  replaceWinter("tyre stiffness",
    "        const flex = Math.tanh(angle * (front ? 14 * (1 + 0.066 * set + 0.048 * offGas) : 15.5 * (1 + 0.05 * offGas))) * (1 - 0.15 * smoothEdge(0.135, 0.51, abs(angle)));\n",
    "        const flex = Math.tanh(angle * (front ? 27 * (1 + 0.066 * set + 0.048 * offGas) : 31 * (1 + 0.05 * offGas))) * (1 - 0.15 * smoothEdge(0.135, 0.51, abs(angle)));\n");
  replaceWinter("surfaceDrag dry",
    "        const surfaceDrag = (0.014 + 0.047 * loose + (0.025 + 0.075 * smoothEdge(4, 17, spd)) * deep) * fz;\n",
    "        const surfaceDrag = (0.008 + 0.09 * loose + (0.03 + 0.10 * smoothEdge(4, 17, spd)) * deep) * fz;\n");
  replaceWinter("yaw damping",
    "      M -= c.yawRate * (470 + 1700 * sat(abs(c.beta) * 2.5) + max(0, 4 - spd) * 375);\n",
    "      M -= c.yawRate * (1500 + 2600 * sat(abs(c.beta) * 2.5) + max(0, 4 - spd) * 375);\n");
  replaceWinter("aero drag",
    "      F -= 0.448 * c.u * abs(c.u);\n      L -= 0.84 * c.v * abs(c.v);\n",
    "      F -= 0.30 * c.u * abs(c.u);\n      L -= 2.4 * c.v * abs(c.v);\n");
  replaceWinter("steering lock",
    "      const low = smoothEdge(0.5, 7, spd), maxLock = 0.066 + 0.497 / (1 + 0.012 * spd * spd);\n",
    "      const low = smoothEdge(0.5, 7, spd), maxLock = 0.045 + 0.42 / (1 + 0.010 * spd * spd);\n");
  replaceWinter("rack speed",
    "      const rackSpeed = 1.72 + 1.08 * recovery + manualCatch * (0.42 + 0.76 * sustainedCatch);\n",
    "      const rackSpeed = 3.1 + 1.08 * recovery + manualCatch * (0.42 + 0.76 * sustainedCatch);\n");
  // 8-speed box toward 320 km/h in gear 8 (rpm scale kept, LCD stays valid)
  replaceWinter("gear ratios",
    "    const gearRatios = [0, 11.45, 7.36, 5.09, 3.98, 3.1];\n    const topSpeedKmh = 150;\n    const upshiftRpm = [0, 5300, 5300, 5300, 4750];\n",
    "    const gearRatios = [0, 9.0, 6.4, 5.0, 4.05, 3.4, 2.92, 2.58, 2.35];\n    const topSpeedKmh = 320;\n    const upshiftRpm = [0, 6200, 6200, 6200, 6200, 6200, 6200, 6200];\n");
  replaceWinter("gear count manual",
    "        if (sequential) {\n          if (input.shiftStep === 1 && c.gear < 5) shiftTo(c, c.gear + 1);\n",
    "        if (sequential) {\n          if (input.shiftStep === 1 && c.gear < 8) shiftTo(c, c.gear + 1);\n");
  replaceWinter("gear count auto",
    "          if (c.gear < 5 && c.speed * 30.15 * gearRatios[c.gear] > upshiftRpm[c.gear]) shiftTo(c, c.gear + 1);\n          else if (c.gear > 1 && c.speed * 30.15 * gearRatios[c.gear - 1] < 3560) shiftTo(c, c.gear - 1);\n",
    "          if (c.gear < 8 && c.speed * 30.15 * gearRatios[c.gear] > upshiftRpm[c.gear]) shiftTo(c, c.gear + 1);\n          else if (c.gear > 1 && c.speed * 30.15 * gearRatios[c.gear - 1] < 4200) shiftTo(c, c.gear - 1);\n");
  replaceWinter("gear count selector",
    "      while (gear > 0 && gear < 5 && !lowerGearSafe(c, gear)) gear++;\n",
    "      while (gear > 0 && gear < 8 && !lowerGearSafe(c, gear)) gear++;\n");
  replaceWinter("engine torque",
    "      const torque = 195 + 43 * bell(c.rpm, 3900, 1880) - 36 * smoothEdge(5450, 6500, c.rpm);\n",
    "      const torque = 640 + 90 * bell(c.rpm, 4600, 2200) - 40 * smoothEdge(5450, 6500, c.rpm);\n");
  replaceWinter("drive cap",
    "      const drive = (reverse ? -1 : 1) * min(5500, torque * ratio * 0.89 / 0.318)",
    "      const drive = (reverse ? -1 : 1) * min(14000, torque * ratio * 0.89 / 0.318)");

  // ------------------------------------------------------------------ (e) no precipitation (dry)
  replaceWinter("rain alpha off", "    alpha=.46*smoothstep(.0,.6,q.y-ground)*(1.-smoothstep(27.,48.,length(q-car)))*clear;\n", "    alpha=0.;\n");
  replaceWinter("rain streak alpha off", "   alpha*=clamp(radius/(radius+len)*2.1,.16,1.)*smoothstep(.55,1.42,-v.z);\n", "   alpha=0.;\n");

  // ------------------------------------------------------------------ (f) golden-hour sun, sky and fog
  replaceWinter("sun + ambient",
    " vec3 light=head*vec3(1.,.84,.706);\n",
    " vec3 light=head*vec3(.25,.20,.16);\n" +
    " vec3 sunDir=normalize(vec3(-.48,.30,-.82));\n" +
    " light+=vec3(1.30,.74,.38)*max(dot(n,sunDir),0.)*(1.-.5*air);\n" +
    " light+=mix(vec3(.10,.075,.05),vec3(.17,.20,.27),clamp(n.y*.5+.5,0.,1.));\n");
  replaceWinter("lamp dim",
    "   float k=(.35+.65*cone)*vis*60./(rad+5.)*(1.-smoothstep(230.,1250.,rad));\n",
    "   float k=(.35+.65*cone)*vis*60./(rad+5.)*(1.-smoothstep(230.,1250.,rad))*.15;\n");
  replaceWinter("fog clear",
    "  return exp(-meters*(.014+.005*skyGlow+.000053*meters))*\n",
    "  return exp(-meters*(.0035+.001*skyGlow+.000012*meters))*\n");
  replaceWinter("fog haze warm", " vec3 haze=vec3(.028,.026,.023)*pow(scatter,34.)*(1.-exp(-len*.044));\n", " vec3 haze=vec3(.55,.30,.13)*pow(scatter,26.)*(1.-exp(-len*.030));\n");
  replaceWinter("fog air warm", " vec3 air=vec3(.00020,.00029,.00044)+clearing*low*vec3(.00155,.00185,.00215);\n", " vec3 air=vec3(.34,.30,.36)+clearing*low*vec3(.62,.34,.13);\n");
  replaceWinter("sky background", "      world.background = skyBase.setRGB(0.035 + 0.104 * sky, 0.044 + 0.106 * sky, 0.061 + 0.109 * sky);\n", "      world.background = skyBase.setRGB(0.42 + 0.18 * sky, 0.30 + 0.13 * sky, 0.30 + 0.10 * sky);\n");

  // ------------------------------------------------------------------ (g) sunlit trees (no snow load)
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

  // ------------------------------------------------------------------ (g2) driver-eye camera + grade
  // Reference driver-eye framing (landscape): eye low and back behind the
  // halo, pitched down. With phone seat defaults (forward 10 cm, pitch
  // +6.5 deg, focal 14 mm) this puts the eye at model (0, 0.76, -0.08)
  // pitched -5.3 deg: halo side ~32% frame height, wheel top ~52%, tyre
  // tops ~48% at x 37/63%, mirrors ~23/77% (16:9, vfov 87/hfov 119 deg).
  // Saved seat settings (sever600.camera.*) still offset from this base;
  // Seat tab reset restores the reference framing.
  replaceOnce("camera eye",
    "        0.86 + driverCamera.y * 0.01 + rough - 0.055 * lean * lean + hit * st.strikeUp,\n        -0.24 - driverCamera.forward * 0.01",
    "        0.76 + driverCamera.y * 0.01 + rough - 0.055 * lean * lean + hit * st.strikeUp,\n        0.18 - driverCamera.forward * 0.01");
  replaceOnce("camera lean/roll",
    "        driverCamera.x * 0.01 + st.headX + 2e-3 * motion * sin(distance * 0.243) + 0.10 * lean + hit * st.strikeSide,\n",
    "        driverCamera.x * 0.01 + st.headX + 2e-3 * motion * sin(distance * 0.243) + 0.16 * lean + hit * st.strikeSide,\n");
  replaceOnce("camera pitch/roll",
    "        -0.14 + driverCamera.pitch * PI / 180 + lookUp + rough * 0.94 + 0.22 * st.bodyPitch - 0.24 * st.roadPitch + hit * st.strikePitch,\n        st.look + userYaw + hit * st.hitHeading,\n        -0.24 * st.bodyRoll - 0.32 * st.roadRoll + rough * 0.61 + userRoll - 0.4 * lean + hit * st.strikeRoll,\n",
    "        -0.20 + driverCamera.pitch * PI / 180 + lookUp + rough * 0.94 + 0.22 * st.bodyPitch - 0.24 * st.roadPitch + hit * st.strikePitch,\n        st.look + userYaw + hit * st.hitHeading,\n        -0.24 * st.bodyRoll - 0.32 * st.roadRoll + rough * 0.61 + userRoll - 0.6 * lean + hit * st.strikeRoll,\n");
  replaceWinter("look into bend",
    "      c.look = respond(c.look, (-0.37 * driveClamp(c.beta, -0.39, 0.39) - 0.11 * c.yawRate) * smoothEdge(2, 10, c.u), 7.8, h2);\n",
    "      c.look = respond(c.look, (-0.55 * driveClamp(c.beta, -0.39, 0.39) - 0.16 * c.yawRate) * smoothEdge(2, 10, c.u), 7.8, h2);\n");
  replaceWinter("speed vibration",
    "      const rough = motion * (85e-5 * sin(1.74 * distance) + 145e-5 * sin(distance * 0.81) + 32e-4 * sin(distance * 0.46) + 0.085 * st.rough);\n",
    "      const rough = motion * (85e-5 * sin(1.74 * distance) + 145e-5 * sin(distance * 0.81) + 32e-4 * sin(distance * 0.46) + 0.085 * st.rough + 0.0016 * smoothEdge(25, 80, st.speed) * sin(distance * 2.7));\n");
  replaceWinter("warm grade",
    " rgb=mix(rgb*.76,rgb,interior.a);\n",
    " rgb*=mix(vec3(1.10,.97,.84),vec3(1.),interior.a);\n");
  replaceWinter("vignette",
    " rgb*=(1.-.49*rd)*(1.-actionLens*.39*r2*r2);\n",
    " rgb*=(1.-.58*rd)*(1.-actionLens*.39*r2*r2);\n");
  replaceAll("fringe default", 'value="0" id="fringe"', 'value="18" id="fringe"', 2);
  replaceAll("edge blur default", 'value="0" id="edgeBlur"', 'value="22" id="edgeBlur"', 2);

  // ------------------------------------------------------------------ (h)/(i) fixtures, flags, Monza dressing
  replaceWinter("wire poles",
    "      let previous = null;\n      for (let s = -86; s < worldEnd - 12; s += 36) {\n",
    "      let previous = null;\n      for (let s = 0; s < 0; s += 36) {\n");
  replaceWinter("marker wire poles",
    "        for (const [s] of roadLamps) poles.push(trackDistance(s));\n        for (let s = -86; s < worldEnd - 12; s += 36) poles.push(trackDistance(s));\n",
    "        for (const [s] of roadLamps) poles.push(trackDistance(s));\n        for (let s = 0; s < 0; s += 36) poles.push(trackDistance(s));\n");
  replaceWinter("finish flags", "    if (!endless) finishFlags();\n", "    if (!endless && false) finishFlags();\n");
  replaceWinter("monza dress", "    const roadSurface = updRoad.surface;\n", DRESS_CALL);

  // ------------------------------------------------------------------ (j)/(k) laps, HUD, online off
  replaceWinter("lap wrap",
    "        if (!endless && car.distance >= routeLength && !car.crashing) finish();\n",
    "        if (!endless && car.distance >= routeLength && !car.crashing) monzaCarry();\n");
  replaceWinter("sprint guide/splits stubs",
    "      const sprintGuide = endless ? null : createSprintGuide(get);\n" +
    "      const sprintSplits = endless ? null : createSprintSplits(get);\n",
    "      const sprintGuide = () => {};\n" +
    "      const sprintSplits = { reset() {}, paint() {}, cross() {}, finish() {} };\n");
  replaceWinter("monza state block",
    "        o.nextGear = c.nextGear;\n      };\n",
    "        o.nextGear = c.nextGear;\n      };\n" + MONZA_BLOCK);
  replaceWinter("restart reset",
    "        lastNote = -1;\n        practice = false;\n",
    "        lastNote = -1;\n        practice = false;\n" +
    "        if (window.__monzaState) {\n" +
    "          const ms = window.__monzaState;\n" +
    "          ms.lap = 1; ms.laps = " + LAPS + "; ms.lapStart = 0; ms.last = null; ms.best = null; ms.state = \"\"; ms.progress = 0;\n" +
    "        }\n");
  replaceWinter("online start",
    '            if (!exportingMovie && (endless || !practice)) rankedRun = onlineBoard.start(endless ? "rally" : "sprint");\n',
    '            if (!exportingMovie && endless) rankedRun = onlineBoard.start("rally");\n');
  replaceWinter("online active",
    '            onlineBoard.active(now, endless ? "rally" : "sprint");\n',
    '            if (endless) onlineBoard.active(now, "rally");\n');

  return html;
}
