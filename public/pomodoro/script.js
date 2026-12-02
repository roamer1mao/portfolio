const $ = id => document.getElementById(id)
const C = 2 * Math.PI * 90
const NAMES = { focus: '集中', short: '休憩', long: '長い休憩' }

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)) } catch {}
}

// 保存データは同じサイトの別ページからも書き換えられる。型を確かめてから使う
const num = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d)
const savedCfg = load('pomo.cfg', {})
const savedLog = load('pomo.log', [])
let cfg = { focus: num(savedCfg.focus, 25), short: num(savedCfg.short, 5), long: num(savedCfg.long, 15) }
let log = (Array.isArray(savedLog) ? savedLog : [])
  .filter(e => e && Number.isFinite(+e.t) && Number.isFinite(+e.min))
  .map(e => ({ t: +e.t, min: +e.min, task: String(e.task ?? '') }))
let mode = 'focus'
let left = 0
let endAt = 0
let timer = null
let done = 0
let ac

const audio = () => (ac ??= new AudioContext())
const run = load('pomo.run', null)
function saveRun() {
  save('pomo.run', { mode, left, endAt, on: !!timer, done, task: $('task').value })
}

const mins = m => cfg[m] * 60000

function fmt(ms) {
  const s = Math.ceil(ms / 1000)
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
}

function render() {
  $('mode').textContent = NAMES[mode]
  $('time').textContent = fmt(left)
  $('arc').style.strokeDashoffset = C * (1 - left / mins(mode))
  $('main').textContent = timer ? '一時停止' : left < mins(mode) ? '再開' : 'スタート'
  document.title = timer ? `${fmt(left)} ${NAMES[mode]} | Focus Timer` : 'Focus Timer'
}

function setMode(m) {
  clearInterval(timer)
  timer = null
  mode = m
  left = mins(m)
  render()
  saveRun()
}

function tick() {
  left = endAt - Date.now()
  if (left <= 0) return finish()
  render()
}

function start() {
  endAt = Date.now() + left
  timer = setInterval(tick, 250)
  try { audio().resume() } catch {} // 終了音は、ボタンを押したときに鳴らせる状態にしておく
  render()
  saveRun()
}

function pause() {
  left = endAt - Date.now()
  clearInterval(timer)
  timer = null
  render()
  saveRun()
}

function beep() {
  const a = audio()
  a.resume()
  for (let i = 0; i < 3; i++) {
    const o = a.createOscillator(), g = a.createGain()
    o.frequency.value = 880
    o.connect(g)
    g.connect(a.destination)
    const t = a.currentTime + i * 0.25
    g.gain.setValueAtTime(0.15, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    o.start(t)
    o.stop(t + 0.2)
  }
}

function next() {
  if (mode !== 'focus') return 'focus'
  return done % 4 === 0 ? 'long' : 'short'
}

function finish() {
  const was = mode
  if (mode === 'focus') {
    done++
    log.push({ t: Date.now(), min: cfg.focus, task: $('task').value.trim() })
    save('pomo.log', log)
    stats()
  }
  try { beep() } catch {}
  navigator.vibrate?.([200, 100, 200])
  setMode(next())
  $('live').textContent = `${NAMES[was]}が終わりました。次は${NAMES[mode]}です。`
}

function day(t) {
  const d = new Date(t)
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}

function stats() {
  const today = log.filter(e => day(e.t) === day(Date.now()))
  const sum = today.reduce((a, e) => a + e.min, 0)
  const b = document.createElement('b')
  b.textContent = sum
  $('today').replaceChildren('今日 ', b, ` 分 ・ ${today.length} セッション`)

  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 86400000))
  const totals = days.map(d => log.filter(e => day(e.t) === day(d)).reduce((a, e) => a + e.min, 0))
  const max = Math.max(...totals, 1)
  $('week').setAttribute('aria-label', '直近7日の集中時間: ' + days.map((d, i) => `${'日月火水木金土'[d.getDay()]} ${totals[i]}分`).join('、'))
  $('week').replaceChildren(...days.map((d, i) => {
    const el = document.createElement('div')
    el.className = 'day' + (totals[i] ? '' : ' zero')
    el.title = `${totals[i]} 分`
    const bar = document.createElement('i')
    bar.style.height = totals[i] / max * 100 * 0.78 + '%'
    el.append(bar, '日月火水木金土'[d.getDay()])
    return el
  }))

  $('recent').replaceChildren(...log.slice(-5).reverse().map(e => {
    const li = document.createElement('li')
    const a = document.createElement('span'), b = document.createElement('span')
    a.textContent = e.task || '（名前なし）'
    const d = new Date(e.t)
    b.textContent = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ・ ${e.min}分`
    li.append(a, b)
    return li
  }))
}

$('main').addEventListener('click', () => (timer ? pause() : start()))
$('reset').addEventListener('click', () => setMode(mode))
$('skip').addEventListener('click', () => setMode(mode === 'focus' ? 'short' : 'focus'))
$('task').addEventListener('input', saveRun)
$('clear').addEventListener('click', () => {
  if (!log.length || !confirm('記録をすべて消しますか？')) return
  log = []
  save('pomo.log', log)
  stats()
})

for (const m of ['focus', 'short', 'long']) {
  const el = $('cfg-' + m)
  el.value = cfg[m]
  el.addEventListener('change', () => {
    cfg[m] = Math.min(Math.max(+el.value || cfg[m], 1), +el.max)
    el.value = cfg[m]
    save('pomo.cfg', cfg)
    if (!timer && m === mode) setMode(mode)
  })
}

// 動いている途中で再読込しても、続きから
const back = Object.hasOwn(NAMES, run?.mode) ? run : null
done = +back?.done || 0
$('task').value = back?.task || ''
setMode(back?.mode || 'focus')
if (back?.on && back.endAt > Date.now()) {
  left = back.endAt - Date.now()
  start()
} else if (back && back.left > 0 && back.left < mins(mode)) {
  left = +back.left
  render()
}
stats()
