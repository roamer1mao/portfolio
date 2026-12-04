const { Engine, Bodies, Body, Composite, Events, Query, Vector } = Matter;

const W = 720, H = 1280;
const THICK = 14, GOAL = 10;
const SUB = 2, DT = 1000 / 60 / SUB;
const SPEED = 6, FORCE = 0.0018, DASH = 22, REACH = 330, WIND = 0.4, PERIOD = 2.2;
const HIGH = 70, CELL = 24, COLS = W / CELL, ROWS = Math.ceil(H / CELL);
const KEY = 'urlchan';
const HP = 3;

const $ = id => document.getElementById(id);
const cv = $('cv');
const ctx = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let save = [];
try {
  const v = JSON.parse(localStorage.getItem(KEY));
  if (Array.isArray(v)) save = v.map(n => [1, 2, 3].includes(n) ? n : 0);
} catch {}

// ステージごとの残り挑戦回数。どれかが 0 になったらゲームオーバー
let hp = {};
try {
  const v = JSON.parse(localStorage.getItem(KEY + 'hp'));
  for (const [k, n] of Object.entries(v ?? {})) if ([0, 1, 2, 3].includes(n)) hp[k] = n;
} catch {}

const left = i => hp[i] ?? HP;
const dead = () => Object.values(hp).includes(0);
const hearts = n => '♥'.repeat(n) + '♡'.repeat(HP - n);

function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
    localStorage.setItem(KEY + 'hp', JSON.stringify(hp));
  } catch {}
}

let engine, lv, num, seen;
let dogs, bees, hives, walls, spikes, water, movers, crumble, rocks;
let state, path, used, line, t, shake, volley, field, mapped, side;

const rect = ([x, y, w, h, a = 0], opt) => Bodies.rectangle(x + w / 2, y + h / 2, w, h, { angle: a, ...opt });

function load(i) {
  num = i;
  lv = levels[i];
  engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
  state = 'ready';
  path = [];
  used = t = shake = mapped = 0;
  volley = 2.2;
  side = flank();
  field = null;
  line = null;
  bees = [];
  clearFx();

  walls = lv.walls.map(r => Object.assign(rect(r, { isStatic: true, friction: 0.9 }), { box: r }));
  spikes = (lv.spikes || []).map(([x, y, w]) => Object.assign(rect([x, y, w, 28], { isStatic: true, label: 'spike' }), { box: [x, y, w, 28] }));
  water = lv.water || [];
  movers = (lv.movers || []).map(m => Object.assign(rect(m.slice(0, 4), { isStatic: true, friction: 1 }), { box: m, home: { x: m[0] + m[2] / 2, y: m[1] + m[3] / 2 } }));
  crumble = (lv.crumble || []).map(c => {
    const b = rect(c.slice(0, 4), { friction: 0.6 });
    Body.setStatic(b, true);
    return Object.assign(b, { box: c });
  });
  rocks = (lv.rocks || []).map(([x, y, r, wait]) => {
    const b = Bodies.circle(x, y, r, { density: 0.004, friction: 0.5, label: 'rock' });
    Body.setStatic(b, true);
    return Object.assign(b, { r, wait });
  });
  dogs = lv.dogs.map(([x, y]) => {
    const b = Bodies.rectangle(x, y, 84, 74, { chamfer: { radius: 26 }, density: 0.002, friction: 0.8, label: 'dog' });
    Body.setInertia(b, Infinity);
    return b;
  });
  hives = lv.hives.map(([x, y, n, gap]) => ({ x, y, left: n, gap, wait: 0.35 }));

  Composite.add(engine.world, [...walls, ...spikes, ...movers, ...crumble]);
  // 描いている間は動かさないので、URLちゃんと岩は離した瞬間に追加する
  Events.on(engine, 'collisionStart', hit);

  $('name').textContent = `${i + 1}. ${lv.name}`;
  $('hint').textContent = lv.hint;
  $('result').hidden = $('select').hidden = true;
  hud();
  if (dead()) panel('ゲームオーバー', 0);
}

function hit({ pairs }) {
  if (state !== 'run') return;
  for (const { bodyA, bodyB, collision } of pairs) {
    const a = bodyA.parent, b = bodyB.parent;
    bump(a, b, collision.supports[0]);
    bump(b, a, collision.supports[0]);
    const dog = a.label === 'dog' ? a : b.label === 'dog' ? b : null;
    if (!dog) continue;
    const other = dog === a ? b : a;
    if (['bee', 'spike', 'rock'].includes(other.label)) lose(dog);
  }
}

