const $ = id => document.getElementById(id)
const HUES = [270, 325, 5, 30, 55, 120, 165, 195, 220, 295]
const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]]
const rnd = k => Math.random() * k | 0

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// 1行1匹、同じ列に置かず、隣の行の猫とは斜めでも触れない
function place(n) {
  const cols = []
  const used = new Set()
  const go = r => {
    if (r === n) return true
    for (const c of shuffle([...Array(n).keys()])) {
      if (used.has(c) || (r && Math.abs(c - cols[r - 1]) < 2)) continue
      cols[r] = c
      used.add(c)
      if (go(r + 1)) return true
      used.delete(c)
    }
    return false
  }
  go(0)
  return cols
}

// 猫の位置を種にして、色のブロックをランダムに広げる
function grow(n, cols) {
  const g = Array.from({ length: n }, () => Array(n).fill(-1))
  cols.forEach((c, r) => (g[r][c] = r))
  for (let left = n * n - n; left; left--) {
    const opts = []
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (g[r][c] >= 0) continue
      for (const [dr, dc] of DIRS) {
        const v = g[r + dr]?.[c + dc]
        if (v >= 0) opts.push([r, c, v])
      }
    }
    const [r, c, v] = opts[rnd(opts.length)]
    g[r][c] = v
  }
  return g
}

// 答えの数を数える（cap 個見つかったら打ち切る）
function count(n, g, cap) {
  let k = 0
  const cols = new Set(), regs = new Set()
  const go = (r, prev) => {
    if (r === n) return ++k >= cap
    for (let c = 0; c < n; c++) {
      const v = g[r][c]
      if (cols.has(c) || regs.has(v) || Math.abs(c - prev) < 2) continue
      cols.add(c)
      regs.add(v)
      const stop = go(r + 1, c)
      cols.delete(c)
      regs.delete(v)
      if (stop) return true
    }
    return false
  }
  go(0, -9)
  return k
}

// 色 v のブロックが1つにつながっているか
function joined(n, g, v) {
  const seed = [v, g[v].indexOf(v)]
  const seen = new Set([seed.join()])
  const stack = [seed]
  while (stack.length) {
    const [r, c] = stack.pop()
    for (const [dr, dc] of DIRS) {
      const key = `${r + dr},${c + dc}`
      if (g[r + dr]?.[c + dc] !== v || seen.has(key)) continue
      seen.add(key)
      stack.push([r + dr, c + dc])
    }
  }
  return seen.size === g.flat().filter(x => x === v).length
}

// 境界のマスを隣の色に付け替える。つながりが切れるなら何もしない。付け替えたら元に戻す関数を返す
function nudge(n, g, cols) {
  const r = rnd(n), c = rnd(n)
  const v = g[r][c]
  if (cols[r] === c) return
  const near = DIRS.map(([dr, dc]) => g[r + dr]?.[c + dc]).filter(x => x >= 0 && x !== v)
  if (!near.length) return
  g[r][c] = near[rnd(near.length)]
  if (joined(n, g, v)) return () => (g[r][c] = v)
  g[r][c] = v
}

// 付け替えを繰り返して、答えが1通りになるまで絞る
function make(n) {
  const cols = place(n)
  const g = grow(n, cols)
  let k = count(n, g, 40)
  for (let i = 0; k > 1 && i < 3000; i++) {
    const undo = nudge(n, g, cols)
    if (!undo) continue
    const k2 = count(n, g, 40)
    if (k2 <= k) k = k2
    else undo()
  }
  return k === 1 ? { g, cols } : make(n)
}

const combos = (a, k) => (k ? a.flatMap((x, i) => combos(a.slice(i + 1), k - 1).map(c => [x, ...c])) : [[]])

// 仮置きなしの推理だけで解けるなら、猫の位置を返す
function logical(n, g) {
  const ok = Array.from({ length: n }, () => Array(n).fill(true))
  const used = { r: new Set(), c: new Set(), g: new Set() }
  const of = { r: r => r, c: (r, c) => c, g: (r, c) => g[r][c] }
  const idx = [...Array(n).keys()]
  const found = []
  const live = () => idx.flatMap(r => idx.filter(c => ok[r][c]).map(c => [r, c]))
  const put = (r, c) => {
    found.push([r, c])
    for (const k in of) used[k].add(of[k](r, c))
    for (const i of idx) for (const j of idx) {
      if (i === r && j === c) continue
      if (i === r || j === c || g[i][j] === g[r][c] || (Math.abs(i - r) < 2 && Math.abs(j - c) < 2)) ok[i][j] = false
    }
  }
  const step = () => {
    const cells = live()
    for (const k in of) for (const i of idx) {
      if (used[k].has(i)) continue
      const cs = cells.filter(([r, c]) => of[k](r, c) === i)
      if (cs.length === 1) {
        put(...cs[0])
        return true
      }
    }
    // k 個のブロック（行・列）の候補が k 本の行・列（ブロック）に収まるなら、その外側は消せる
    for (const k of [1, 2]) for (const [a, b] of [['g', 'r'], ['g', 'c'], ['r', 'g'], ['c', 'g']]) {
      for (const set of combos(idx.filter(i => !used[a].has(i)), k)) {
        const lines = new Set(cells.filter(([r, c]) => set.includes(of[a](r, c))).map(([r, c]) => of[b](r, c)))
        if (lines.size > k) continue
        let hit = false
        for (const [r, c] of cells) {
          if (lines.has(of[b](r, c)) && !set.includes(of[a](r, c))) {
            ok[r][c] = false
            hit = true
          }
        }
        if (hit) return true
      }
    }
    return false
  }
  while (step());
  return found.length === n ? found : null
}

