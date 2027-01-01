// Lalla Setti normal mountain-road transform, applied directly on minus-34.html (original sedan, no RB22 reskin).
// Exports applyLalla(html, { log }) -> html string.
// Every patch asserts a unique anchor so silent drift in minus-34.html fails loudly.
import { routeSource, ROUTE_LENGTH, LAPS } from "./lalla-route.mjs";

// ------------------------------------------------------------------ evaluate the route source once (Node side)
function evalRoute() {
  const src = routeSource();
  const smoothEdge = (a, b, x) => {
    let f = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return f * f * (3 - 2 * f);
  };
  const fn = new Function(
    "endless", "rally", "max", "min", "abs", "sqrt", "tanh", "PI", "mix", "smoothEdge", "cos", "sin",
    src + "\nreturn { finishStation, worldEnd, roadX, roadSlope, roadElevation, roadLevel, roadStation, trackDistance, lallaRow, lallaGladeWidth, roadLamps, verges, routeTable };"
  );
  return fn(false, {}, Math.max, Math.min, Math.abs, Math.sqrt, Math.tanh, Math.PI, (a, b, t) => a + (b - a) * t, smoothEdge, Math.cos, Math.sin);
}
const R = evalRoute();
export const LALLA_INFO = {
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
        const mr = lallaRow(s);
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
              y -= 0.007 * bell2((r - 0.82) / 0.36) * (0.55 + 0.45 * noise(wx * 0.33, s * 0.21));
            } else {
              // dry grass shoulder, then rolling parkland
              const lip = 0;
              const g = mix(0.008, 0.030, ramp(0, 0.5, d)) + 0.30 * ramp(0.2, 5.4, d);
              const roll = noise(wx * 0.37, s * 0.31) * 0.035 * ramp(0.7, 3.2, d);
              // Lalla Setti: rocky cliff rises on +x, valley falls away on -x toward Tlemcen
              const cliff = side > 0 ? ramp(3, 26, d) * (7.5 + 3.5 * noise(wx * 0.05, s * 0.045)) + ramp(26, 65, d) * 9.0
                                     : -ramp(2.5, 30, d) * (16 + 7 * noise(wx * 0.04, s * 0.038)) - ramp(30, 65, d) * 26;
              y = g + roll + cliff + lip;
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
        float shoulderR=smoothstep(0.,.35,d)*(1.-smoothstep(.8,1.6,d));
        float gravR=smoothstep(0.,.07,d)*smoothstep(.30,.72,grav);
        vec3 b=mix(vec3(.030,.052,.020)+vec3(.012,.010,0.)*step(.5,grav),vec3(.058,.055,.052),tf);
        b=mix(b,vec3(.20,.16,.11),shoulderR);
        b=mix(b,vec3(.16,.135,.105),gravR);
        b=mix(b,vec3(.52,.54,.56)*.8,dryBand(-.42,-.18,d,.02)*tf);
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
      float shoulderMask=smoothstep(-.02,.30,d)*(1.-smoothstep(1.0,2.2,d));
      float dirtMask=smoothstep(.3,1.2,d)*(1.-smoothstep(3.,7.,d));
      float grassMask=(1.-tarmac)*(1.-dirtMask)*(1.-shoulderMask);
      float edgeLine=dryBand(-.42,-.18,d,.025)*tarmac;
      float centreDash=dryBand(-.075,.075,x,.02)*tarmac*step(mod(s,9.),4.5);
      float lineMask=max(edgeLine,centreDash);
      // start / finish chequered bands (station 0 and the wrap station ${FIN})
      float slA=s,slB=s-${FIN};
      float bandA=1.-smoothstep(.40,.46,abs(slA)),bandB=1.-smoothstep(.40,.46,abs(slB));
      float startBand=0.;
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
      // worn dirt shoulder beside the asphalt
      float stripe=mod(floor(s/2.4+(x<0.?0.:.5)),2.);
      vec3 shoulderCol=mix(vec3(.20,.16,.11),vec3(.26,.21,.14),stripe);
      shoulderCol*=.80+.26*(fine.b+.5)+.12*(micro.b+.5);
      shoulderCol=mix(shoulderCol,vec3(.21,.17,.14),smoothstep(.06,.30,mid.a+.15)*.42);
      // dry dirt verge and grass
      vec3 dirtCol=mix(vec3(.13,.11,.085),vec3(.30,.26,.20),clamp(micro.b+.5,0.,1.));
      dirtCol*=.70+.40*(fine.b+.5);
      float blade=clamp(fine.b*.5+micro.b*.5+.5,0.,1.);
      vec3 grassCol=mix(vec3(.055,.052,.026),vec3(.10,.095,.045),blade);
      grassCol*=.72+.42*(big.b+.5);
      grassCol=mix(grassCol,vec3(.16,.11,.07),smoothstep(.02,.28,mid.b)*.55*smoothstep(4.,18.,d));
      vec3 base=asphalt*tarmac;
      base=mix(base,shoulderCol,shoulderMask);
      base=mix(base,dirtCol,dirtMask);
      base=mix(base,grassCol,grassMask);
      base=mix(base,vec3(.52,.54,.56)*(.62+.38*agg),lineMask);
      base=mix(base,vec3(.58,.60,.62),startBand*tarmac);
      // ---------------- water: sheets, puddles in the ruts, pools on the verge
      float pn=big.b*.85+mid.b*.55+fine.b*.22+.22*farN.b;
      float puddle=0.;
      float edgePool=0.;
      puddle=max(puddle,edgePool*.82);
      puddle*=tarmac*(1.-lineMask*.6);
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
      gloss*=tarmac; // shoulders and grass are matte
      gloss=clamp(gloss+.05*shoulderMask+.16*grassMask*(1.-gpool),0.,.98);
      gloss*=1.-.55*water*(dirtMask+grassMask);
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
      // white road paint throws back a little of the glare
      lit+=base*fres*.30*(.4+.6*gloss);
      gl_FragColor=vec4(winterFog(lit,P),1.);
      #include <colorspace_fragment>
    }`;

const DRESS_CALL =
  `    const roadSurface = updRoad.surface;\n` +
  `    if (typeof window.__lallaDress === "function") window.__lallaDress({ worldEnd, T, scene: world, roadX, roadLevel, roadAt, roadSurface, roadSlope, roadTilt, trackDistance, roadStation, routeLength, finishStation, lallaRow, lallaGladeWidth, lallaGlades, lallaBends, lallaShoulders, lallaVerges, lallaPit, lightUniforms, WORLD_LIGHT });\n`;

const LALLA_BLOCK = `      const lalla = window.__lallaState = { lap: 1, laps: ${LAPS}, lapStart: 0, last: null, best: null, state: "", progress: 0 };
      const lallaWrapDx = roadX(0) - roadX(finishStation);
      function lallaCarry() {
        const lt = car.t - lalla.lapStart;
        lalla.last = lt;
        if (!lalla.best || lt < lalla.best) lalla.best = lt;
        if (lalla.lap >= lalla.laps) {
          lalla.state = "final";
          lalla.progress = 1;
          window.__lallaHud?.flash(lalla.lap, lalla.laps, lt, true);
          finish();
          return;
        }
        car.s -= finishStation;
        car.x += lallaWrapDx;
        car.distance = trackDistance(car.s);
        for (const tr of tracker) {
          if (tr.s !== undefined) tr.s -= finishStation;
          if (tr.x !== undefined) tr.x += lallaWrapDx;
          if (tr.distance !== undefined) tr.distance = trackDistance(max(0, tr.s));
        }
        lalla.lap += 1;
        lalla.lapStart = car.t;
        lalla.progress = 0;
        window.__lallaHud?.flash(lalla.lap, lalla.laps, lt);
      }
      window.__lallaClock = () => ({
        show: mode === "run" && showHUD && !car.crashing,
        lap: lalla.lap,
        laps: lalla.laps,
        cur: max(0, car.t - lalla.lapStart),
        last: lalla.last,
        best: lalla.best,
        total: car.t,
        progress: driveClamp(car.distance / routeLength, 0, 1),
        state: lalla.state
      });
      window.__lallaHud?.create();