// 当たった勢いで煙を出す。見た目だけ
function bump(a, b, at = a.position) {
  if (a.label === 'line') {
    if (b.isStatic && Body.getSpeed(a) > 3 && every('land', 0.3)) pop('puff', at.x, at.y);
    if (b.label === 'bee' && t < b.rush && every('shove', 0.25)) pop('puff', b.position.x, b.position.y, 0.55);
  }
  if (a.label === 'rock' && b.label !== 'bee' && Body.getSpeed(a) > 4 && every('rock', 0.3)) crash(at.x, at.y);
}

function blockers() {
  return [...walls, ...spikes, ...movers, ...crumble, ...dogs, ...rocks,
    ...hives.map(h => Bodies.circle(h.x, h.y, 46))];
}

const clear = (a, b) => !Query.ray(blockers(), a, b, THICK).length;

function start(p) {
  if (state !== 'ready' || dead() || !clear(p, { x: p.x + 1, y: p.y })) return;
  state = 'draw';
  path = [p];
}

function extend(p) {
  if (state !== 'draw') return;
  const last = path[path.length - 1];
  let d = Vector.magnitude(Vector.sub(p, last));
  if (d < 12) return;
  const left = lv.ink - used;
  if (d > left) {
    p = Vector.add(last, Vector.mult(Vector.sub(p, last), left / d));
    d = left;
  }
  if (d < 1 || !clear(last, p)) return;
  path.push(p);
  used += d;
  hud();
}

function release() {
  if (state !== 'draw') return;
  if (used < 30) {
    state = 'ready';
    path = [];
    used = 0;
    hud();
    return;
  }
  line = build(path);
  Composite.add(engine.world, [line, ...dogs, ...rocks]);
  state = 'run';
  // 動き出した時点で減らす。途中で抜けても再読み込みしても戻らない
  hp[num] = left(num) - 1;
  store();
}

function build(pts) {
  const parts = pts.slice(1).map((b, i) => {
    const a = pts[i];
    const d = Vector.sub(b, a);
    return Bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, Vector.magnitude(d) + THICK / 2, THICK,
      { angle: Math.atan2(d.y, d.x), density: 0.002 });
  });
  const body = Body.create({ parts, friction: 0.9, frictionStatic: 1, restitution: 0, label: 'line' });
  // Matter は複合体の慣性に平行軸の分を入れないので足す(入れないと線がくるくる回る)
  if (parts.length > 1) {
    const far = parts.reduce((s, p) => s + p.mass * Vector.magnitudeSquared(Vector.sub(p.position, body.position)), 0);
    Body.setInertia(body, body.inertia + far);
  }
  // 点は重心からの相対で持って、描くときに回す
  body.pts = pts.map(p => Vector.sub(p, body.position));
  return body;
}

// 次にまとまって突っ込む側。穴のある方を選ぶ
function flank() {
  const h = lv.hives[Math.random() * lv.hives.length | 0];
  return Math.sign(h[0] - lv.dogs[0][0]) || (Math.random() < 0.5 ? -1 : 1);
}

function spawn(h) {
  const b = Bodies.circle(h.x + Math.random() * 20 - 10, h.y + 30, 15,
    { density: lv.dash === 0 ? 0.001 : 0.003, friction: 0, frictionAir: 0.01, restitution: 0.4, label: 'bee' });
  b.seed = Math.random() * 100;
  b.turn = 0;
  b.check = t + 0.8;
  b.best = Infinity;
  b.wind = b.rush = 0;
  bees.push(b);
  Composite.add(engine.world, b);
}

