// Monza night-rain transform, applied on top of the RB22 reskin output.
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
              // wet grass shoulder, then rolling parkland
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

// ------------------------------------------------------------------ wet tarmac fragment shader (GLSL)
// `${WORLD_LIGHT}` is deliberately escaped: it must be interpolated by the engine when the
// material is created, not here.  Everything else is resolved at patch time.
const FIN = R.finishStation.toFixed(3);
const WET_FRAG_BODY = `
    uniform sampler2D snowGrain;
    varying vec3 vSnowPosition, vSnowNormal;
    varying vec4 vRoadData;
    varying vec2 vWear;
    varying float vGlade;
    varying float beamTransmission;
    \${WORLD_LIGHT}
    float wetBand(float a,float b,float x,float f){return smoothstep(a-f,a+f,x)*(1.-smoothstep(b-f,b+f,x));}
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
        vec3 b=mix(vec3(.012,.022,.011)+vec3(0.,.006,0.)*step(.5,grav),vec3(.030,.033,.038),tf);
        b=mix(b,vec3(.46,.035,.028),kerbR);
        b=mix(b,vec3(.060,.054,.046),gravR);
        b=mix(b,vec3(.52,.54,.56)*.8,wetBand(-.48,-.12,d,.02)*tf*(1.-kerbR));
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
      float lineMask=wetBand(-.48,-.12,d,.025)*tarmac*(1.-smoothstep(.35,.8,sideK));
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
      vec3 asphalt=vec3(.030,.033,.038);
      asphalt*=.80+.42*(big.b+.5)+.26*(mid.b+.5);
      asphalt+=vec3(.008,.009,.010)*rubber;
      asphalt+=vec3(.034,.037,.043)*agg;
      float crack=wetBand(-.055,-.022,mid.r+fine.r*.55,.012)*smoothstep(-.1,.25,big.b);
      asphalt*=1.-.5*crack;
      // red / white kerbs, 2.4 m stripes
      float stripe=mod(floor(s/2.4+(x<0.?0.:.5)),2.);
      vec3 kerbCol=mix(vec3(.42,.026,.018),vec3(.54,.55,.54),stripe);
      kerbCol*=.80+.26*(fine.b+.5)+.12*(micro.b+.5);
      kerbCol=mix(kerbCol,vec3(.21,.17,.14),smoothstep(.06,.30,mid.a+.15)*.42);
      // wet gravel and grass
      vec3 gravelCol=mix(vec3(.050,.044,.037),vec3(.145,.128,.106),clamp(micro.b+.5,0.,1.));
      gravelCol*=.70+.40*(fine.b+.5);
      float blade=clamp(fine.b*.5+micro.b*.5+.5,0.,1.);
      vec3 grassCol=mix(vec3(.008,.020,.007),vec3(.028,.056,.018),blade);
      grassCol*=.72+.42*(big.b+.5);
      grassCol=mix(grassCol,vec3(.040,.032,.018),smoothstep(.02,.28,mid.b)*.42*smoothstep(9.,32.,d));
      vec3 base=asphalt*tarmac;
      base=mix(base,kerbCol,kerbMask);
      base=mix(base,gravelCol,gravelMask);
      base=mix(base,grassCol,grassMask);
      base=mix(base,vec3(.52,.54,.56)*(.62+.38*agg),lineMask);
      base=mix(base,mix(vec3(.010,.011,.013),vec3(.58,.60,.62),checker),startBand*tarmac*(1.-kerbMask));
      // ---------------- water: sheets, puddles in the ruts, pools at the kerb and on the verge
      float pn=big.b*.85+mid.b*.55+fine.b*.22+.22*farN.b;
      float puddle=smoothstep(.10,.30,pn+.10*track+.06*(1.-agg));
      float edgePool=smoothstep(.03,.22,mid.b+.35*big.b+.10)*smoothstep(-.95,-.05,d);
      puddle=max(puddle,edgePool*.82);
      puddle*=tarmac*(1.-kerbMask)*(1.-lineMask*.6)*(1.-startBand*.7);
      puddle=clamp(puddle,0.,1.);
      float gwater=clamp(smoothstep(.02,.22,pn+mid.b*.25),0.,1.)*gravelMask;
      float gpool=clamp(smoothstep(.10,.30,pn)*.35,0.,1.)*grassMask;
      float water=clamp(max(max(puddle,gwater*.85),gpool),0.,1.);
      base*=mix(1.,.62,puddle);
      base=mix(base,base*.55,gwater);
      // ---------------- wet normal
      float rough=clamp((1.-water)*(.55+.45*(1.-agg)),0.,1.);
      float bump=.035+.075*rough;
      vec3 n=normalize(N+vec3((fine.r+micro.r*.55)*bump+(mid.r+big.r*.5)*.075*rough,0.,(fine.g+micro.g*.55)*bump+(mid.g+big.g*.5)*.075*rough));
      float gloss=clamp(.58+.26*agg+.34*puddle-.50*gwater-.34*gpool,.05,.98);
      gloss*=tarmac; // kerbs, gravel and grass are matte
      gloss=clamp(gloss+.42*kerbMask+.07*gravelMask+.16*grassMask*(1.-gpool),0.,.98);
      gloss*=1.-.55*water*(gravelMask+grassMask);
      // ---------------- lighting
      vec3 V=normalize(cameraPosition-P);
      float NdotV=max(dot(n,V),0.);
      vec3 lit=winterIncident(P,n,beamTransmission,.071)*base;
      // ambient cloud-glow from the lit park and sky
      lit+=base*vec3(.022,.031,.048)*(1.10+.90*clearing);
      float fres=clamp(.035+.965*pow(1.-NdotV,5.),0.,1.);
      vec3 spec=vec3(0.);
      // mirror of the headlights on the wet film
      vec3 tc=car-P; float cd2=max(dot(tc,tc),.05); vec3 lc=tc*inversesqrt(cd2);
      vec3 hc=normalize(V+lc);
      float coneCar=smoothstep(.18,.9,dot(-lc,aim));
      float spCar=pow(clamp(dot(n,hc),0.,1.),mix(10.,80.,gloss));
      spec+=vec3(1.,.86,.70)*spCar*coneCar*beamTransmission*gloss*.62*min(1.5,150./cd2);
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
      lit+=vec3(.010,.016,.030)*fres*(.30+.70*gloss)*(.4+1.2*puddle+1.1*gwater+.5*gpool);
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
    html = html.replace(m[0], "<title>Monza · Night Rain · 3 laps</title>");
    note("title");
  }
  replaceOnce("apple title", '<meta name="apple-mobile-web-app-title" content="−34°">', '<meta name="apple-mobile-web-app-title" content="Monza">');
  replaceOnce("document.title", "   document.title='−34° · '+tr('Ралли и спринт')+' · v119 · Pioneer';", "   document.title='Monza · Night Rain · 3 laps';");
  replaceAll("h1 text", '<h1 dir="ltr">−34°</h1>', '<h1 dir="ltr">MONZA</h1>', 1);
  replaceOnce("chooseSprint static", "Спринт · 2,28 км</button>", "Гонка · 5,79 км</button>");
  replaceOnce("pause tag", '<div id="pauseMode" class="tag">−34° &nbsp; / &nbsp; 2,28 км</div>', '<div id="pauseMode" class="tag">Monza · Night Rain &nbsp; / &nbsp; 5,79 км</div>');
  replaceAll("intro title var", 'title.textContent = "\\u221234\\xB0";', 'title.textContent = "MONZA";', 2);
  replaceAll("chooseSprint label",
    'get("chooseSprint").innerHTML = symbol("M22 7 42 27 22 47 M42 7 62 27 42 47 M62 7 82 27 62 47") + "<span>\\u0421\\u043F\\u0440\\u0438\\u043D\\u0442</span>";',
    'get("chooseSprint").innerHTML = symbol("M22 7 42 27 22 47 M42 7 62 27 42 47 M62 7 82 27 62 47") + "<span>\\u0413\\u043E\\u043D\\u043A\\u0430</span>";', 2);
  replaceOnce("track winterSprint",
    '["winterSprint", "\\u0417\\u0438\\u043C\\u043D\\u044F\\u044F \\u043D\\u043E\\u0447\\u044C", 2.5, "M48 4v46M41 10l7 6 7-6M41 44l7-6 7 6M28 15.5l40 23M30 25l8-4.5-1-9M59 42.5l-1-9 8-4.5M28 38.5l40-23M30 29l8 4.5-1 9M59 11.5l-1 9 8 4.5"]',
    '["winterSprint", "Monza · Night Rain", 5.793, "M30 6v42M30 9h38l-9 10 9 10H30M22 15l-4 8M15 22l-4 8M22 31l-4 8"]');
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

  // ------------------------------------------------------------------ (c) wet tarmac fragment shader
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
    html = html.slice(0, a) + "      const fragmentShader = `" + WET_FRAG_BODY + "`;\n" + html.slice(end);
    note("road fragment shader");
  }

  // ------------------------------------------------------------------ (d) wet physics
  replaceWinter("mu",
    "        const mu = (0.583 + 0.026 * rut + 0.019 * sin(ws * 0.131) + 9e-3 * sin(ws * 0.333 + off) - 0.157 * loose) * (front ? 1 : 1.034);\n",
    "        const mu = (0.452 + 0.020 * rut + 0.014 * sin(ws * 0.131) + 7e-3 * sin(ws * 0.333 + off) - 0.150 * loose) * (front ? 1 : 1.034);\n");
  replaceWinter("surfaceDrag",
    "        const surfaceDrag = (0.014 + 0.047 * loose + (0.025 + 0.075 * smoothEdge(4, 17, spd)) * deep) * fz;\n",
    "        const surfaceDrag = (0.018 + 0.050 * loose + (0.028 + 0.082 * smoothEdge(4, 17, spd)) * deep) * fz;\n");
  replaceWinter("wet spray",
    "      c.sprayL = emitSnow(c, c.plumes[0], crossSpeed, max(c.wheels[0].deep, c.wheels[2].deep), h2);\n" +
    "      c.sprayR = emitSnow(c, c.plumes[1], crossSpeed, max(c.wheels[1].deep, c.wheels[3].deep), h2);\n",
    "      const wetSpray = 0.20 + 0.52 * smoothEdge(5, 30, c.speed);\n" +
    "      c.sprayL = emitSnow(c, c.plumes[0], crossSpeed, max(wetSpray, c.wheels[0].deep, c.wheels[2].deep), h2);\n" +
    "      c.sprayR = emitSnow(c, c.plumes[1], crossSpeed, max(wetSpray, c.wheels[1].deep, c.wheels[3].deep), h2);\n");

  // ------------------------------------------------------------------ (e) rain instead of snow
  replaceWinter("rain fall", "    float fall=.62+.72*fract(71.11*z);\n", "    float fall=2.05+2.25*fract(71.11*z);\n");
  replaceWinter("rain radius", "    radius=.009+.018*fract(z*879.);\n", "    radius=.0034+.0062*fract(z*879.);\n");
  replaceWinter("rain alpha", "    alpha=.46*smoothstep(.0,.6,q.y-ground)*(1.-smoothstep(27.,48.,length(q-car)))*clear;\n", "    alpha=.36*smoothstep(.0,.6,q.y-ground)*(1.-smoothstep(27.,48.,length(q-car)))*clear;\n");
  replaceWinter("rain light", "  illumination=vec3(.95,.83,.68)*(.19*pow(head,6.)+.81*lampPair(ray))*min(1.2,218./max(.1,dot(ray,ray)));\n", "  illumination=vec3(.74,.86,1.06)*(.17*pow(head,6.)+.83*lampPair(ray))*min(1.2,218./max(.1,dot(ray,ray)));\n");
  replaceWinter("rain streak len", "   float len=min(min(.218,.063*(-v.z)),rate*.0117);\n", "   float len=min(min(.46,.105*(-v.z)),rate*.019);\n");
  replaceWinter("rain streak alpha", "   alpha*=clamp(radius/(radius+len)*2.1,.16,1.)*smoothstep(.55,1.42,-v.z);\n", "   alpha*=clamp(radius*3.2/(radius+len),.42,1.)*smoothstep(.55,1.42,-v.z);\n");

  // ------------------------------------------------------------------ (f) storm-blue fog and sky
  replaceWinter("fog haze", " vec3 haze=vec3(.028,.026,.023)*pow(scatter,34.)*(1.-exp(-len*.044));\n", " vec3 haze=vec3(.020,.029,.046)*pow(scatter,30.)*(1.-exp(-len*.040));\n");
  replaceWinter("fog air", " vec3 air=vec3(.00020,.00029,.00044)+clearing*low*vec3(.00155,.00185,.00215);\n", " vec3 air=vec3(.00024,.00036,.00060)+clearing*low*vec3(.00115,.00155,.00235);\n");
  replaceWinter("sky background", "      world.background = skyBase.setRGB(0.035 + 0.104 * sky, 0.044 + 0.106 * sky, 0.061 + 0.109 * sky);\n", "      world.background = skyBase.setRGB(0.020 + 0.052 * sky, 0.030 + 0.070 * sky, 0.052 + 0.098 * sky);\n");

  // ------------------------------------------------------------------ (g) dark wet trees (no snow load)
  replaceWinter("bark snow (older copy)",
    "          float snowCover = smoothstep(.54,.91,n.y + .44*(base.g-.37));\n" +
    "          base*=vec3(.82,.66,.55);\n",
    "          base*=vec3(.44,.52,.46)*(.86+.28*smoothstep(.3,.9,n.y));\n");
  replaceWinter("bark snow (winter)",
    "          float snowCover = smoothstep(.54,.91,n.y + .44*(base.g-.37));\n" +
    "          base=mix(base,vec3(.85,.87,.9),snowCover);\n",
    "          base*=vec3(.44,.52,.46)*(.86+.28*smoothstep(.3,.9,n.y));\n");
  replaceWinter("bough snow",
    "          vec3 base=sampleTree.rgb/max(.001,sampleTree.a);\n" +
    "          n=normalize(n+vec3(0.,max(.0,base.g-.27)*.62,0.));\n",
    "          vec3 base=sampleTree.rgb/max(.001,sampleTree.a);\n" +
    "          float frost=smoothstep(.17,.42,min(base.r,base.g))*smoothstep(.10,.34,base.b);\n" +
    "          base=mix(base,vec3(.026,.042,.030),frost*.93);\n" +
    "          base*=vec3(.70,.80,.72);\n" +
    "          n=normalize(n+vec3(0.,max(.0,base.g-.27)*.62,0.));\n");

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
