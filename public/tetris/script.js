const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = {
  I: '#5ef1ff', J: '#6a6dff', L: '#ff9f43', O: '#ffe66d', S: '#4dffb0', T: '#c04dff', Z: '#ff4d8d'
};

const SHAPES = {
  I: [[1, 1, 1, 1]],
  J: [[1, 0, 0], [1, 1, 1]],
  L: [[0, 0, 1], [1, 1, 1]],
  O: [[1, 1], [1, 1]],
  S: [[0, 1, 1], [1, 1, 0]],
  T: [[0, 1, 0], [1, 1, 1]],
  Z: [[1, 1, 0], [0, 1, 1]]
};

const boardCanvas = document.getElementById('board');
const boardCtx = boardCanvas.getContext('2d');
const nextCanvas = document.getElementById('next');
const nextCtx = nextCanvas.getContext('2d');
const next2Canvas = document.getElementById('next2');
const next2Ctx = next2Canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayLabel = document.getElementById('overlayLabel');
const startButton = document.getElementById('startButton');
const pauseButton = document.getElementById('pauseButton');
const bestEl = document.getElementById('best');
const live = document.getElementById('live');

const W = COLS * BLOCK;
const H = ROWS * BLOCK;
const NEXT = 120;
const NEXT2 = 60;
// retina でぼやけないように、描画用のバッファだけ大きくする
const DPR = Math.min(window.devicePixelRatio || 1, 2);
boardCanvas.width = W * DPR;
boardCanvas.height = H * DPR;
boardCtx.scale(DPR, DPR);
nextCanvas.width = NEXT * DPR;
nextCanvas.height = NEXT * DPR;
nextCtx.scale(DPR, DPR);
next2Canvas.width = NEXT2 * DPR;
next2Canvas.height = NEXT2 * DPR;
next2Ctx.scale(DPR, DPR);

function loadBest() {
  try { return Number(localStorage.getItem('tetris.best')) || 0; } catch { return 0; }
}
function saveBest(value) {
  try { localStorage.setItem('tetris.best', value); } catch {}
}

let grid;
let current;
let next;
let score = 0;
let lines = 0;
let level = 1;
let running = false;
let paused = false;
let gameOver = false;
let lastTime = 0;
let dropCounter = 0;
let animationId;
let best = loadBest();

function emptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

// 7 種を 1 袋にして、袋が空になるまで順に出す（同じ形ばかり続かない）
let bag = [];
function randomPiece() {
  if (!bag.length) {
    bag = Object.keys(SHAPES);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  const type = bag.pop();
  const shape = SHAPES[type].map(row => [...row]);
  return { type, shape, x: Math.floor((COLS - shape[0].length) / 2), y: 0 };
}

function resetGame() {
  grid = emptyGrid();
  bag = [];
  score = 0;
  lines = 0;
  level = 1;
  current = randomPiece();
  next = randomPiece();
  dropCounter = 0;
  gameOver = false;
  paused = false;
  running = true;
  updateStats();
  drawNext();
  overlay.classList.remove('visible');
  pauseButton.textContent = 'Ⅱ';
  pauseButton.setAttribute('aria-label', 'Pause game');
  cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(update);
}

function collide(piece, offsetX = 0, offsetY = 0, shape = piece.shape) {
  for (let y = 0; y < shape.length; y++) {
    for (let x = 0; x < shape[y].length; x++) {
      if (!shape[y][x]) continue;
      const newX = piece.x + x + offsetX;
      const newY = piece.y + y + offsetY;
      if (newX < 0 || newX >= COLS || newY >= ROWS) return true;
      if (newY >= 0 && grid[newY][newX]) return true;
    }
  }
  return false;
}

function merge() {
  current.shape.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value && current.y + y >= 0) {
        grid[current.y + y][current.x + x] = current.type;
      }
    });
  });
}