// 敵の道しるべ: URLちゃんからの距離を格子で持つ。すき間があれば回り込める
function map() {
  const solid = new Uint8Array(COLS * ROWS);
  const mark = (x1, y1, x2, y2, hits) => {
    for (let r = Math.max(0, y1 / CELL | 0); r <= Math.min(ROWS - 1, y2 / CELL | 0); r++) {
      for (let c = Math.max(0, x1 / CELL | 0); c <= Math.min(COLS - 1, x2 / CELL | 0); c++) {
        if (hits((c + 0.5) * CELL, (r + 0.5) * CELL)) solid[r * COLS + c] = 1;
      }
    }
  };
  const box = (x, y, a, hw, hh) => {
    const c = Math.cos(a), s = Math.sin(a), far = Math.hypot(hw, hh) + CELL;
    mark(x - far, y - far, x + far, y + far, (px, py) =>
      Math.abs((px - x) * c + (py - y) * s) < hw && Math.abs((py - y) * c - (px - x) * s) < hh);
  };
  for (const b of [...walls, ...spikes, ...movers, ...crumble]) box(b.position.x, b.position.y, b.angle, b.box[2] / 2 + 11, b.box[3] / 2 + 11);
  for (const p of line.parts.slice(line.parts.length > 1 ? 1 : 0)) {
    const [a, b] = p.vertices;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    box(p.position.x, p.position.y, Math.atan2(b.y - a.y, b.x - a.x), len / 2 + 11, THICK / 2 + 11);
  }
  for (const r of rocks) mark(r.position.x - r.r - CELL, r.position.y - r.r - CELL, r.position.x + r.r + CELL, r.position.y + r.r + CELL,
    (x, y) => Math.hypot(x - r.position.x, y - r.position.y) < r.r + 11);

  field = new Int16Array(COLS * ROWS).fill(-1);
  const queue = [];
  const visit = (i, d) => {
    if (field[i] < 0 && !solid[i]) field[i] = d, queue.push(i);
  };
  for (const { position: p } of dogs) {
    for (let y = p.y - 44; y <= p.y + 40; y += CELL / 2) {
      for (let x = p.x - 50; x <= p.x + 50; x += CELL / 2) {
        if (x > 0 && x < W && y > 0 && y < H) visit((y / CELL | 0) * COLS + (x / CELL | 0), 0);
      }
    }
  }
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n], c = i % COLS, d = field[i] + 1;
    if (c > 0) visit(i - 1, d);
    if (c < COLS - 1) visit(i + 1, d);
    if (i >= COLS) visit(i - COLS, d);
    if (i < field.length - COLS) visit(i + COLS, d);
  }
}

// 道があれば次に進むマスの向き、なければ null
function route({ x, y }) {
  const c = x / CELL | 0, r = y / CELL | 0;
  if (!field || c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
  let best = field[r * COLS + c], to = null;
  if (best < 0) best = Infinity;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      const d = field[nr * COLS + nc];
      if (d >= 0 && d < best) best = d, to = Math.atan2((nr + 0.5) * CELL - y, (nc + 0.5) * CELL - x);
    }
  }
  return to;
}

function fly(b) {
  let goal = dogs[0].position, near = Infinity;
  for (const d of dogs) {
    const s = Vector.magnitude(Vector.sub(d.position, b.position));
    if (s < near) near = s, goal = d.position;
  }
  const lift = -engine.gravity.y * engine.gravity.scale;
  if (state === 'run') {
    // 突進: 少しためてから一直線に飛ぶ
    if (b.wind) {
      Body.setVelocity(b, { x: 0, y: 0 });
      Body.applyForce(b, b.position, { x: 0, y: b.mass * lift });
      if (t < b.wind) return;
      const a = Math.atan2(goal.y - HIGH - b.position.y, goal.x - b.position.x);
      const v = DASH * (lv.dash ?? 1);
      Body.setVelocity(b, { x: Math.cos(a) * v, y: Math.sin(a) * v });
      b.wind = 0;
      b.rush = t + 0.3;
      return;
    }
    if (t < b.rush) {
      Body.applyForce(b, b.position, { x: 0, y: b.mass * lift });
      return;
    }
  }
  // しばらく近づけてなければ回り込みを試す
  if (t > b.check) {
    const stuck = near > b.best - 12;
    b.turn = stuck && !b.turn ? (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 1.4) : 0;
    b.best = near;
    b.check = t + 0.35 + Math.random() * 0.6;
  }
  const way = near > 80 ? route(b.position) : null;
  // 入れないときは片側に集まる
  if (way === null && near > 80 && lv.dash !== 0) {
    const { x, y } = b.position;
    const over = (x - goal.x) * side < 0 && y > goal.y - 220;
    goal = over ? { x, y: goal.y - 280 } : { x: goal.x + side * 190, y: goal.y - HIGH };
  }
  let a = way === null
    ? Math.atan2(goal.y - b.position.y, goal.x - b.position.x) + b.turn + Math.sin(t * 7 + b.seed) * 0.5
    : way + Math.sin(t * 7 + b.seed) * 0.25;
  if (state === 'won') a = -Math.PI / 2 + Math.sin(b.seed);
  const v = Body.getVelocity(b);
  const push = n => Math.max(-FORCE, Math.min(FORCE, n * 0.0005));
  Body.applyForce(b, b.position, {
    x: b.mass * push(Math.cos(a) * SPEED - v.x),
    y: b.mass * (push(Math.sin(a) * SPEED - v.y) + lift),
  });
}