`;

// ------------------------------------------------------------------ arcade drift assist controller
// Pure function source, injected into the winter engine before stepCar and
// unit-tested directly (tools/lalla-drift-test.mjs). Sign conventions from the
// engine: beta = atan2(v, |u|); drift side = sign(beta); yawRate sign is
// opposite the side; raw steer positive toward the side = counter-steer.
// Controller: hold slip angle at a target (35-45 deg), latched while handbrake held, with a yaw-rate PD loop
// (torque M) plus a lateral force L driving beta to target; yaw is capped so
// the car cannot spin past ~50 deg while active. Steering into the bend
// tightens/raises the angle, counter-steer unwinds, throttle widens/sustains,
// lift tightens. Exit decays the target to 0 for smooth grip recovery.
// Road-following (inp.road from the route centreline): while drifting, the
// velocity vector is steered toward a lookahead point on the centreline
// (look = clamp(spd*1.2, 15, 45) m, curvature feedforward), offset sideways
// by the player's steer input mapped to a lane target (-2.5..+2.5 m), so
// steering chooses the line inside the road. Body heading target = travel
// direction - slip target: nose stays angled, travel follows the road. A
// soft-wall force near |offset| = halfWidth-1 m redirects velocity along
// the tangent so the car cannot drift outside; the same wall at reduced
// strength prevents edge departure in normal driving (otherwise free).
// Off (settings toggle) => blend forced 0, zero forces: exact v2 physics.
export const DRIFT_ASSIST_SRC = `
    function lallaDriftAssist(c, inp, h2) {
      const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
      const st = c.__lallaDrift || (c.__lallaDrift = { active: false, side: 0, blend: 0, exitT: 0, target: 0, steerSm: 0, lane: 0 });
      const out = { M: 0, L: 0, F: 0, blend: 0, active: false, target: 0, turn: 0, capSpd: 0, lane: st.lane || 0, off: 0, wall: 0 };
      const mass = 1445, Iz = 2480;
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      const spd = inp.spd;
      const raw = clamp(inp.raw || 0, -1, 1);
      // Road-frame geometry (optional; absent in older unit tests).
      // Corridor: x = roadX(s) + off, heading angle from +s axis toward +x.
      const rd = inp.road || null;
      let road = null;
      if (rd && c.body !== undefined) {
        const inv = 1 / Math.hypot(1, rd.k);
        const offN = rd.off * inv; // true lateral offset from centreline
        const phiVel = c.body + c.beta; // velocity direction
        const vN = spd * Math.sin(phiVel - Math.atan(rd.k)); // outward normal velocity (+ = toward +off edge)
        road = { offN, phiVel, vN, inv };
        out.off = offN;
      }
      // Soft wall: inward accel as |offset| approaches halfWidth-1 m.
      const wallAccel = (strength) => {
        if (!road) return 0;
        const limit = (rd.half || 4.86) - 1.0;
        const excess = Math.abs(road.offN) - (limit - 1.36);
        if (excess <= 0) return 0;
        const outward = Math.max(0, Math.sign(road.offN) * road.vN);
        return -Math.sign(road.offN) * clamp(excess * 14 + outward * 4.0, 0, 24) * strength;
      };
      // Convert a road-normal accel to car-frame L/F components.
      const normalToCar = (aN) => {
        const nx = road.inv, ns = -rd.k * road.inv; // road normal in (x,s)
        const cb = Math.cos(c.body), sb = Math.sin(c.body);
        return { L: aN * (nx * cb - ns * sb), F: aN * (nx * sb + ns * cb) };
      };
      // Keyboard steer is binary (+-1): smooth it into a progressive input.
      // Slew-limited so a tapped key gives partial steer, held key full steer.
      const slew = (Math.abs(raw) > Math.abs(st.steerSm) && Math.sign(raw) === Math.sign(st.steerSm || raw) ? 2.2 : 4.0) * h2;
      st.steerSm += clamp(raw - st.steerSm, -slew, slew);
      if (!inp.on || inp.reverse || inp.crashing || spd < 3.5 || inp.brake > 0.55) {
        st.active = false; st.blend = 0; st.exitT = 0; st.target = 0;
        return out;
      }
      if (!st.active) {
        // Arcade entry, no pre-slip needed. Keyboard: Space+steer, or full W+full steer.
        const handEntry = inp.hand > 0.15 && Math.abs(raw) > 0.15 && spd > 5;
        const powerEntry = inp.gas > 0.85 && Math.abs(raw) > 0.85 && spd > 8;
        const slideEntry = inp.hand > 0.15 && Math.abs(c.beta) > 0.18 && spd > 5;
        if (!handEntry && !powerEntry && !slideEntry) {
          // Normal driving stays free; only edge prevention near the road edge.
          const aWall = wallAccel(0.55);
          if (aWall) {
            const w = normalToCar(aWall);
            out.L = mass * w.L; out.F = mass * w.F; out.wall = aWall;
          }
          return out;
        }
        st.active = true;
        st.side = Math.abs(c.beta) > 0.09 ? Math.sign(c.beta) : -Math.sign(raw);
        st.exitT = 0;
        st.steerSm = raw * 0.55;
      }
      const side = st.side;
      const steerInto = clamp(-side * st.steerSm, -1, 1); // + into bend, - counter-steer
      // Latched while Space/handbrake held: never exits mid-drift.
      // Exit only: handbrake released AND (counter-steer or straighten), or crawl speed.
      const wantExit = spd < 4 ||
        (inp.hand < 0.12 && (steerInto < -0.35 || Math.abs(raw) < 0.15));
      st.exitT = wantExit ? st.exitT + h2 : 0;
      const exiting = st.exitT > 0.2;
      if (exiting && Math.abs(c.beta) < 0.07) {
        st.active = false; st.blend = 0; st.exitT = 0; st.target = 0;
        return out;
      }
      st.blend = clamp(st.blend + h2 * (exiting && Math.abs(c.beta) < 0.12 ? -1.6 : 3.2), 0, 1);
      if (st.blend <= 0) { st.active = false; return out; }
      // Slip target 35-45deg: base 35.5, +steer-into, +gas, -counter-steer.
      let target = 0.62 + 0.14 * Math.max(0, steerInto) + 0.05 * inp.gas - 0.18 * Math.max(0, -steerInto);
      target = clamp(target, 0.52, 0.78);
      // Ramp the angle in/out smoothly instead of snapping to target.
      target = st.target + clamp(target - st.target, -h2 * 1.5, h2 * 1.5);
      if (exiting) target = Math.max(0, st.target - h2 * 1.8);
      st.target = target;
      const betaT = side * target;
      const e = betaT - c.beta;
      // Bend turn rate follows smoothed steer clearly: more steer = tighter radius.
      const turn = clamp(0.30 + 0.48 * Math.max(0, steerInto) + 0.08 * inp.gas - 0.16 * Math.max(0, -steerInto), 0.10, 0.85)
        * clamp(spd / 16, 0.5, 1.05);
      let yawDes = -side * turn - 2.2 * e;
      if (exiting) yawDes = clamp(yawDes, -0.22, 0.22) - 0.9 * c.beta;
      let aRoadLat = (-side) * spd * turn * 0.55; // centripetal term (no road data)
      let aRoadFwd = 0;
      let driftKappa = null; // road curvature, set in the road branch for the speed governor
      if (road) {
        // Lane target: steer chooses the line inside the road. Frozen while
        // counter-steering so the exit does not yank the target across.
        if (steerInto > -0.2) {
          const laneT = clamp(st.steerSm, -1, 1) * 2.5;
          st.lane += clamp(laneT - st.lane, -1.1 * h2, 1.1 * h2);
        }
        out.lane = st.lane;
        // Lookahead point on centreline, shifted by lane target along normal.
        const dx = rd.dx + st.lane * rd.nx, ds = rd.ds + st.lane * rd.ns;
        const phiDes = Math.atan2(dx, ds); // desired travel direction
        const ePhi = wrap(phiDes - road.phiVel);
        // Curvature feedforward from slope change over the lookahead.
        const kappa = driftKappa = (rd.kA - rd.k) / Math.max(rd.look, 1) / Math.pow(1 + rd.k * rd.k, 1.5);
        const ff = clamp(spd * kappa, -0.8, 0.8);
        // Body heading target: nose angled by slip target from travel direction.
        const bodyDes = phiDes - betaT;
        yawDes = ff + 2.0 * wrap(bodyDes - c.body);
        if (exiting) yawDes = clamp(yawDes, -0.65, 0.65);
        // Lateral accel perpendicular to velocity steers travel along road:
        // lookahead direction + curvature feedforward + lateral offset PD
        // toward the lane target (bounds offset even if slip forces bias it).
        const aPerp = clamp(spd * (ff + 3.0 * ePhi) - 7.0 * (road.offN - st.lane) - 2.8 * road.vN, -18, 18);
        aRoadLat = aPerp * Math.cos(c.beta);
        aRoadFwd = -aPerp * Math.sin(c.beta);
        // Soft wall on top, full strength while drifting.
        const aWall = wallAccel(1);
        if (aWall) {
          const w = normalToCar(aWall);
          aRoadLat += w.L; aRoadFwd += w.F; out.wall = aWall;
        }
        out.turnRoad = ff + 2.2 * ePhi;
      }
      yawDes = clamp(yawDes, -0.85, 0.85); // yaw cap: no spin
      // Strong authority vs tyre forces + cancel engine yaw damping while active.
      out.M = (clamp(Iz * 11 * (yawDes - c.yawRate), -17000, 17000) + c.yawRate * 1100) * st.blend;
      let aLat = clamp((exiting ? 6.5 : 4.0) * e * Math.max(spd, 6) * 0.16 + aRoadLat, road ? -16 : -12, road ? 16 : 12);
      if (Math.abs(c.beta) > 0.87) aLat = clamp(aLat - Math.sign(c.beta) * 7, road ? -17 : -13, road ? 17 : 13);
      out.L = mass * aLat * st.blend;
      // Speed sustain: holding Space cuts engine drive 98% in the engine, so
      // push forward hard enough that the drift does not bog down to exit speed.
      const sustain = exiting ? 0.6 * inp.gas
        : 2.6 * inp.gas + (inp.hand > 0.12 ? 1.9 : 0) + Math.max(0, 13 - spd) * 0.16;
      // Speed governor: sustain the drift, but cap 40-55 km/h by road
      // curvature ahead (tighter bend = slower; steer-based fallback with
      // no road data) and gently auto-brake a too-fast entry instead of
      // pushing wide into the trees.
      const capSpd = driftKappa !== null
        ? clamp(15.3 - Math.abs(driftKappa) * 190, 11.1, 15.3)
        : clamp(15.3 - 3.8 * Math.max(0, steerInto), 11.5, 15.3);
      const governed = exiting ? sustain : Math.min(sustain, clamp((capSpd - spd) * 0.35, -3.0, sustain));
      out.F = mass * (governed + aRoadFwd) * st.blend;
      out.turn = turn; out.capSpd = capSpd;
      out.blend = st.blend;
      out.active = st.blend > 0.2 && !exiting;
      out.target = target;
      return out;
    }
