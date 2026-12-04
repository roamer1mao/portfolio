// エフェクト。描画の部品(trace, pen, oval, curve, jit)と色は script.js のもの
const YELLOW = '#f6e29a', GRAY = '#bdb8b3', WATER = '#8facde', EDGE = '#2a2730';

let fx = [], last = {};

function clearFx() {
  fx = [];
  last = {};
}

// 同じ種類を続けて出さないための間隔
function every(key, gap) {
  if (t - (last[key] ?? -9) < gap) return false;
  last[key] = t;
  return true;
}

function pop(kind, x, y, s = 1, extra) {
  const bubble = kind === 'bang' || kind === 'say';
  if (calm && !bubble) return;
  const [life, , delay = 0] = KINDS[kind];
  if (bubble) x = Math.max(110, Math.min(W - 110, x)), y = Math.max(70, y);
  fx.push({ kind, x, y, s, life, age: -delay, seed: Math.random() * 100, text: extra });
  if (fx.length > 60) fx.shift();
}

function tickFx(dt) {
  for (const f of fx) f.age += dt;
  fx = fx.filter(f => f.age < f.life);
}

function drawFx() {
  for (const f of fx) {
    if (f.age < 0) continue;
    const p = f.age / f.life;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.s, f.s);
    ctx.globalAlpha = Math.min(1, (1 - p) * 3);
    KINDS[f.kind][1](f, p);
    ctx.restore();
  }
}

const ease = p => 1 - (1 - p) ** 3;

function sparkle(x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r * 0.7, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r * 0.7, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fillStyle = YELLOW;
  ctx.fill();
  pen(EDGE, 2.5);
}

function drop(x, y, a, r, fill) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(r * 1.9, 0);
  ctx.quadraticCurveTo(r * 0.4, r, -r * 0.3, r * 0.9);
  ctx.arc(-r * 0.3, 0, r * 0.9, Math.PI / 2, Math.PI * 1.5);
  ctx.quadraticCurveTo(r * 0.4, -r, r * 1.9, 0);
  ctx.fillStyle = fill;
  ctx.fill();
  pen(EDGE, 2.5);
  ctx.restore();
}

// 丸を重ねて、外側の輪郭だけ残すもこもこ
function cloud(lumps, fill, width = 3.5) {
  for (const pass of [0, 1]) {
    for (const [x, y, r] of lumps) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      if (pass) ctx.fillStyle = fill, ctx.fill();
      else pen(EDGE, width * 2);
    }
  }
}