function tick() {
  if (state === 'ready' || state === 'draw') return;
  for (let i = 0; i < SUB; i++) {
    t += DT / 1000;
    for (const m of movers) {
      const [, , , , dx, dy, per] = m.box;
      const s = Math.sin(t / per * Math.PI * 2);
      Body.setPosition(m, { x: m.home.x + dx * s, y: m.home.y + dy * s }, true);
    }
    for (const c of crumble) if (c.isStatic && t > c.box[4]) Body.setStatic(c, false), crash(c.position.x, c.position.y);
    for (const r of rocks) if (r.isStatic && t > r.wait) Body.setStatic(r, false);
    for (const h of hives) {
      h.wait -= DT / 1000;
      if (h.left && h.wait <= 0) spawn(h), h.left--, h.wait = h.gap;
    }
    if (state === 'run') {
      if (t >= mapped) map(), mapped = t + 0.2;
      // 一斉突進。ためてから全員で飛ぶので、同じ側にまとまると線が倒れる
      if (lv.dash !== 0 && t >= volley) {
        volley += PERIOD;
        last.volley = t;
        const go = bees.filter(b => dogs.some(d => Vector.magnitude(Vector.sub(d.position, b.position)) < REACH));
        for (const b of go) b.wind = t + WIND;
        if (go.length) pop('bang', go.reduce((s, b) => s + b.position.x, 0) / go.length, Math.min(...go.map(b => b.position.y)) - 55);
      }
      if (t >= volley - PERIOD + WIND + 0.3 && t - DT / 1000 < volley - PERIOD + WIND + 0.3) side = flank();
    }
    bees.forEach(fly);
    Engine.update(engine, DT);
  }
  shake *= 0.9;
  tickFx(1 / 60);
  for (const r of rocks) if (!r.wet && wet(r.position)) r.wet = true, dunk(r.position.x, wet(r.position)[1]);
  if (state !== 'run') return;
  // 突進の直後に線が大きく動いたら
  const since = t - last.volley - WIND;
  if (since > 0 && since < 0.5 && Body.getSpeed(line) > 2.2 && every('push', 2)) {
    pop('say', line.position.x, line.bounds.min.y - 60, 1, '押された!');
  }
  for (const d of dogs) {
    const { x, y } = d.position;
    const pool = wet(d.position);
    if (pool) dunk(x, pool[1]);
    if (pool || y > H + 60 || x < -60 || x > W + 60) lose(d, pool);
    if (state !== 'run') break;
  }
  if (state === 'run' && t >= GOAL) win();
  hud();
}

const wet = ({ x, y }) => water.find(([wx, wy, w, h]) => x > wx && x < wx + w && y > wy && y < wy + h);

function lose(dog, pool) {
  if (state !== 'run') return;
  if (!pool) pop('ink', dog.position.x, dog.position.y);
  state = 'lost';
  dog.hurt = true;
  if (!calm) shake = 18;
  hud();
  finish('つながらなくなった…', 0);
}

function win() {
  state = 'won';
  for (const { position: { x, y } } of dogs) pop('ring', x, y), pop('stars', x, y);
  const top = dogs.reduce((a, b) => a.position.y < b.position.y ? a : b).position;
  pop('say', top.x, top.y - 135, 1.1, 'GOOD!');
  const n = used <= lv.ink * 0.6 ? 3 : used <= lv.ink * 0.8 ? 2 : 1;
  save[num] = Math.max(save[num] || 0, n);
  delete hp[num];
  store();
  finish(num === levels.length - 1 ? '全ステージ制覇！' : 'まもれた！', n);
}

const star = n => '★'.repeat(n) + '☆'.repeat(3 - n);

function finish(msg, n) {
  const run = engine;
  setTimeout(() => {
    if (engine !== run) return;
    panel(dead() ? 'ゲームオーバー' : msg, n);
  }, 700);
}

function panel(msg, n) {
  $('msg').textContent = msg;
  $('got').textContent = n ? star(n) : dead() ? '開けたステージは最初から' : `のこり ${hearts(left(num))}`;
  $('got').className = n ? 'stars big' : 'life';
  $('again').textContent = dead() ? '1面から' : 'もう一回';
  $('next').hidden = !n || num === levels.length - 1;
  $('result').hidden = false;
}