function clearLines() {
  let cleared = 0;
  for (let y = ROWS - 1; y >= 0; y--) {
    if (grid[y].every(Boolean)) {
      grid.splice(y, 1);
      grid.unshift(Array(COLS).fill(null));
      cleared++;
      y++;
    }
  }
  if (cleared) {
    const points = [0, 100, 300, 500, 800];
    score += points[cleared] * level;
    lines += cleared;
    level = Math.floor(lines / 10) + 1;
    updateStats();
  }
}

function spawn() {
  current = next;
  current.x = Math.floor((COLS - current.shape[0].length) / 2);
  current.y = 0;
  next = randomPiece();
  drawNext();
  if (collide(current)) endGame();
}

function move(dx) {
  if (!running || paused || gameOver) return;
  if (!collide(current, dx, 0)) current.x += dx;
}

function softDrop() {
  if (!running || paused || gameOver) return;
  if (!collide(current, 0, 1)) {
    current.y++;
    score += 1;
    updateStats();
  } else {
    merge();
    clearLines();
    spawn();
  }
  dropCounter = 0;
}

function hardDrop() {
  if (!running || paused || gameOver) return;
  let distance = 0;
  while (!collide(current, 0, 1)) {
    current.y++;
    distance++;
  }
  score += distance * 2;
  merge();
  clearLines();
  spawn();
  dropCounter = 0;
  updateStats();
}

function rotate() {
  if (!running || paused || gameOver) return;
  const shape = current.shape;
  const rotated = shape[0].map((_, x) => shape.map(row => row[x]).reverse());
  for (const kick of [0, -1, 1, -2, 2]) {
    if (!collide(current, kick, 0, rotated)) {
      current.x += kick;
      current.shape = rotated;
      return;
    }
  }
}

function togglePause() {
  if (!running || gameOver) return;
  paused = !paused;
  pauseButton.textContent = paused ? '▶' : 'Ⅱ';
  pauseButton.setAttribute('aria-label', paused ? 'Resume game' : 'Pause game');
  live.textContent = paused ? 'ポーズ' : '再開';
  if (paused) {
    overlayLabel.textContent = 'GAME PAUSED';
    overlayTitle.textContent = 'ポーズ';
    startButton.textContent = '再開';
    overlay.classList.add('visible');
  } else {
    overlay.classList.remove('visible');
    lastTime = performance.now();
  }
}

function endGame() {
  gameOver = true;
  running = false;
  const record = score > best;
  if (record) {
    best = score;
    saveBest(best);
  }
  overlayLabel.textContent = record ? 'NEW BEST' : 'GAME OVER';
  overlayTitle.textContent = String(score).padStart(6, '0');
  startButton.textContent = 'もう一度';
  overlay.classList.add('visible');
  updateStats();
  live.textContent = `ゲームオーバー。スコア ${score}${record ? '、ベスト更新' : ''}`;
}

function updateStats() {
  scoreEl.textContent = String(score).padStart(6, '0');
  linesEl.textContent = String(lines);
  levelEl.textContent = String(level).padStart(2, '0');
  bestEl.textContent = String(best).padStart(6, '0');
}

function drawBlock(ctx, x, y, size, type) {
  const color = COLORS[type];
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size, size);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + 2, y + 2, size - 4, 4);
  ctx.fillRect(x + 2, y + 2, 4, size - 4);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(x + size - 5, y + 5, 3, size - 7);
  ctx.fillRect(x + 5, y + size - 5, size - 7, 3);
}