// 答えが1通りのまま少しずつ動かして、推理だけで解ける盤面を探す
function fair(n) {
  for (;;) {
    const p = make(n)
    for (let i = 0; i < 300; i++) {
      if (logical(n, p.g)) return p
      const undo = nudge(n, p.g, p.cols)
      if (undo && count(n, p.g, 2) !== 1) undo()
    }
  }
}

const SIZES = [6, 7, 8, 9]
let n, reg, sol, hue, board, cells, hearts, hints, state, t0, tid
let best = {}
try { best = JSON.parse(localStorage.catgridBest) || {} } catch {}

const fmt = ms => {
  const s = Math.floor(ms / 1000)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

function cat(cls) {
  const img = new Image()
  img.src = '../logo.png'
  img.alt = '猫'
  img.draggable = false
  img.className = cls
  return img
}

function paint(r, c) {
  const el = cells[r][c], v = board[r][c]
  el.className = 'cell' + (v === 3 ? ' bad' : '')
  el.replaceChildren()
  if (v === 1 || v === 3) el.textContent = '×'
  if (v === 2) el.append(cat(''))
}

function hud() {
  $('hearts').textContent = '♥'.repeat(hearts) + '♡'.repeat(3 - hearts)
  $('best').textContent = best[n] ? 'BEST ' + fmt(best[n]) : ''
  $('hint').textContent = hints ? `ヒント (${hints})` : 'ヒント'
  $('hint').disabled = state !== 'play'
}

function draw() {
  const el = $('board')
  el.style.setProperty('--n', n)
  cells = reg.map((row, r) => row.map((v, c) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.r = r
    b.dataset.c = c
    b.setAttribute('aria-label', `${r + 1}行${c + 1}列`)
    b.style.background = `hsl(${hue[v]} 55% 26%)`
    b.style.borderWidth = DIRS.map(([dr, dc]) => (reg[r + dr]?.[c + dc] === v ? 1 : 4) + 'px').join(' ')
    return b
  }))
  el.replaceChildren(...cells.flat())
  board.forEach((row, r) => row.forEach((_, c) => paint(r, c)))
}

function reset() {
  clearInterval(tid)
  t0 = 0
  board = Array.from({ length: n }, () => Array(n).fill(0))
  hearts = 3
  hints = 0
  state = 'play'
  $('over').hidden = true
  $('time').textContent = '0:00'
  draw()
  hud()
}

function start(size = n) {
  n = size
  state = 'wait'
  clearInterval(tid)
  $('over').hidden = true
  $('board').classList.add('busy')
  for (const b of $('sizes').children) b.classList.toggle('on', +b.dataset.n === n)
  setTimeout(() => {
    const p = fair(n)
    reg = p.g
    sol = p.cols
    hue = shuffle([...HUES])
    $('board').classList.remove('busy')
    reset()
  }, 30)
}

function end(won) {
  state = won ? 'won' : 'lost'
  clearInterval(tid)
  const ms = Date.now() - t0
  let sub = fmt(ms)
  if (won && hints) sub += `  ヒント${hints}回（ベスト対象外）`
  else if (won && (!best[n] || ms < best[n])) {
    best[n] = ms
    try { localStorage.catgridBest = JSON.stringify(best) } catch {}
    sub += '  NEW BEST!'
  }
  if (!won) sol.forEach((c, r) => board[r][c] !== 2 && cells[r][c].append(cat('ghost')))
  $('over-title').textContent = won ? 'CLEAR!' : 'GAME OVER'
  $('over-sub').textContent = won ? sub : 'ハートがなくなった。薄い猫が答え。'
  $('over').hidden = false
  hud()
}

function run() {
  if (t0) return
  t0 = Date.now()
  tid = setInterval(() => ($('time').textContent = fmt(Date.now() - t0)), 250)
}

const solved = () => sol.every((col, i) => board[i][col] === 2)

// まだ猫がいない行から1つ選んで、正解の位置に猫を置く
function hint() {
  if (state !== 'play') return
  const rows = sol.map((_, r) => r).filter(r => board[r][sol[r]] !== 2)
  const r = rows[rnd(rows.length)]
  run()
  board[r][sol[r]] = 2
  hints++
  paint(r, sol[r])
  cells[r][sol[r]].classList.add('hint')
  hud()
  if (solved()) end(true)
}

function tap(r, c) {
  if (state !== 'play') return
  const v = board[r][c]
  if (v === 3) return
  run()
  if (v === 0) board[r][c] = 1
  else if (v === 2) board[r][c] = 0
  else if (sol[r] === c) board[r][c] = 2
  else {
    board[r][c] = 3
    hearts--
  }
  paint(r, c)
  hud()
  if (hearts === 0) end(false)
  else if (solved()) end(true)
}

$('board').addEventListener('click', e => {
  const b = e.target.closest('.cell')
  if (b) tap(+b.dataset.r, +b.dataset.c)
})
$('new').addEventListener('click', () => start())
$('hint').addEventListener('click', hint)
$('retry').addEventListener('click', () => state !== 'wait' && reset())
$('again').addEventListener('click', () => start())

$('sizes').replaceChildren(...SIZES.map(s => {
  const b = document.createElement('button')
  b.type = 'button'
  b.dataset.n = s
  b.textContent = `${s}×${s}`
  b.addEventListener('click', () => start(s))
  return b
}))
start(7)