function hud() {
  const rest = 1 - used / lv.ink;
  $('ink').style.transform = `scaleX(${Math.max(0, rest)})`;
  $('stars').textContent = star(!used || rest >= 0.4 ? 3 : rest >= 0.2 ? 2 : 1);
  $('time').textContent = Math.max(0, GOAL - t).toFixed(1);
  // 動いている間は、減る前の数を出す
  const n = left(num) + (state === 'run' ? 1 : 0);
  $('hp').textContent = hearts(n);
  $('hp').setAttribute('aria-label', `のこり${n}回`);
  if (seen?.num === num && n < seen.n) $('hp').animate(calm ? [] : [{ transform: 'scale(1.7)' }, { transform: 'rotate(-12deg)' }, { transform: 'none' }], 400);
  seen = { num, n };
}

function menu() {
  $('grid').replaceChildren(...levels.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `${i + 1}<small>${save[i] ? star(save[i]) : ''}</small>`;
    b.disabled = i > 0 && !save[i - 1];
    if (i === num) b.className = 'on';
    b.onclick = () => load(i);
    return b;
  }));
  $('result').hidden = true;
  $('select').hidden = false;
}

// ---- 描画 ----

const INK = '#17161a', PAPER = '#f1ece2', CREAM = '#f3efe4', PINK = '#c07a78', BLUE = '#8fa5c6';
const TAU = Math.PI * 2;

// 同じ n ならいつも同じ値(-1〜1)。手描きのぶれに使う
const jit = n => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

const paper = document.createElement('canvas');
paper.width = W;
paper.height = H;
{
  const g = paper.getContext('2d');
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(120,100,70,0.09)' : 'rgba(255,255,255,0.55)';
    g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
}

function trace(pts, close = true) {
  ctx.beginPath();
  pts.forEach(([x, y]) => ctx.lineTo(x, y));
  if (close) ctx.closePath();
}

function pen(color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke();
}

function oval(x, y, rx, ry, fill, a = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, a, 0, TAU);
  ctx.fill();
}

function curve(color, width, x1, y1, cx, cy, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  pen(color, width);
}

function wobbly(w, h, seed, amp = 2.5) {
  const pts = [];
  const side = (x1, y1, x2, y2) => {
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 38));
    for (let i = 0; i < n; i++) {
      const k = seed + pts.length;
      pts.push([x1 + (x2 - x1) * i / n + jit(k) * amp, y1 + (y2 - y1) * i / n + jit(k + 0.5) * amp]);
    }
  };
  side(-w / 2, -h / 2, w / 2, -h / 2);
  side(w / 2, -h / 2, w / 2, h / 2);
  side(w / 2, h / 2, -w / 2, h / 2);
  side(-w / 2, h / 2, -w / 2, -h / 2);
  return pts;
}

function block(b, fill, cracked) {
  const [x, y, w, h] = b.box;
  const seed = x + y * 3 + w;
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  const pts = wobbly(w, h, seed);
  trace(pts);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  for (let i = -w / 2; i < w / 2 + h; i += 22) {
    const len = Math.min(h, 22 + jit(seed + i) * 14);
    ctx.moveTo(i, -h / 2 + 6);
    ctx.lineTo(i - len * 0.7, -h / 2 + 6 + len);
  }
  pen('rgba(40,36,40,0.28)', 2.5);
  if (cracked) {
    trace([[-w / 6, -h / 2], [-w / 10, 0], [-w / 5, h / 2]], false);
    pen(INK, 3);
    trace([[w / 5, -h / 2], [w / 4, 2], [w / 6, h / 2]], false);
    pen(INK, 3);
  }
  ctx.restore();
  trace(pts);
  pen(INK, 5);
  trace(wobbly(w, h, seed + 71, 4));
  pen('rgba(23,22,26,0.45)', 1.5);
  ctx.restore();
}

function drawSpikes(b) {
  const [x, y, w, h] = b.box;
  const pts = [[x, y + h]];
  for (let i = x; i < x + w; i += 30) pts.push([i + 15 + jit(i) * 4, y - 3], [i + 30, y + h - 4 + jit(i + 1) * 3]);
  pts.push([x + w, y + h]);
  trace(pts);
  ctx.fillStyle = INK;
  ctx.fill();
  pen(INK, 3);
}

