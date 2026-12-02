const $ = id => document.getElementById(id)
const raw = String.raw

function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)) } catch {}
}

const PRESETS = [
  { name: '日付', pat: raw`(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})`, flags: 'g', rep: '$<d>/$<m>/$<y>', txt: '開始は 2026-12-02、終了は 2027-03-31 です。' },
  { name: 'メール', pat: raw`[\w.+-]+@[\w-]+\.[\w.-]+`, flags: 'g', txt: '連絡先は taro@example.com と hanako.y+dev@mail.example.co.jp です。' },
  { name: 'URL', pat: raw`https?://[^\s)]+`, flags: 'g', txt: '詳細は https://example.com/a?b=1 と http://localhost:5173/ を見て。' },
  { name: '電話番号', pat: raw`0\d{1,4}-\d{1,4}-\d{4}`, flags: 'g', txt: '東京 03-1234-5678、携帯 090-1234-5678' },
  { name: '郵便番号', pat: raw`\d{3}-\d{4}`, flags: 'g', txt: '〒100-0001 東京都、〒330-0062 埼玉県' },
  { name: '16進カラー', pat: raw`#(?:[0-9a-f]{3}){1,2}\b`, flags: 'gi', txt: 'a: #8b00ff; b: #FFF; c: #e100ff;' },
  { name: 'IPv4', pat: raw`\b(?:\d{1,3}\.){3}\d{1,3}\b`, flags: 'g', txt: 'gateway 192.168.0.1、server 10.0.0.255' },
  { name: 'ひらがな', pat: '[ぁ-ん]+', flags: 'g', txt: 'きょうは Regex を つかって あそぶ' },
]

// 一致の処理は Worker で。(a+)+$ のようなバックトラックの爆発でも、本体が固まらない
const SRC = `
onmessage = ({ data: { id, pat, flags, txt, rep } }) => {
  const t0 = performance.now()
  let re
  try { re = new RegExp(pat, flags) } catch (e) { return postMessage({ id, err: e.message }) }
  const one = !flags.includes('g')
  const hits = []
  for (const m of txt.matchAll(one ? new RegExp(pat, flags + 'g') : re)) {
    hits.push({ at: m.index, s: m[0], g: m.slice(1), n: m.groups ? { ...m.groups } : null })
    if (one || hits.length >= 1000) break
  }
  const out = rep === '' ? null : txt.replace(re, rep)
  postMessage({ id, hits, out, ms: Math.round(performance.now() - t0), capped: hits.length >= 1000 })
}`

const pick = o => Object.fromEntries(['pat', 'flags', 'txt', 'rep'].map(k => [k, String(o[k] ?? '')]))
const shared = location.hash.startsWith('#s=')
  ? (() => { try { return JSON.parse(decodeURIComponent(location.hash.slice(3))) } catch { return null } })()
  : null
let st = pick({ ...PRESETS[0], ...(shared ?? load('rx.state', {})) })

let worker
let seq = 0
let timer
let wait

function spawn() {
  worker = new Worker(URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' })))
  worker.onmessage = e => {
    if (e.data.id !== seq) return
    clearTimeout(timer)
    show(e.data)
  }
}

function run() {
  const id = ++seq
  clearTimeout(timer)
  if (!st.pat) return show({})
  worker.postMessage({ id, ...st })
  timer = setTimeout(() => {
    worker.terminate()
    spawn()
    show({ err: '1.5 秒で止めました。バックトラックが爆発しているかもしれません（例: (a+)+$）' })
  }, 1500)
}

function show({ err, hits = [], out, ms, capped }) {
  $('err').textContent = err ?? ''

  const view = $('view')
  view.textContent = ''
  let pos = 0
  hits.forEach((h, i) => {
    view.append(st.txt.slice(pos, h.at), el('mark', `m${i % 2}${h.s ? '' : ' empty'}`, h.s))
    pos = h.at + h.s.length
  })
  view.append(st.txt.slice(pos))

  $('count').textContent = err || !st.pat ? '' : hits.length ? `${hits.length} 件${capped ? '（上限で打ち切り）' : ''} · ${ms}ms` : '一致なし'

  const list = $('list')
  list.textContent = ''
  hits.forEach((h, i) => {
    const li = el('li')
    li.append(el('b', '', `#${i + 1}`), el('code', '', JSON.stringify(h.s)), el('span', 'pos', `${h.at}–${h.at + h.s.length}`))
    const groups = h.g.map((g, j) => [`$${j + 1}`, g])
    if (h.n) for (const k in h.n) groups.push([k, h.n[k]])
    if (groups.length) {
      const ul = el('ul', 'groups')
      for (const [k, v] of groups) {
        const g = el('li')
        g.append(el('i', '', k), el('code', '', v === undefined ? '（未参加）' : JSON.stringify(v)))
        ul.append(g)
      }
      li.append(ul)
    }
    list.append(li)
  })

  $('out').textContent = out ?? ''
}

function sync() {
  $('pat').value = st.pat
  $('txt').value = st.txt
  $('rep').value = st.rep
  for (const b of $('flags').children) b.setAttribute('aria-pressed', st.flags.includes(b.dataset.f))
}

function change() {
  save('rx.state', st)
  clearTimeout(wait)
  wait = setTimeout(run, 120)
}

for (const k of ['pat', 'txt', 'rep']) {
  $(k).addEventListener('input', e => { st[k] = e.target.value; change() })
}

$('flags').addEventListener('click', e => {
  const f = e.target.dataset.f
  if (!f) return
  st.flags = st.flags.includes(f) ? st.flags.replace(f, '') : st.flags + f
  sync()
  change()
})

for (const p of PRESETS) {
  const b = el('button', 'chip', p.name)
  b.type = 'button'
  b.onclick = () => { st = pick(p); sync(); change() }
  $('presets').append(b)
}

$('reset').onclick = () => { st = pick(PRESETS[0]); sync(); change() }

$('share').onclick = async () => {
  const url = location.origin + location.pathname + '#s=' + encodeURIComponent(JSON.stringify(st))
  let msg = 'コピーした'
  try { await navigator.clipboard.writeText(url) } catch { msg = 'コピーできなかった' }
  $('share').textContent = msg
  setTimeout(() => { $('share').textContent = '共有リンクをコピー' }, 1500)
}

spawn()
sync()
run()