// 種類: [寿命(秒), 描く関数, 出るまでの遅れ]
const KINDS = {
  puff: [0.6, (f, p) => {
    const g = 0.4 + ease(p) * 0.8;
    cloud([[-18, 4, 13], [0, -8, 18], [19, 1, 14], [2, 9, 15]].map(([x, y, r]) => [x * g, y * g - p * 12, r * g]), GRAY);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI + jit(f.seed + i) * 0.3, d = 20 + ease(p) * 36;
      oval(Math.cos(a) * d, Math.sin(a) * d * 0.7, 3 + jit(f.seed + i + 9), 3 + jit(f.seed + i + 9), '#8f8a87');
    }
  }],
  chips: [0.8, f => {
    for (let i = 0; i < 7; i++) {
      const x = jit(f.seed + i) * 130 * f.age, y = (-140 - jit(f.seed + i + 5) * 70) * f.age + 480 * f.age * f.age;
      oval(x, y, 5.5, 4.5, GRAY, i);
      pen(EDGE, 2);
    }
  }],
  ink: [0.8, (f, p) => {
    const g = ease(p);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU + jit(f.seed + i) * 0.25, d = 42 + g * 34;
      curve(EDGE, 6 - p * 3, Math.cos(a) * d, Math.sin(a) * d,
        Math.cos(a + 0.12) * (d + 14), Math.sin(a + 0.12) * (d + 14), Math.cos(a + 0.2) * (d + 24), Math.sin(a + 0.2) * (d + 24));
      if (i % 2) drop(Math.cos(a - 0.35) * (d + 26), Math.sin(a - 0.35) * (d + 26), a - 0.35, 5.5, '#4a4750');
    }
    sparkle(-70 - g * 14, -12, 12);
    sparkle(72 + g * 14, -26, 10);
  }],
  bang: [0.65, (f, p) => {
    const g = calm ? 1 : Math.min(1, 0.5 + p * 5);
    ctx.scale(g, g);
    trace(Array.from({ length: 18 }, (_, i) => {
      const a = i / 18 * TAU, d = (i % 2 ? 26 : 38) + jit(f.seed + i) * 3;
      return [Math.cos(a) * d, Math.sin(a) * d * 0.92];
    }));
    ctx.fillStyle = '#fbf3cf';
    ctx.fill();
    pen(EDGE, 4);
    curve(EDGE, 9, 3, -16, 1, -7, 0, 3);
    oval(-1, 15, 5, 5, EDGE);
    for (const [x, y, dx, dy] of [[-44, 20, -12, 8], [-46, 4, -14, 1], [40, -28, 10, -9]]) curve(EDGE, 4, x, y, x + dx / 2, y + dy / 2, x + dx, y + dy);
  }],
  say: [1.2, (f, p) => {
    const g = calm ? 1 : Math.min(1, 0.6 + p * 6) + Math.sin(Math.min(1, p * 5) * Math.PI) * 0.12;
    ctx.scale(g, g);
    ctx.font = '700 30px "Noto Sans JP", sans-serif';
    const hw = ctx.measureText(f.text).width / 2 + 8;
    const lumps = [[0, 0, 27]];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      lumps.push([Math.cos(a) * hw, Math.sin(a) * 19, 13 + jit(f.seed + i) * 3]);
    }
    cloud(lumps, '#fffdf6');
    ctx.fillStyle = '#fffdf6';
    ctx.fillRect(-hw, -19, hw * 2, 38);
    ctx.fillStyle = EDGE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.text, 0, 2);
    sparkle(-hw - 24, -30, 11);
    for (const [x, y, dx, dy] of [[-12, -42, -5, -12], [8, -43, 3, -13], [hw + 18, 24, 12, 8]]) curve(EDGE, 3.5, x, y, x + dx / 2, y + dy / 2, x + dx, y + dy);
  }],
  splash: [0.75, (f, p) => {
    const h = Math.sin(Math.min(1, p * 1.3) * Math.PI) * 56 + 6;
    oval(0, 4, 56, 12, 'rgba(143,172,222,0.8)');
    const crown = [[-44, 4]];
    for (let i = 0; i < 5; i++) crown.push([-36 + i * 18, -h * (0.55 + (i % 2 ? 0 : 0.35) + jit(f.seed + i) * 0.1)], [-27 + i * 18, -h * 0.18]);
    crown.push([44, 4]);
    trace(crown);
    ctx.fillStyle = WATER;
    ctx.fill();
    pen(EDGE, 3.5);
    for (let i = 0; i < 7; i++) {
      const vx = (i - 3) * 42 + jit(f.seed + i) * 18, vy = -330 + Math.abs(i - 3) * 38;
      const x = vx * f.age, y = vy * f.age + 430 * f.age * f.age - 14;
      drop(x, y, Math.atan2(vy + 860 * f.age, vx) + Math.PI, 7 + jit(f.seed + i + 3) * 2, WATER);
    }
  }],
  ripple: [1.3, (f, p) => {
    oval(0, 6, 40 + p * 60, 11 + p * 14, 'rgba(143,172,222,0.5)');
    for (const k of [0.25, 0.6, 1]) {
      ctx.beginPath();
      ctx.ellipse(0, 6, (20 + p * 70) * k, (5 + p * 17) * k, 0, 0, TAU);
      pen(EDGE, 2.5);
    }
  }, 0.4],
  bubbles: [1.4, (f, p) => {
    for (let i = 0; i < 6; i++) {
      const x = jit(f.seed + i) * 40 + Math.sin(f.age * 6 + i) * 4, y = 40 - p * (30 + i * 9), r = 4 + (jit(f.seed + i + 4) + 1) * 4;
      oval(x, y, r, r, WATER);
      pen(EDGE, 2.5);
      oval(x - r * 0.3, y - r * 0.35, r * 0.25, r * 0.2, '#fff');
    }
  }, 0.25],
  ring: [1.1, (f, p) => {
    const r = 36 + ease(p) * 90;
    for (const [k, width] of [[1, 9], [0.84, 4]]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * k, p * 2, p * 2 + TAU * 0.93);
      pen(YELLOW, width);
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.35 + p * 2.5;
      oval(Math.cos(a) * r * 1.08, Math.sin(a) * r * 1.08, 4, 4, '#a8a29a');
    }
  }],
  stars: [1.4, (f, p) => {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI + i / 4 * Math.PI + jit(f.seed + i) * 0.3, d = 40 + ease(p) * 52;
      sparkle(Math.cos(a) * d, Math.sin(a) * d, (i === 2 ? 22 : 12) * (1 + Math.sin(f.age * 14 + i) * 0.2));
      curve(EDGE, 3.5, Math.cos(a + 0.25) * d * 0.72, Math.sin(a + 0.25) * d * 0.72,
        Math.cos(a + 0.25) * d * 0.83, Math.sin(a + 0.25) * d * 0.83, Math.cos(a + 0.28) * d * 0.94, Math.sin(a + 0.28) * d * 0.94);
    }
  }],
};

function crash(x, y) {
  pop('puff', x, y);
  pop('chips', x, y);
}

function dunk(x, y) {
  pop('splash', x, y);
  pop('ripple', x, y);
  pop('bubbles', x, y);
}

// 落ちている線の上に出す縦の線
function fallLines() {
  if (calm || !line || line.velocity.y * SUB < 3.5) return;
  const { min, max } = line.bounds;
  for (const [k, len] of [[0.15, 48], [0.5, 66], [0.85, 40]]) {
    const x = min.x + (max.x - min.x) * k;
    curve('rgba(42,39,48,0.75)', 4, x, min.y - 12, x + 2, min.y - 12 - len / 2, x, min.y - 12 - len);
    drop(x + 14, min.y - 24, Math.PI / 2, 4, '#77737b');
  }
}