function drawWater([x, y, w, h], time) {
  const top = (off, lift) => {
    const pts = [];
    for (let i = 0; i <= w; i += 20) pts.push([x + i, y + lift + Math.sin(i / 40 + time * 3 + off) * 6]);
    return pts;
  };
  trace([[x, y + h], ...top(0, 0), [x + w, y + h]]);
  ctx.fillStyle = 'rgba(122,148,194,0.72)';
  ctx.fill();
  for (const [off, lift, width] of [[0, 0, 5], [1.5, 34, 3], [3, 72, 3]]) {
    trace(top(off, lift), false);
    pen('rgba(60,86,138,0.8)', width);
  }
}

function drawRock(r) {
  ctx.save();
  ctx.translate(r.position.x, r.position.y);
  ctx.rotate(r.angle);
  const pts = Array.from({ length: 18 }, (_, i) => {
    const d = r.r + jit(i + r.r) * 3;
    return [Math.cos(i / 18 * TAU) * d, Math.sin(i / 18 * TAU) * d];
  });
  trace(pts);
  ctx.fillStyle = '#b7b4b2';
  ctx.fill();
  pen(INK, 5);
  for (let i = 0; i < 5; i++) curve('rgba(23,22,26,0.4)', 3, -r.r * 0.6 + i * 9, r.r * 0.25, -r.r * 0.3 + i * 9, r.r * 0.4, -r.r * 0.4 + i * 9, r.r * 0.65);
  ctx.restore();
}

function drawHole(h, i, f, time) {
  ctx.save();
  ctx.translate(h.x, h.y);
  oval(0, 0, 36, 33, INK);
  for (let k = 0; k < 7; k++) {
    const seed = f * 7 + k * 13 + i * 101;
    ctx.beginPath();
    ctx.ellipse(jit(seed) * 5, jit(seed + 1) * 5, 40 + jit(seed + 2) * 8, 34 + jit(seed + 3) * 7,
      k * 0.9 + time * (calm ? 0 : 0.6), 0, TAU * 0.82);
    pen(INK, 2 + (k % 3) * 1.5);
  }
  for (const [x, y, s] of [[-12, -8, 1], [14, 10, 0.7], [11, -17, 0.5]]) {
    if (!calm && Math.sin(time * 2.3 + x + i) > 0.94) continue;
    oval(x - 6 * s, y, 4.5 * s, 5.5 * s, CREAM, 0.4);
    oval(x + 6 * s, y, 4.5 * s, 5.5 * s, CREAM, -0.4);
  }
  ctx.restore();
}