`;

const MENU_CSS =
  "<style id=\"lalla-base-css\">" +
  ".fireMenu #fireSprint{display:none!important}" +
  ".fireMenu.pickingTrack #intro #chooseMode{grid-template-columns:minmax(0,1fr)}" +
  ".fireMenu.pickingTrack #intro #chooseMode:after{display:none}" +
  // The north/home title draws a painted "-34°" SVG via ::before: show the real heading text instead.
  "html body.fireMenu.north.home #intro h1[dir]{color:#fffefa!important;text-shadow:0 2px 17px #000b!important}" +
  "html body.fireMenu.north.home #intro h1[dir]::before{display:none!important}" +
  "</style>\n";

export function applyLalla(htmlInput, { log = true } = {}) {
  let html = htmlInput.replace(/\r\n/g, "\n");
  const note = (name) => { if (log) console.log("lalla patched", name, html.length); };

  function expectCount(name, find, expected) {
    let n = 0, i = 0;
    while ((i = html.indexOf(find, i)) >= 0) { n++; i += find.length; }
    if (n !== expected) throw new Error("lalla patch " + name + ": expected " + expected + " occurrence(s), found " + n + " :: " + JSON.stringify(find.slice(0, 100)));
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
    if (b < 0) throw new Error("lalla patch " + name + ": end anchor not found after start");
    html = html.slice(0, a) + replacement + html.slice(b);
    note(name);
  }
  // The older (non-winter) engine earlier in the file shares some road/physics code.
  // Winter-scoped anchors therefore patch the LAST occurrence (the winter engine is last).
  function replaceWinter(name, find, replace) {
    let n = 0, i = 0, last = -1;
    while ((i = html.indexOf(find, i)) >= 0) { n++; last = i; i += find.length; }
    if (n !== 1 && n !== 2) throw new Error("lalla patch " + name + ": expected 1 or 2 occurrence(s), found " + n + " :: " + JSON.stringify(find.slice(0, 100)));
    html = html.slice(0, last) + replace + html.slice(last + find.length);
    note(name + " x" + n);
  }

  // ------------------------------------------------------------------ (l) title / menu text
  {
    const m = html.match(/<title>[^<]*<\/title>/);
    if (!m) throw new Error("lalla title not found");
    html = html.replace(m[0], "<title>Lalla Setti · Tlemcen</title>");
    note("title");
  }
  replaceOnce("apple title", '<meta name="apple-mobile-web-app-title" content="−34°">', '<meta name="apple-mobile-web-app-title" content="Lalla Setti">');
  replaceOnce("document.title", "   document.title='−34° · '+tr('Ралли и спринт')+' · v119 · Pioneer';", "   document.title='Lalla Setti · Tlemcen';");
  replaceAll("h1 text", '<h1 dir="ltr">−34°</h1>', '<h1 dir="ltr">LALLA SETTI</h1>', 1);
  replaceOnce("chooseSprint static", "Спринт · 2,28 км</button>", "Дорога · 3,55 км</button>");
  replaceOnce("pause tag", '<div id="pauseMode" class="tag">−34° &nbsp; / &nbsp; 2,28 км</div>', '<div id="pauseMode" class="tag">Lalla Setti road &nbsp; / &nbsp; 3,55 км</div>');
  replaceAll("intro title var", 'title.textContent = "\\u221234\\xB0";', 'title.textContent = "LALLA SETTI";', 2);
  replaceAll("chooseSprint label",
    'get("chooseSprint").innerHTML = symbol("M22 7 42 27 22 47 M42 7 62 27 42 47 M62 7 82 27 62 47") + "<span>\\u0421\\u043F\\u0440\\u0438\\u043D\\u0442</span>";',
    'get("chooseSprint").innerHTML = symbol("M22 7 42 27 22 47 M42 7 62 27 42 47 M62 7 82 27 62 47") + "<span>\\u0413\\u043E\\u043D\\u043A\\u0430</span>";', 2);
  replaceOnce("track winterSprint",
    '["winterSprint", "\\u0417\\u0438\\u043C\\u043D\\u044F\\u044F \\u043D\\u043E\\u0447\\u044C", 2.5, "M48 4v46M41 10l7 6 7-6M41 44l7-6 7 6M28 15.5l40 23M30 25l8-4.5-1-9M59 42.5l-1-9 8-4.5M28 38.5l40-23M30 29l8 4.5-1 9M59 11.5l-1 9 8 4.5"]',
    '["winterSprint", "Lalla Setti road", 3.55, "M30 6v42M30 9h38l-9 10 9 10H30M22 15l-4 8M15 22l-4 8M22 31l-4 8"]');
  replaceOnce("winterSprint size label",
    '            get("winterSprint").querySelector("small").textContent = unitText(2.5, "\\u043A\\u043C");\n',
    '            get("winterSprint").querySelector("small").textContent = unitText(3.55, "\\u043A\\u043C");\n');
  replaceOnce("aria-controls", 'get("chooseSprint").setAttribute("aria-controls", "winterSprint fireSprint");', 'get("chooseSprint").setAttribute("aria-controls", "winterSprint");');
  replaceAll("sign text", 'brush.fillText("\\u221234\\xB0", 0, 47.55, 32.2);', 'brush.fillText("LALLA SETTI", 0, 47.55, 32.2);', 2);
  replaceOnce("wheel panel title", '<div class="swTop"><b>\\u221234\\xB0</b>', '<div class="swTop"><b>LALLA SETTI</b>');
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
    if (b < 0) throw new Error("lalla patch writeRow: end anchor not found");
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
    if (a < 0) throw new Error("lalla patch road fragment shader: winter copy not found");
    if (a > end) throw new Error("lalla patch road fragment shader: unexpected order");
    html = html.slice(0, a) + "      const fragmentShader = `" + DRY_FRAG_BODY + "`;\n" + html.slice(end);
    note("road fragment shader");
  }

  // ------------------------------------------------------------------ (d) easy road physics (dry, controlled drift, 6 gears, ~160 km/h)
  // Front mu 1.05, rear 0.85: grippy, rear slides only on handbrake/throttle; lock 0.85.
  replaceWinter("mu road",
    "        const mu = (0.583 + 0.026 * rut + 0.019 * sin(ws * 0.131) + 9e-3 * sin(ws * 0.333 + off) - 0.157 * loose) * (front ? 1 : 1.034);\n",
    "        const mu = (1.05 + 0.02 * rut - 0.55 * loose) * (front ? 1 : 0.81);\n");
  replaceWinter("brake demand",
    "        const brakeDemand = c.brake * (front ? 0.32 : 0.18) * mass * 7.7;\n",
    "        const brakeDemand = c.brake * (front ? 0.32 : 0.18) * mass * 10;\n");
  replaceWinter("tyre stiffness",
    "        const flex = Math.tanh(angle * (front ? 14 * (1 + 0.066 * set + 0.048 * offGas) : 15.5 * (1 + 0.05 * offGas))) * (1 - 0.15 * smoothEdge(0.135, 0.51, abs(angle)));\n",
    "        const flex = Math.tanh(angle * (front ? 20 * (1 + 0.066 * set + 0.048 * offGas) : 15 * (1 + 0.05 * offGas))) * (1 - 0.15 * smoothEdge(0.135, 0.51, abs(angle)));\n");
  replaceWinter("surfaceDrag dry",
    "        const surfaceDrag = (0.014 + 0.047 * loose + (0.025 + 0.075 * smoothEdge(4, 17, spd)) * deep) * fz;\n",
    "        const surfaceDrag = (0.011 + 0.07 * loose + (0.03 + 0.10 * smoothEdge(4, 17, spd)) * deep) * fz;\n");
  replaceWinter("yaw damping",
    "      M -= c.yawRate * (470 + 1700 * sat(abs(c.beta) * 2.5) + max(0, 4 - spd) * 375);\n",
    "      M -= c.yawRate * (850 + 1600 * sat(abs(c.beta) * 2.5) + max(0, 4 - spd) * 375);\n" +
    "      const __look = driveClamp(spd * 1.2, 15, 45), __sA = c.s + __look, __kA = roadSlope(__sA), __nA = 1 / Math.hypot(1, __kA);\n" +
    "      const __da = lallaDriftAssist(c, { raw, gas: c.gas, hand: c.hand, brake: c.brake, spd, reverse, crashing: c.crashing, on: window.__lallaDriftAssistOn !== false, road: { off: c.x - roadX(c.s), k: roadSlope(c.s), kA: __kA, dx: roadX(__sA) - c.x, ds: __look, nx: __nA, ns: -__kA * __nA, look: __look, half: 4.86 } }, h2);\n" +
    "      M += __da.M; L += __da.L; F += __da.F;\n" +
    // Hold gear 2 while the assist is active (Off => __da.active false => exact).
    // Direct set mirroring selectDrive: nextGear must be 2, not 0 (0 = neutral;
    // forwardGears assigns c.gear = c.nextGear mid-shift). gear !== 2 (not just
    // > 2) because the auto box downshifts 2->1 below ~11.3 m/s, inside the
    // 11.1 m/s governor floor; refreshed c.wait blocks forwardGears shifting.
    "      if (__da.active && !reverse && c.gear > 0) { if (c.gear !== 2) { c.gear = c.fromGear = c.nextGear = 2; c.shift = -1; c.manualDownshift = false; } c.wait = max(c.wait, 0.3); }\n" +
    "      if (__da.blend > 0) c.delta += (driveClamp(c.beta * 0.95, -0.62, 0.62) - c.delta) * min(1, __da.blend * 0.85);\n" +
    "      window.__lallaDriftActive = __da.active;\n");
  replaceWinter("drift assist fn",
    "    function stepCar(c, input, h2) {\n",
    DRIFT_ASSIST_SRC + "    function stepCar(c, input, h2) {\n");
  // Analog sliders (window.__lallaAnalog {steer,gas,brake,hand,active}, set by
  // lalla-world.js) merged into the engine input. Anchor occurs twice (older +
  // winter engine); replaceWinter patches the winter copy only. Inactive =>
  // every term reduces to the original keyboard/gamepad expression.
  replaceWinter("analog input merge",
    "        return { steer: k || a, digital: !!k || !gp && !touchLayout?.steering, throttle: max(gas, held, readyGas ? 0.88 : 0), brake: max(brake, key(\"KeyS\", \"ArrowDown\")), handbrake: max(hand, +keys.has(\"Space\")), assist: assisted };\n",
    "        const __an = window.__lallaAnalog, __anOn = !!(__an && __an.active);\n" +
    "        return { steer: k || (__anOn ? __an.steer || 0 : 0) || a, digital: __anOn ? false : !!k || !gp && !touchLayout?.steering, throttle: max(gas, held, readyGas ? 0.88 : 0, __anOn ? __an.gas || 0 : 0), brake: max(brake, key(\"KeyS\", \"ArrowDown\"), __anOn ? __an.brake || 0 : 0), handbrake: max(hand, +keys.has(\"Space\"), __anOn ? __an.hand || 0 : 0), assist: assisted };\n");
  replaceWinter("steering lock",
    "      const low = smoothEdge(0.5, 7, spd), maxLock = 0.066 + 0.497 / (1 + 0.012 * spd * spd);\n",
    "      const low = smoothEdge(0.5, 7, spd), maxLock = 0.08 + 0.52 / (1 + 0.010 * spd * spd);\n");
  replaceWinter("rack speed",
    "      const rackSpeed = 1.72 + 1.08 * recovery + manualCatch * (0.42 + 0.76 * sustainedCatch);\n",
    "      const rackSpeed = 2.2 + 1.08 * recovery + manualCatch * (0.42 + 0.76 * sustainedCatch);\n");
  // 8-speed box toward 320 km/h in gear 8 (rpm scale kept, LCD stays valid)
  replaceWinter("gear ratios",
    "    const gearRatios = [0, 11.45, 7.36, 5.09, 3.98, 3.1];\n    const topSpeedKmh = 150;\n    const upshiftRpm = [0, 5300, 5300, 5300, 4750];\n",
    "    const gearRatios = [0, 10.0, 6.8, 4.9, 3.85, 3.1, 2.75];\n    const topSpeedKmh = 160;\n    const upshiftRpm = [0, 6000, 6000, 6000, 6000, 6000];\n");
  replaceWinter("gear count manual",
    "        if (sequential) {\n          if (input.shiftStep === 1 && c.gear < 5) shiftTo(c, c.gear + 1);\n",
    "        if (sequential) {\n          if (input.shiftStep === 1 && c.gear < 6) shiftTo(c, c.gear + 1);\n");
  replaceWinter("gear count auto",
    "          if (c.gear < 5 && c.speed * 30.15 * gearRatios[c.gear] > upshiftRpm[c.gear]) shiftTo(c, c.gear + 1);\n          else if (c.gear > 1 && c.speed * 30.15 * gearRatios[c.gear - 1] < 3560) shiftTo(c, c.gear - 1);\n",
    "          if (c.gear < 6 && c.speed * 30.15 * gearRatios[c.gear] > upshiftRpm[c.gear]) shiftTo(c, c.gear + 1);\n          else if (c.gear > 1 && c.speed * 30.15 * gearRatios[c.gear - 1] < 3400) shiftTo(c, c.gear - 1);\n");
  replaceWinter("gear count selector",
    "      while (gear > 0 && gear < 5 && !lowerGearSafe(c, gear)) gear++;\n",
    "      while (gear > 0 && gear < 6 && !lowerGearSafe(c, gear)) gear++;\n");
  replaceWinter("engine torque",
    "      const torque = 195 + 43 * bell(c.rpm, 3900, 1880) - 36 * smoothEdge(5450, 6500, c.rpm);\n",
    "      const torque = 260 + 50 * bell(c.rpm, 4200, 2000) - 30 * smoothEdge(5450, 6500, c.rpm);\n");
  replaceWinter("drive cap",
    "      const drive = (reverse ? -1 : 1) * min(5500, torque * ratio * 0.89 / 0.318)",
    "      const drive = (reverse ? -1 : 1) * min(6200, torque * ratio * 0.89 / 0.318)");

  replaceWinter("handbrake lock",
    "        const lock = -0.78 * cap / max(1.7, Math.hypot(lat, long));\n",
    "        const lock = -0.85 * cap / max(1.7, Math.hypot(lat, long));\n");
  // ------------------------------------------------------------------ (e) no precipitation (dry)
  replaceWinter("rain alpha off", "    alpha=.46*smoothstep(.0,.6,q.y-ground)*(1.-smoothstep(27.,48.,length(q-car)))*clear;\n", "    alpha=0.;\n");
  replaceWinter("rain streak alpha off", "   alpha*=clamp(radius/(radius+len)*2.1,.16,1.)*smoothstep(.55,1.42,-v.z);\n", "   alpha=0.;\n");
  // Windshield glass solver off: no droplets/film on a dry golden-hour road.
  replaceWinter("glass droplets off",
    "    function advanceGlass(st, dt) {\n      if (dt > 0) glassSolver?.advance(st, dt);\n    }\n",
    "    function advanceGlass(st, dt) { /* dry road: glass stays clean */ }\n");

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
    "  return exp(-meters*(.0012+.0004*skyGlow+.000004*meters))*\n");
  replaceWinter("fog haze warm", " vec3 haze=vec3(.028,.026,.023)*pow(scatter,34.)*(1.-exp(-len*.044));\n", " vec3 haze=vec3(.18,.09,.035)*pow(scatter,34.)*(1.-exp(-len*.012));\n");
  replaceWinter("fog air warm", " vec3 air=vec3(.00020,.00029,.00044)+clearing*low*vec3(.00155,.00185,.00215);\n", " vec3 air=vec3(.10,.085,.09)+clearing*low*vec3(.20,.10,.04);\n");
  replaceWinter("sky background", "      world.background = skyBase.setRGB(0.035 + 0.104 * sky, 0.044 + 0.106 * sky, 0.061 + 0.109 * sky);\n", "      world.background = skyBase.setRGB(0.36 + 0.16 * sky, 0.34 + 0.12 * sky, 0.42 + 0.14 * sky);\n");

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

  // ------------------------------------------------------------------ (h)/(i) fixtures, flags, Lalla dressing
  replaceWinter("wire poles",
    "      let previous = null;\n      for (let s = -86; s < worldEnd - 12; s += 36) {\n",
    "      let previous = null;\n      for (let s = 0; s < 0; s += 36) {\n");
  replaceWinter("marker wire poles",
    "        for (const [s] of roadLamps) poles.push(trackDistance(s));\n        for (let s = -86; s < worldEnd - 12; s += 36) poles.push(trackDistance(s));\n",
    "        for (const [s] of roadLamps) poles.push(trackDistance(s));\n        for (let s = 0; s < 0; s += 36) poles.push(trackDistance(s));\n");
  replaceWinter("finish flags", "    if (!endless) finishFlags();\n", "    if (!endless && false) finishFlags();\n");
  replaceWinter("lalla dress", "    const roadSurface = updRoad.surface;\n", DRESS_CALL);

  // ------------------------------------------------------------------ (j)/(k) laps, HUD, online off
  replaceWinter("sprint guide/splits stubs",
    "      const sprintGuide = endless ? null : createSprintGuide(get);\n" +
    "      const sprintSplits = endless ? null : createSprintSplits(get);\n",
    "      const sprintGuide = () => {};\n" +
    "      const sprintSplits = { reset() {}, paint() {}, cross() {}, finish() {} };\n");
  replaceWinter("lalla state block",
    "        o.nextGear = c.nextGear;\n      };\n",
    "        o.nextGear = c.nextGear;\n      };\n" + LALLA_BLOCK);
  replaceWinter("restart reset",
    "        lastNote = -1;\n        practice = false;\n",
    "        lastNote = -1;\n        practice = false;\n" +
    "        if (window.__lallaState) {\n" +
    "          const ms = window.__lallaState;\n" +
    "          ms.lap = 1; ms.laps = " + LAPS + "; ms.lapStart = 0; ms.last = null; ms.best = null; ms.state = \"\"; ms.progress = 0;\n" +
    "        }\n");
  replaceWinter("online start",
    '            if (!exportingMovie && (endless || !practice)) rankedRun = onlineBoard.start(endless ? "rally" : "sprint");\n',
    '            if (!exportingMovie && endless) rankedRun = onlineBoard.start("rally");\n');
  replaceWinter("online active",
    '            onlineBoard.active(now, endless ? "rally" : "sprint");\n',
    '            if (endless) onlineBoard.active(now, "rally");\n');

  // ------------------------------------------------------------------ (l) chase camera (E30 exterior, key C / CAM button)
  replaceWinter("chase camera pose",
    "      wc.updateMatrixWorld();\n      cam.updateMatrixWorld();\n",
    "      wc.updateMatrixWorld();\n      cam.updateMatrixWorld();\n" +
    "      window.__lallaChase?.pose({ st, wc, cam, T, renderOriginS, bodyOrientation });\n");
  replaceWinter("chase hide interior",
    "      u.peek.value = +peek;\n",
    "      u.peek.value = +(peek || window.__lallaChaseOn);\n");
  replaceWinter("chase belowDash",
    "      belowDash.visible = !peek;\n",
    "      belowDash.visible = !peek && !window.__lallaChaseOn;\n");
  replaceWinter("chase bonnet cockpit",
    "      drawBonnet(peek);\n      drawCockpit(t, peek);\n",
    "      drawBonnet(peek || window.__lallaChaseOn);\n      drawCockpit(t, peek || window.__lallaChaseOn);\n");
  replaceWinter("chase dial film",
    "      if (!peek) drawDialGlow();\n",
    "      if (!peek && !window.__lallaChaseOn) drawDialGlow();\n");
  replaceWinter("chase film",
    "      if (!peek) flushFilm(t);\n",
    "      if (!peek && !window.__lallaChaseOn) flushFilm(t);\n");

  return html;
}