function draw() {
  boardCtx.clearRect(0, 0, W, H);
  boardCtx.fillStyle = '#05000a';
  boardCtx.fillRect(0, 0, W, H);

  boardCtx.strokeStyle = 'rgba(225,0,255,0.1)';
  boardCtx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    boardCtx.beginPath(); boardCtx.moveTo(x * BLOCK, 0); boardCtx.lineTo(x * BLOCK, ROWS * BLOCK); boardCtx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    boardCtx.beginPath(); boardCtx.moveTo(0, y * BLOCK); boardCtx.lineTo(COLS * BLOCK, y * BLOCK); boardCtx.stroke();
  }

  grid.forEach((row, y) => row.forEach((type, x) => {
    if (type) drawBlock(boardCtx, x * BLOCK, y * BLOCK, BLOCK, type);
  }));

  if (current) {
    // 落ちる場所を薄い枠で見せる
    let drop = 0;
    while (running && !collide(current, 0, drop + 1)) drop++;
    if (drop > 0) {
      boardCtx.strokeStyle = COLORS[current.type];
      boardCtx.globalAlpha = 0.5;
      boardCtx.lineWidth = 2;
      current.shape.forEach((row, y) => row.forEach((value, x) => {
        if (value) boardCtx.strokeRect((current.x + x) * BLOCK + 2, (current.y + y + drop) * BLOCK + 2, BLOCK - 4, BLOCK - 4);
      }));
      boardCtx.globalAlpha = 1;
    }
    current.shape.forEach((row, y) => row.forEach((value, x) => {
      if (value) drawBlock(boardCtx, (current.x + x) * BLOCK, (current.y + y) * BLOCK, BLOCK, current.type);
    }));
  }
}

function drawNext() {
  [[nextCtx, NEXT], [next2Ctx, NEXT2]].forEach(([ctx, dim]) => {
    ctx.clearRect(0, 0, dim, dim);
    if (!next) return;
    const size = dim * 22 / NEXT;
    const shapeWidth = next.shape[0].length * size;
    const shapeHeight = next.shape.length * size;
    const startX = (dim - shapeWidth) / 2;
    const startY = (dim - shapeHeight) / 2;
    next.shape.forEach((row, y) => row.forEach((value, x) => {
      if (value) drawBlock(ctx, startX + x * size, startY + y * size, size, next.type);
    }));
  });
}

function update(time = 0) {
  const delta = time - lastTime;
  lastTime = time;
  if (running && !paused) {
    dropCounter += delta;
    const interval = Math.max(100, 800 - (level - 1) * 65);
    if (dropCounter > interval) softDrop();
  }
  draw();
  if (running || !gameOver) animationId = requestAnimationFrame(update);
}

startButton.addEventListener('click', () => {
  if (paused) togglePause();
  else resetGame();
});
pauseButton.addEventListener('click', togglePause);

document.addEventListener('keydown', event => {
  const handled = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' ', 'p', 'P'];
  if (handled.includes(event.key)) event.preventDefault();
  if (event.key === 'ArrowLeft') move(-1);
  else if (event.key === 'ArrowRight') move(1);
  else if (event.key === 'ArrowDown') softDrop();
  else if (event.key === 'ArrowUp') rotate();
  else if (event.key === ' ') { if (!event.repeat) hardDrop(); }
  else if (event.key === 'p' || event.key === 'P') togglePause();
});

const ACTIONS = { left: () => move(-1), right: () => move(1), down: softDrop, rotate, drop: hardDrop };
let repeatTimer;
function stopRepeat() {
  clearTimeout(repeatTimer);
  clearInterval(repeatTimer);
}

// 左・右・下は押しっぱなしで連打する
document.querySelectorAll('[data-action]').forEach(button => {
  const action = button.dataset.action;
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    ACTIONS[action]();
    if (action === 'rotate' || action === 'drop') return;
    stopRepeat();
    repeatTimer = setTimeout(() => { repeatTimer = setInterval(ACTIONS[action], 70); }, 180);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => button.addEventListener(type, stopRepeat));
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  stopRepeat();
  if (running && !paused && !gameOver) togglePause();
});

function resizeCanvas() {
  if (window.innerWidth <= 620) {
    const width = Math.min(300, window.innerWidth - 98);
    boardCanvas.style.width = `${width}px`;
    boardCanvas.style.height = `${width * 2}px`;
    boardCanvas.getBoundingClientRect();
  } else {
    boardCanvas.style.width = '300px';
    boardCanvas.style.height = '600px';
  }
}
window.addEventListener('resize', resizeCanvas);

// Initial state
updateStats();
grid = emptyGrid();
current = null;
next = randomPiece();
draw();
drawNext();
resizeCanvas();