// 当たりは半径15の円。毛と耳はその外まで出す
function drawFoe(b, f) {
  const seed = b.seed * 31 + f * 17;
  const goal = dogs[0].position;
  const look = Math.atan2(goal.y - b.position.y, goal.x - b.position.x);
  const lx = Math.cos(look), ly = Math.sin(look);
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  const wind = state === 'run' && b.wind, rush = state === 'run' && t < b.rush;
  if (rush) {
    const v = Body.getVelocity(b), a = Math.atan2(v.y, v.x);
    ctx.save();
    ctx.rotate(a);
    for (const [y, len, w] of [[-13, 24, 2.5], [0, 38, 4], [13, 28, 3]]) curve('rgba(23,22,26,0.65)', w, -20, y, -24 - len / 2, y * 1.7 - 5, -24 - len, y * 1.2 + 6);
    ctx.restore();
  }
  if (wind) {
    if (!calm) ctx.translate(jit(seed + f) * 3 + Math.sin(t * 150) * 2.5, 0);
    curve('#b4413c', 3, -9, -33, 0, -30, 9, -33);
    curve('#b4413c', 3, 0, -42, 0, -39, 0, -36);
  }
  ctx.scale(1.12, 1.12);
  const fur = Array.from({ length: 22 }, (_, i) => {
    const a = i / 22 * TAU - Math.PI / 2;
    const d = (i % 2 ? 14 : 18.5) + jit(seed + i) * 2.5;
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
  // 耳
  fur[19] = [-14 + jit(seed + 40) * 1.5, -26];
  fur[3] = [14 + jit(seed + 41) * 1.5, -26];
  trace(fur);
  ctx.fillStyle = INK;
  ctx.fill();
  pen(INK, 1.5);

  const ex = lx * 3, ey = ly * 2;
  if (state === 'won') {
    ctx.beginPath();
    for (const s of [-6, 6]) {
      ctx.moveTo(s - 3, -7), ctx.lineTo(s + 3, -1);
      ctx.moveTo(s + 3, -7), ctx.lineTo(s - 3, -1);
    }
    pen(CREAM, 2.2);
  } else {
    for (const s of [-1, 1]) {
      oval(ex + s * 6, ey - 3, 5.6, wind || rush ? 2.8 : 5, CREAM, s * 0.25);
      oval(ex + s * 5.4 + lx * 2, ey - 2.5 + ly * 1.5, 1.7, 1.9, INK);
    }
    // つり目
    trace([[ex - 12, ey - 11], [ex - 1, ey - 5.5], [ex, ey - 8], [ex + 1, ey - 5.5], [ex + 12, ey - 11]], false);
    pen(INK, 3.2);
  }

  ctx.beginPath();
  ctx.moveTo(ex - 10, ey + 4);
  ctx.quadraticCurveTo(ex, ey + 8, ex + 10, ey + 4);
  ctx.quadraticCurveTo(ex, ey + 18, ex - 10, ey + 4);
  ctx.fillStyle = CREAM;
  ctx.fill();
  trace([[ex - 8, ey + 7], [ex - 5, ey + 11], [ex - 2, ey + 8], [ex + 1, ey + 12], [ex + 4, ey + 8], [ex + 7, ey + 10], [ex + 9, ey + 6]], false);
  pen(INK, 1.4);
  if (b.seed % 3 < 1 || state === 'won') {
    oval(ex + 1 + lx * 2, ey + 14, 3.6, 5.5, PINK, -lx * 0.5);
    pen(INK, 1.2);
  }
  ctx.restore();
}

function drawUrl(d, p, f, time) {
  const mood = d.hurt ? 'cry' : state === 'won' ? 'happy' : state === 'run' ? 'scared' : 'idle';
  ctx.save();
  ctx.translate(p.x, p.y);
  oval(0, 37, 48, 7, 'rgba(143,165,198,0.5)');
  if (mood === 'scared' && !calm) ctx.translate(Math.sin(time * 45) * 1.5, 0);

  for (const x of [-27, -9, 11, 28]) {
    oval(x, 31, 7.5, 6, '#fff');
    pen('#2b2b2b', 3);
  }
  ctx.beginPath();
  ctx.moveTo(-6, -32);
  ctx.bezierCurveTo(-9, -39, -4, -47, 3, -45);
  ctx.bezierCurveTo(9, -43, 5, -40, 11, -39);
  ctx.bezierCurveTo(14, -37, 11, -32, 5, -33);
  ctx.bezierCurveTo(31, -33, 43, -17, 43, 4);
  ctx.bezierCurveTo(43, 25, 31, 31, 0, 31);
  ctx.bezierCurveTo(-31, 31, -43, 25, -43, 4);
  ctx.bezierCurveTo(-43, -17, -31, -31, -6, -32);
  ctx.fillStyle = '#fffefb';
  ctx.fill();
  pen('#2b2b2b', 4);
  curve('#dfe4ee', 4, -36, 18, 0, 34, 36, 18);
  oval(28, -19, 5, 3.5, '#dce5f2', 0.6);

  // アドレスバー
  ctx.beginPath();
  ctx.roundRect(-30, 7, 60, 17, 8.5);
  pen('#b4bfd2', 2.5);
  for (const x of [-21, -14]) {
    ctx.beginPath();
    ctx.ellipse(x, 15.5, 5, 4, 0, x < -18 ? 0.6 : Math.PI + 0.6, x < -18 ? TAU - 0.6 : TAU + Math.PI - 0.6);
    pen(BLUE, 2.5);
  }
  curve(BLUE, 2.5, -20, 15.5, -17.5, 15.5, -15, 15.5);

  for (const s of [-1, 1]) oval(s * 27, -3, 7, 4, 'rgba(240,150,150,0.5)');

  const dark = '#2b211e';
  for (const s of [-1, 1]) {
    const x = s * 16;
    if (mood === 'happy') curve(dark, 3, x - 6, -9, x, -19, x + 6, -9);
    else if (mood === 'cry') {
      curve(dark, 3, x - s * 6, -15, x, -11, x + s * 6, -9);
      oval(x + s * 2, -1 + (time * 14 + s * 3) % 8, 3.2, 5, '#9cc4ee');
    } else {
      oval(x, -12, 4.6, 5.4, dark);
      oval(x + 1.5, -14, 1.4, 1.6, '#fff');
    }
  }
  if (mood === 'happy') {
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.lineTo(7, -8);
    ctx.quadraticCurveTo(0, 7, -7, -8);
    ctx.fillStyle = '#d9707a';
    ctx.fill();
    pen(dark, 2.5);
  } else if (mood === 'idle') {
    curve(dark, 2.5, -7, -7, -4, -2, 0, -6);
    curve(dark, 2.5, 0, -6, 4, -2, 7, -7);
  } else {
    trace([[-7, -3], [-3.5, -6], [0, -3], [3.5, -6], [7, -3]], false);
    pen(dark, 2.5);
  }
  if (mood === 'scared') for (const s of [-1, 1]) curve(BLUE, 2.5, s * 49, -22, s * (54 + (f % 2) * 3), -12, s * 49, -3);
  if (mood === 'happy') {
    for (const [x, y] of [[-52, -28], [54, -36], [48, 8]]) {
      trace([[x, y - 9], [x + 2.5, y - 2.5], [x + 9, y], [x + 2.5, y + 2.5], [x, y + 9], [x - 2.5, y + 2.5], [x - 9, y], [x - 2.5, y - 2.5]]);
      ctx.fillStyle = '#f3d98c';
      ctx.fill();
      pen(BLUE, 1.5);
    }
  }
  ctx.restore();
}

// 物理の太さは THICK のまま、中にかすれを入れてクレヨンっぽくする
function stroke(pts) {
  const xy = pts.map(p => [p.x, p.y]);
  trace(xy, false);
  pen(INK, THICK);
  trace(xy.map(([x, y], i) => [x + jit(i) * 4, y + jit(i + 0.3) * 4]), false);
  pen('rgba(23,22,26,0.7)', THICK * 0.4);
  ctx.setLineDash([3, 11, 9, 17, 2, 7]);
  trace(xy.map(([x, y], i) => [x + jit(i + 7) * 3, y + jit(i + 7.3) * 3]), false);
  pen('rgba(241,236,226,0.4)', 2);
  ctx.setLineDash([]);
}

function render(now) {
  const time = now / 1000;
  const f = calm ? 0 : Math.floor(time / 0.12);
  const s = cv.width / W;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.drawImage(paper, 0, 0);
  ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  walls.forEach(w => block(w, '#c9c6c3'));
  movers.forEach(m => block(m, '#b3c0d6'));
  crumble.forEach(c => block(c, '#d9c3a3', true));
  spikes.forEach(drawSpikes);
  hives.forEach((h, i) => drawHole(h, i, f, time));
  // 追加前の URLちゃんと岩は初期位置のまま描く
  rocks.forEach(drawRock);
  dogs.forEach(d => drawUrl(d, d.position, f, time));
  if (line) {
    const c = Math.cos(line.angle), n = Math.sin(line.angle);
    stroke(line.pts.map(p => ({ x: line.position.x + p.x * c - p.y * n, y: line.position.y + p.x * n + p.y * c })));
  } else if (path.length > 1) stroke(path);
  bees.forEach(b => drawFoe(b, f));
  water.forEach(w => drawWater(w, time));
  if (state === 'run') fallLines();
  drawFx();
}

// ---- 入力とループ ----

function point(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}

let finger = null;
cv.addEventListener('pointerdown', e => {
  if (finger !== null || !$('select').hidden) return;
  start(point(e));
  if (state !== 'draw') return;
  finger = e.pointerId;
  cv.setPointerCapture(finger);
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId === finger) extend(point(e));
});
for (const type of ['pointerup', 'pointercancel']) {
  cv.addEventListener(type, e => {
    if (e.pointerId !== finger) return;
    finger = null;
    release();
  });
}

const restart = () => { finger = null; load(num); };
$('retry').onclick = restart;
$('again').onclick = () => {
  if (!dead()) return restart();
  save = [];
  hp = {};
  store();
  load(0);
};
$('next').onclick = () => load(num + 1);
$('menu').onclick = () => {
  if (state === 'draw' || state === 'run') restart();
  if (!dead()) menu();
};
$('close').onclick = () => {
  $('select').hidden = true;
  if (state === 'won' || state === 'lost') $('result').hidden = false;
};
addEventListener('keydown', e => { if (e.key === 'r') restart(); });

new ResizeObserver(() => {
  cv.width = Math.round(cv.clientWidth * Math.min(devicePixelRatio, 2));
  cv.height = Math.round(cv.width * H / W);
}).observe(cv);

let prev = performance.now(), acc = 0;
function loop(now) {
  acc = Math.min(acc + now - prev, 100);
  prev = now;
  while (acc >= 1000 / 60) tick(), acc -= 1000 / 60;
  render(now);
  requestAnimationFrame(loop);
}

const open = levels.findIndex((_, i) => !save[i]);
load(Math.max(0, open));
requestAnimationFrame(loop);
