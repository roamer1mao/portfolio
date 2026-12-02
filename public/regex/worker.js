// 一致の処理は Worker で。(a+)+$ のようなバックトラックの爆発でも、本体が固まらない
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
}
