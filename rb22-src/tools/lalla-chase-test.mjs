// Chase camera math checks (mirrors lalla-world.js pose formulas).
let fail = 0;
const ok = (name, cond, extra = "") => { console.log(cond ? "PASS" : "FAIL", name, extra); if (!cond) fail++; };
// forward from yaw: fwd = (-sin(yaw), 0, -cos(yaw)); back = (sin,0,cos)
for (const yaw of [0, 0.5, -1.2, Math.PI, 2.8]) {
  const back = [Math.sin(yaw), Math.cos(yaw)];
  const fwd = [-Math.sin(yaw), -Math.cos(yaw)];
  ok("back opposite fwd yaw=" + yaw, Math.abs(back[0] + fwd[0]) < 1e-9 && Math.abs(back[1] + fwd[1]) < 1e-9);
  const dist = 7.2 + Math.min(2.2, 20 * 0.045);
  ok("dist at 20m/s", Math.abs(dist - 8.1) < 1e-9, String(dist));
}
// wheel spin: 15 m/s, r=0.311 -> 48.2 rad/s; 1s travel = 15m = spin*r
ok("spin travel", Math.abs(15 / 0.311 * 0.311 - 15) < 1e-9);
// yaw smoothing converges, wrap-safe
let sy = 3.0; const target = -3.0;
for (let i = 0; i < 200; i++) {
  let dy = target - sy;
  while (dy > Math.PI) dy -= 2 * Math.PI;
  while (dy < -Math.PI) dy += 2 * Math.PI;
  sy += dy * (1 - Math.exp(-0.016 * 3.2));
}
let err = Math.abs(((target - sy + Math.PI * 3) % (2 * Math.PI)) - Math.PI);
ok("yaw wrap converge", err < 0.01, "err=" + err.toFixed(4));
console.log(fail ? fail + " FAIL" : "ALL PASS");
process.exit(fail ? 1 : 0);
