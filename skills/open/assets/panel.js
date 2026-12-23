// The page of the inbox and its octopus, shared by Naveta and Obsidian. The host gives the files:
//   notes() -> { all: questions, cards: projects }, each [{ path, mtime, ...properties }]   read(path) -> { text, ... }
//   write(path, text, what read gave) -> saved?       open(path)   status() -> { at, problem, refused, aside }
//   attach(path of the question, File) -> path of the saved copy
// Only if the host has them: reach(path) shows a question, notify(title, text, brief) -> shown? and settings() for the notices of the system.
const LIMIT = 25 * 1024 * 1024 // open.py has the same limit

// A text with its web links, written alone or as [name](address). The site is always in view, because an agent chose the name.
const LINK = /\[([^\]\n]+)\]\((?:<([^>\n]*)>|((?:\([^()\s]*\)|[^()\s])*))\)|https?:\/\/(?:\([^()\s]*\)|[^\s<>"'`()[\]«»“”])+/g
function linked(tag, cls, text = '') {
  const box = el(tag, cls)
  let from = 0
  for (const m of text.matchAll(LINK)) {
    box.append(text.slice(from, m.index))
    from = m.index + m[0].length
    const address = m[1] ? (m[2] ?? m[3]) : m[0].replace(/[.,;:!?…]+$/, '')
    let site = ''
    if (/^https?:\/\//.test(address)) try { site = new URL(address).host } catch {}
    if (!site) { box.append(m[1] ?? m[0]); continue } // a file of the inbox: only its name
    const link = el('a', '', m[1] ?? address)
    link.href = address
    link.target = '_blank'
    link.rel = 'noreferrer'
    box.append(link, m[1] ? ` (${site})` : m[0].slice(address.length))
  }
  box.append(text.slice(from))
  return box
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}
const button = (text, cls, act) => {
  const b = el('button', cls, text)
  b.type = 'button'
  b.onclick = act
  return b
}

// docs/logo.svg without its background and with a thicker line, to read well when small.
export const LOGO = '<g transform="translate(-11 -9) scale(.44)" fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path d="M 74 152 C 62 178 50 198 28 216 c 8 -7 20 -6 24 -1 c -7 3 -17 3 -24 1 M 85 156 C 86 172 72 184 70 198 C 69 209 82 211 83 201 M 98 159 C 100 176 90 190 92 204 C 94 214 106 212 105 202 M 111 161 C 116 178 111 192 115 206 C 119 216 131 212 128 202 M 125 161 C 132 177 132 190 139 203 C 145 211 156 205 151 196 M 139 159 C 149 173 153 184 163 194 C 171 201 180 193 174 185 M 154 155 C 165 167 176 171 187 177 C 197 182 203 172 196 166 M 170 148 C 188 164 206 140 226 142 c 10 1 6 14 13 13 c 5 -1 5 -8 8 -10 M 74 152 C 58 130 56 98 72 76 C 90 52 146 48 166 70 C 186 92 184 128 170 148 C 142 163 102 164 74 152 M 104 112 l 0.5 0.5 M 138 111 l 0.5 0.5"/></g>'
export const BUTTON = `
  button.xeito-inbox { position: relative; flex: none; align-self: center; display: flex; align-items: center; gap: 6px; height: 32px; margin: 0; padding: 0 8px; border: 0; background: none; box-shadow: none; color: var(--sub); cursor: pointer; -webkit-app-region: no-drag; }
  button.xeito-inbox:hover, button.xeito-inbox.waits, button.xeito-inbox[aria-pressed="true"] { background: none; box-shadow: none; color: var(--ink); }
  button.xeito-inbox:focus-visible { outline: 2px solid var(--ink); border-radius: 6px; }
  .xeito-inbox svg { width: 26px; height: 26px; }
  .xeito-inbox b { min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--tone); color: var(--on-tone, var(--bg, #0A0A0A)); font: 600 12px/18px var(--sans); text-align: center; }
  .xeito-inbox b:empty { display: none; }
  .xeito-inbox span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
`
// The way in: the octopus and how many questions wait. Its name is hidden text, because Obsidian shows an aria-label as a floating sign.
export function octopus(name, act) {
  const box = button('', 'xeito-inbox', act), number = el('b'), label = el('span', '', name)
  box.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${LOGO}</svg>`
  number.setAttribute('aria-hidden', 'true')
  box.append(number, label)
  box.count = waiting => {
    number.textContent = waiting || ''
    label.textContent = `${name} · ${waiting}`
    box.classList.toggle('waits', waiting > 0)
  }
  return box
}

export { read }

// When a snoozed question comes back, or 0. The setup of an older inbox has no snooze.
const wakesAt = (n, q) => (n.p_until && +new Date(q[n.p_until] || NaN)) || 0
// Nobody picked it up in 30 minutes, or it has not moved for 4 hours. The guide uses the same 4 hours.
export const stuck = (n, q) => ![n.s_pending, n.s_applied].includes(q[n.p_status]) && Date.now() - q.mtime > (q[n.p_status] === n.s_picked ? 240 : 30) * 60000
export const waits = (n, q) => q[n.p_status] === n.s_pending && wakesAt(n, q) <= Date.now()

const projectOf = (n, q) => (q[n.p_project] ?? '').replace(/^\[\[|\]\]$/g, '').split('|')[0].split('/').pop()

// What a question lacks to be one, by the name of the property. It would get lost: nobody could answer it, or no project would pick it up.
const flaws = (n, q, cards) => [
  ![n.s_pending, n.s_agreed, n.s_answered, n.s_picked, n.s_applied].includes(q[n.p_status]) && n.p_status,
  ...[n.p_question, n.p_rec].filter(k => !q[k]),
  cards.length && !cards.some(c => nameOf(c) === projectOf(n, q)) && n.p_project,
].filter(Boolean)
const nameOf = card => card.path.split('/').pop().replace(/\.md$/, '')

// How each project is. Its agent leaves a sign each time that it works, and at least one a day: without one in 30 hours, its task does not run.
const ORDER = ['silent', 'stuck', 'turn', 'way', 'idle', 'new']
const SILENCE = 30 * 36e5
const since = new Map() // when each silence was first seen: after the computer sleeps, the news needs a moment to arrive
export function pulse(n, { all, cards }, sync) {
  const bad = all.filter(q => q[n.p_status] !== n.s_applied && flaws(n, q, cards).length), good = all.filter(q => !bad.includes(q))
  const fresh = sync && !sync.problem && Date.now() - sync.at < 90000
  const projects = !n.c_seen ? [] : cards.filter(c => c[n.c_stage] !== n.c_closed).map(c => {
    const mine = good.filter(q => projectOf(n, q) === nameOf(c)), at = +new Date(c[n.c_seen] || NaN) || 0, age = Math.abs(Date.now() - at)
    if (!fresh || !at || age < SILENCE) since.delete(c.path)
    else if (!since.has(c.path)) since.set(c.path, Date.now())
    const silent = since.has(c.path) && Date.now() - since.get(c.path) > 120000
    const turn = mine.filter(q => waits(n, q)).length
    const how = !at ? 'new' : silent ? 'silent' : mine.some(q => stuck(n, q)) ? 'stuck' : turn ? 'turn'
      : (c[n.c_doing] && age < 108e5) || mine.some(q => [n.s_agreed, n.s_answered, n.s_picked].includes(q[n.p_status])) ? 'way' : 'idle'
    return { card: c, name: nameOf(c), at, how, turn }
  }).sort((a, b) => ORDER.indexOf(a.how) - ORDER.indexOf(b.how) || a.name.localeCompare(b.name))
  // What has stopped counts too.
  return { bad, good, projects, count: good.filter(q => waits(n, q) || stuck(n, q)).length + bad.length + projects.filter(p => p.how === 'silent').length }
}

// A notice from the system, once, for what stops a project: a question that blocks all of it, an answer that nobody moves or no sign of life.
// Off until the person turns it on, in each app. The list holds what was already said.
const TOLD = 'xeito-told'
const told = () => { try { return JSON.parse(localStorage.getItem(TOLD)) } catch { return null } }
const allowed = () => typeof Notification !== 'undefined' && Notification.permission === 'granted'
export function notices(n, { good, projects }, open, quiet, notify) {
  const before = told()
  if (!before) return
  const text = q => (q[n.p_question] ?? '').replace(LINK, (all, name) => name ?? all)
  const now = [
    ...good.flatMap(q => (waits(n, q) && q[n.p_blocks] === 'true' ? [[`${q.path} ${q[n.p_until] ?? ''}`, q.path, `${projectOf(n, q)} · ${n.u_blocks.replace(/^\d · /, '')}`, text(q)]]
      : stuck(n, q) ? [[q.path + ' stuck', q.path, `${projectOf(n, q)} · ${n.t_stuck}`, text(q)]] : [])),
    ...projects.filter(p => p.how === 'silent').map(p => [p.card.path + ' silent', p.card.path, `${p.name} · ${n.h_silent}`, n.t_silent.replace(/:$/, '.')]),
  ]
  const keys = now.map(([key]) => key)
  if (JSON.stringify(keys) !== JSON.stringify(before)) localStorage.setItem(TOLD, JSON.stringify(keys))
  if (quiet) return
  for (const [key, path, title, body] of now) {
    if (before.includes(key)) continue
    if (!allowed()) { notify?.(title, body); continue }
    const notice = new Notification(title, { body, tag: key })
    notice.onclick = () => { window.focus(); open(path); notice.close() }
  }
}

export function panel(n, host) {
  const day = d => new Date(d + 'T00:00:00')
  function urgency(q) {
    if (q[n.p_blocks] === 'true') return [0, n.u_blocks, 'red']
    if (!/^\d{4}-\d\d-\d\d/.test(q[n.p_due] ?? '')) return [4, n.u_none, '']
    const left = Math.round((day(q[n.p_due].slice(0, 10)) - new Date().setHours(0, 0, 0, 0)) / 864e5)
    return left < 0 ? [1, n.u_overdue, 'red'] : left <= 3 ? [2, n.u_soon, 'orange'] : [3, n.u_time, '']
  }
  const plain = s => (s ?? '').replace(/^\d · /, '')
  const project = q => projectOf(n, q)

  // What the person saw is what they approve: any change since then stops the answer.
  const seen = q => JSON.stringify([n.p_question, n.p_project, n.p_rec, n.p_risk, n.p_action, n.p_options].map(k => q[k] ?? ''))
  // Snooze works as in T3 Code: the question leaves the list and the count until its time, and the project goes on with the rest.
  const wakes = q => wakesAt(n, q)
  const pad = x => String(x).padStart(2, '0')
  const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
  function when(at) {
    const d = new Date(at), today = new Date().toDateString() === d.toDateString()
    if (d.getFullYear() === 9999) return n.z_never // older versions could snooze with no date
    const lang = n.t_lang, far = at - Date.now() > 6 * 864e5
    return (today ? '' : d.toLocaleDateString(lang, far ? { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) } : { weekday: 'short' }) + ' ') + d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' })
  }
  function choices() {
    const now = new Date(), at = (days, hour) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour)
    const seen = new Set()
    return [[n.z_hours, new Date(+now + 108e5)], [n.z_tomorrow, at(1, 9)], [n.z_week, at((8 - now.getDay()) % 7 || 7, 9)]]
      .filter(([, d]) => !seen.has(stamp(d)) && seen.add(stamp(d)))
      .sort((a, b) => a[1] - b[1])
      .map(([label, d]) => [label, stamp(d), label === n.z_tomorrow ? when(+d).split(' ').slice(1).join(' ') : when(+d)])
  }
  async function snooze(q, until) {
    const now = await host.read(q.path)
    const fresh = read(now.text)
    if (fresh[n.p_status] !== n.s_pending) throw new Error(n.t_changed)
    if (!(await host.write(q.path, set(now.text, n.p_until, until), now))) throw new Error(n.t_changed)
  }
  async function answer(q, body, status, text, files = []) {
    const now = await host.read(q.path)
    const fresh = read(now.text)
    if (fresh[n.p_status] !== n.s_pending || seen(fresh) !== seen(q) || (body !== null && bodyOf(now.text) !== body)) throw new Error(n.t_changed)
    let next = set(now.text, n.p_status, status)
    if (text) next = set(next, n.p_answer, text)
    if (files.length) next = set(next, n.p_files, [...listed(fresh[n.p_files]), ...files])
    if (!(await host.write(q.path, next, now))) throw new Error(n.t_changed)
  }
  const bodyOf = text => text.replace(FRONT, '').trim()

  const style = el('style')
  style.textContent = BUTTON + `
  .xeito { position: absolute; inset: 0; z-index: 8; overflow-y: auto; background: var(--bg, #0A0A0A); color: var(--ink); font: 15px/1.5 var(--sans); }
  .xeito[hidden] { display: none; }
  .xeito-in { max-width: 760px; margin: 0 auto; padding: 88px 32px 96px; }
  .xeito-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 24px; }
  .xeito h1 { font-size: 30px; line-height: 1.2; letter-spacing: -.02em; margin: 0; text-wrap: balance; }
  .xeito a { color: inherit; text-underline-offset: 3px; }
  .xeito article { position: relative; border-top: 1px solid var(--line); padding: 20px 0 24px; }
  .xeito h3 { font-size: 19px; line-height: 1.35; margin: 6px 0 8px; font-weight: 600; text-wrap: pretty; }
  .xeito p { margin: 0 0 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .xeito-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; color: var(--sub); font-size: 14px; }
  .xeito-red { color: #F2766B; font-weight: 600; } .xeito-orange { color: #E0A75E; font-weight: 600; } .xeito-blue { color: #7FA9F5; } .xeito-green { color: #7FBF7F; }
  .xeito-sub { color: var(--sub); }
  .xeito-body { border-left: 2px solid var(--line); padding-left: 14px; margin: 12px 0; }
  .xeito-do { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; margin-top: 12px; }
  .xeito button { min-height: 28px; padding: 3px 11px; border: 1px solid var(--line); border-radius: 7px; font-size: 13px; line-height: 20px; }
  .xeito button:hover { border-color: var(--ink); }
  .xeito button:focus-visible, .xeito textarea:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .xeito button.main { background: var(--ink); color: var(--bg, #0A0A0A); border-color: var(--ink); font-weight: 600; }
  .xeito button.link { border: 0; padding: 3px 6px; color: var(--sub); }
  .xeito button:disabled { opacity: .5; cursor: default; }
  .xeito textarea { width: 100%; min-height: 88px; margin-top: 16px; padding: 10px 12px; font: inherit; color: inherit; background: transparent; border: 1px solid var(--line); border-radius: 8px; resize: vertical; }
  .xeito-files { list-style: none; margin: 8px 0 0; padding: 0; color: var(--sub); }
  .xeito-files li { display: flex; align-items: center; gap: 12px; overflow-wrap: anywhere; }
  .xeito article.over textarea { border-color: var(--ink); }
  .xeito button.link:hover { color: var(--ink); text-decoration: underline; text-underline-offset: 3px; }
  .xeito button.xeito-clock { display: grid; place-items: center; width: 28px; height: 28px; margin-left: auto; padding: 0; border: 0; border-radius: 6px; color: var(--sub); }
  .xeito button.xeito-clock:hover, .xeito button.xeito-clock[aria-expanded="true"] { background: color-mix(in srgb, var(--ink) 9%, transparent); color: var(--ink); }
  .xeito button.xeito-clock.on { color: var(--ink); } .xeito-head .xeito-clock svg { width: 18px; height: 18px; }
  .xeito-clock svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .xeito-keys { margin-left: 8px; opacity: .55; font-weight: 500; }
  .xeito-hid { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .xeito-menu { position: absolute; right: 0; top: 56px; z-index: 9; min-width: 216px; padding: 4px; border: 1px solid color-mix(in srgb, var(--ink) 12%, transparent); border-radius: 8px; background: color-mix(in srgb, color-mix(in srgb, var(--ink) 8%, var(--bg, #0A0A0A)) 86%, transparent); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); box-shadow: 0 18px 44px -18px rgb(0 0 0 / 80%); }
  .xeito .xeito-menu button { display: flex; align-items: center; justify-content: space-between; gap: 24px; width: 100%; padding: 4px 8px; border: 0; border-radius: 4px; font-size: 14px; font-weight: 400; text-align: left; }
  .xeito .xeito-menu button:hover, .xeito .xeito-menu button:focus-visible { background: color-mix(in srgb, var(--ink) 9%, transparent); outline: 0; }
  .xeito-menu hr { margin: 4px 0; border: 0; border-top: 1px solid color-mix(in srgb, var(--ink) 10%, transparent); }
  .xeito-when { color: var(--sub); font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .xeito dialog { width: min(380px, calc(100vw - 32px)); margin: auto; padding: 20px; border: 1px solid color-mix(in srgb, var(--ink) 12%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--ink) 5%, var(--bg, #0A0A0A)); color: var(--ink); box-shadow: 0 30px 80px rgb(0 0 0 / 60%); }
  .xeito dialog::backdrop { background: rgb(0 0 0 / 55%); }
  .xeito dialog h3 { margin: 0 0 14px; font-size: 16px; }
  .xeito-kinds { display: grid; grid-template-columns: 1fr 1fr; padding: 3px; margin-bottom: 14px; border-radius: 9px; background: color-mix(in srgb, var(--ink) 6%, transparent); }
  .xeito .xeito-kinds button { border: 0; border-radius: 6px; color: var(--sub); }
  .xeito .xeito-kinds button[aria-pressed="true"] { background: color-mix(in srgb, var(--ink) 13%, transparent); color: var(--ink); }
  .xeito-two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .xeito-two label { display: grid; gap: 5px; min-width: 0; color: var(--sub); font-size: 13px; }
  .xeito-two input, .xeito-two select { width: 100%; height: 32px; margin: 0; padding: 4px 8px; font: 500 13px/20px var(--sans); color: var(--ink); background: color-mix(in srgb, var(--ink) 5%, transparent); border: 1px solid var(--line); border-radius: 7px; }
  .xeito dialog .xeito-do { margin-top: 18px; }
  @media (prefers-reduced-motion: no-preference) { .xeito-menu { animation: xeito-in .1s ease-out; transform-origin: top right; } @keyframes xeito-in { from { opacity: 0; transform: scale(.97); } } }
  .xeito summary { font-size: 15px; font-weight: 600; color: var(--sub); margin: 0 0 8px; cursor: pointer; }
  .xeito details + details { margin-top: 40px; }
  .xeito summary:hover { color: var(--ink); }
  .xeito summary:focus-visible, .xeito input:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .xeito-undo { display: flex; align-items: center; justify-content: space-between; gap: 12px; border: 1px solid var(--line); border-radius: 8px; padding: 6px 14px; margin-bottom: 24px; }
  .xeito button.link.xeito-name { padding: 0; color: var(--ink); font-size: 14px; font-weight: 700; } .xeito-last { margin-left: auto; }
  .xeito-row { border-top: 1px solid var(--line); padding: 12px 0; }
  .xeito-note { border: 1px solid #F2766B; border-radius: 8px; padding: 10px 14px; margin-bottom: 24px; }
  .desk > .xeito-inbox { position: absolute; right: 16px; top: 12px; z-index: 9; }
  `

  const page = el('section', 'xeito')
  const tab = octopus(n.v_turn, () => show(page.hidden))
  const drafts = new Map() // answers being written, by question
  let shown = '', busy = false, waiting = 0, named = 0, asked = 0
  let picking = '', closeMenu = () => {}, undo = null // the question with its snooze menu open, how to close it and the last snooze
  const FOLDS = 'xeito-folds' // the sections this person opened or closed, kept on this computer
  let folds = { snoozed: true, done: true }
  try { folds = { ...folds, ...JSON.parse(localStorage.getItem(FOLDS)) } } catch {}
  const GONE = 'xeito-dismissed' // notices of answers that could not go, already read
  let aside = [], dismissed = []
  try { dismissed = JSON.parse(localStorage.getItem(GONE)) ?? [] } catch {}
  function dismiss(a) {
    dismissed = [...dismissed, a.at].slice(-50)
    try { localStorage.setItem(GONE, JSON.stringify(dismissed)) } catch {}
  }

  // The switch of the notices. Turning it on sends one, so that the person sees whether they arrive.
  function bell() {
    if (!n.b_notices) return ''
    const on = !!told()
    const b = button('', 'xeito-clock', async () => {
      shown = ''
      blocked = unseen = false
      if (on) localStorage.removeItem(TOLD)
      else {
        if (typeof Notification !== 'undefined') await Notification.requestPermission().catch(() => {})
        if (allowed()) {
          const hello = new Notification(n.v_turn, { body: n.t_notices, tag: 'xeito' })
          setTimeout(() => hello.close(), 3000)
        } else if (!(await host.notify?.(n.v_turn, n.t_notices, true))) { blocked = true; return draw() }
        unseen = !allowed()
        localStorage.setItem(TOLD, '[]')
        const [notes, sync] = await Promise.all([host.notes(), host.status().catch(() => null)]).catch(() => [])
        if (notes) notices(n, pulse(n, notes, sync), reach, true) // what is on screen now is not news
      }
      draw()
    })
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/>${on ? '' : '<path d="M3 3l18 18"/>'}</svg>`
    b.append(el('span', 'xeito-hid', on ? n.b_noticed : n.b_notices))
    b.classList.toggle('on', on)
    return b
  }
  let unseen = false // the system took the first notice, but only the person knows whether it shows it
  let blocked = false // the browser does not allow notices
  function reach(path) {
    show(true)
    setTimeout(() => [...page.querySelectorAll('article')].find(a => a.dataset.path === path)?.scrollIntoView({ block: 'center' }), 300)
  }

  function label() {
    tab.count(waiting)
    tab.setAttribute('aria-pressed', !page.hidden)
  }

  function show(on) {
    page.hidden = !on
    if (on) shown = ''
    label()
    draw()
  }
  function card(q) {
    const [, label, colour] = urgency(q)
    const box = el('article')
    const meta = el('div', 'xeito-meta')
    meta.append(el('b', '', project(q)), el('span', colour && 'xeito-' + colour, plain(label)))
    if (q[n.p_due]) meta.append(el('span', '', q[n.p_due].slice(0, 10)))
    if (q[n.p_risk] === n.r_sensitive) meta.append(el('span', 'xeito-orange', n.r_sensitive))
    if (wakes(q)) meta.append(el('span', '', n.t_back))
    const rec = el('p')
    rec.append(el('span', 'xeito-sub', n.t_suggests + ': '), linked('span', '', q[n.p_rec]))
    box.append(meta, linked('h3', '', q[n.p_question]), rec)
    // What this computer will do by itself: read from the action, not from the words of the agent.
    if (n.p_action && q[n.p_action]) {
      const [, address, commit] = q[n.p_action].match(/^merge (https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+) ([0-9a-f]{40})$/) ?? []
      const does = el('p', address ? '' : 'xeito-red', address ? '' : n.t_badact[0].toUpperCase() + n.t_badact.slice(1))
      if (address) {
        const link = el('a', '', address.slice(19).replace('/pull/', '#'))
        link.href = address
        link.target = '_blank'
        link.rel = 'noreferrer'
        does.append(el('span', 'xeito-sub', n.t_act + ' '), link, el('span', 'xeito-sub', ` · ${commit.slice(0, 7)}`))
      }
      box.append(does)
    }
    const body = el('p', 'xeito-body')
    body.hidden = true
    box.append(body)
    const actions = el('div', 'xeito-do'), problem = el('p', 'xeito-red')
    problem.setAttribute('role', 'alert')
    let full = null
    const send = async (status, text, files = []) => {
      busy = true
      box.querySelectorAll('button').forEach(b => (b.disabled = true))
      try {
        for (const f of files) f.path ??= await host.attach(q.path, f.file).catch(() => { throw new Error(n.t_unsaved) })
        await answer(q, full, status, text, files.map(f => f.path))
        drafts.delete(q.path)
        aside.filter(a => q.path.endsWith(a.path)).forEach(dismiss)
      } catch (e) {
        problem.textContent = e.message
        await new Promise(done => setTimeout(done, 2500))
      }
      busy = false
      shown = ''
      draw()
    }
    const write = () => {
      // An answer that could not go is not written twice.
      const before = aside.find(a => q.path.endsWith(a.path))
      if (!drafts.has(q.path)) drafts.set(q.path, { text: before ? read(before.text)[n.p_answer] ?? '' : '', files: [] })
      const draft = drafts.get(q.path)
      const field = el('textarea')
      field.placeholder = n.t_text
      field.value = draft.text
      const list = el('ul', 'xeito-files')
      const pick = el('input')
      pick.type = 'file'
      pick.multiple = true
      pick.hidden = true
      const show = () => list.replaceChildren(...draft.files.map(f => {
        const item = el('li')
        const name = el('span', '', f.file.name)
        name.id = 'xeito-file-' + ++named
        item.append(name)
        const out = button(n.b_remove, 'link', () => { draft.files.splice(draft.files.indexOf(f), 1); show() })
        out.setAttribute('aria-describedby', name.id)
        item.append(out)
        return item
      }))
      const add = files => {
        const fits = [...files].filter(f => f.size <= LIMIT)
        problem.textContent = fits.length < files.length ? n.t_big : ''
        draft.files.push(...fits.map(file => ({ file })))
        show()
      }
      pick.onchange = () => { add(pick.files); pick.value = '' }
      field.onpaste = e => { if (e.clipboardData.files.length) { e.preventDefault(); add(e.clipboardData.files) } }
      box.ondragover = e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); box.classList.add('over') } }
      box.ondragleave = () => box.classList.remove('over')
      box.ondrop = e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); box.classList.remove('over'); add(e.dataTransfer.files) }
      const go = button(n.b_send, 'main', () => send(n.s_answered, field.value.trim(), draft.files))
      const check = () => { draft.text = field.value; go.disabled = full === null || !field.value.trim() }
      field.oninput = check
      field.onkeydown = e => {
        if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.isComposing) return
        e.preventDefault()
        e.stopPropagation()
        submit()
      }
      const keys = el('span', 'xeito-keys', /Mac/.test(navigator.platform) ? '⌘↵' : 'Ctrl ↵')
      keys.setAttribute('aria-hidden', 'true')
      go.append(keys)
      const leave = () => {
        drafts.delete(q.path)
        for (const part of [field, list, pick]) part.remove()
        box.ondragover = box.ondragleave = box.ondrop = null
        problem.textContent = ''
        choose()
      }
      actions.replaceChildren(button(n.b_cancel, 'link', leave), button(n.b_attach, '', () => pick.click()), go)
      actions.before(field, list, pick)
      show()
      check()
      return field
    }
    const sleep = async until => {
      busy = true
      box.querySelectorAll('button').forEach(b => (b.disabled = true))
      try {
        await snooze(q, until)
        picking = ''
        undo = { q, was: q[n.p_until] || '', until }
        setTimeout(() => { if (undo?.q === q) { undo = null; draw() } }, 5000)
      } catch (e) {
        problem.textContent = e.message
        await new Promise(done => setTimeout(done, 2500))
      }
      busy = false
      shown = ''
      draw()
    }
    // Snooze is a small clock with a short menu, as in T3 Code.
    const clock = button('', 'xeito-clock', () => { if (menu) shut(); else pick().focus() })
    let menu = null
    const shut = back => {
      picking = ''
      menu?.remove()
      menu = null
      clock.setAttribute('aria-expanded', false)
      if (back) clock.focus()
    }
    const pick = () => {
      if (picking !== q.path) closeMenu()
      picking = q.path
      closeMenu = shut
      menu = el('div', 'xeito-menu')
      menu.append(...choices().map(([label, until, at]) => {
        const b = button(label, '', () => sleep(until))
        b.append(el('span', 'xeito-when', at))
        return b
      }), el('hr'), button(n.z_custom, '', () => { shut(); custom(sleep, clock) }))
      menu.onkeydown = e => {
        const all = [...menu.querySelectorAll('button')], at = all.indexOf(document.activeElement)
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
        if (step) { e.preventDefault(); all[(at + step + all.length) % all.length].focus() }
        if (e.key === 'Escape') { e.stopPropagation(); shut(true) }
      }
      clock.setAttribute('aria-expanded', true)
      box.append(menu)
      return menu.firstChild
    }
    if (n.p_until) {
      clock.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>'
      clock.append(el('span', 'xeito-hid', n.b_snooze))
      clock.setAttribute('aria-expanded', false)
      meta.append(clock)
    }
    const choose = () => {
      // The first option is the one that the project recommends. A question with an action has no options: it is that or nothing.
      const options = n.p_options && !q[n.p_action] ? [...new Set(listed(q[n.p_options]).map(o => String(o).trim()).filter(Boolean))] : []
      // Between options nothing is agreed yet, so they all look the same. Only Agreed is the main one.
      const picks = options.length > 1 ? options.map(o => button(o, 'option', () => send(n.s_answered, o))) : [button(n.s_agreed, 'main', () => send(n.s_agreed))]
      for (const b of picks) b.disabled = full === null
      actions.replaceChildren(button(n.b_answer, '', () => write().focus()), ...picks)
    }
    box.append(problem, actions)
    if (drafts.has(q.path)) write()
    else choose()
    if (n.p_until && picking === q.path) pick()
    // The whole text is on screen before the person can approve it.
    host.read(q.path).then(note => {
      full = bodyOf(note.text)
      body.replaceChildren(linked('span', '', full))
      body.hidden = !full
      const main = actions.querySelector('.main')
      if (main) main.disabled = drafts.has(q.path) && !drafts.get(q.path).text.trim()
      for (const b of actions.querySelectorAll('.option')) b.disabled = false
    }).catch(() => { shown = '' }) // read it again at the next draw
    return box
  }

  function row(q, done) {
    const box = el('div', 'xeito-row')
    const meta = el('div', 'xeito-meta')
    meta.append(el('b', '', project(q)), el('span', done ? 'xeito-green' : 'xeito-blue', q[n.p_status]))
    box.append(meta, linked('p', '', q[n.p_question]))
    if (!done && stuck(n, q)) box.append(el('p', 'xeito-red', n.t_stuck))
    if (q[n.p_answer]) box.append(linked('p', 'xeito-sub', q[n.p_answer]))
    const files = listed(q[n.p_files])
    if (files.length) box.append(el('p', 'xeito-sub', `${n.p_files}: ${files.map(f => f.replace(/^\[\[|\]\]$/g, '').split('/').pop()).join(', ')}`))
    if (q[n.p_result]) box.append(linked('p', 'xeito-sub', q[n.p_result]))
    const actions = el('div', 'xeito-do')
    actions.append(button(n.t_open, 'link', () => host.open(q.path)))
    box.append(actions)
    return box
  }

  // A question that nobody could answer as it is: what it lacks and the way to its note.
  function broken(q, cards) {
    const box = el('div', 'xeito-row'), meta = el('div', 'xeito-meta'), actions = el('div', 'xeito-do')
    meta.append(el('b', '', project(q) || nameOf(q)), el('span', 'xeito-red', n.t_broken))
    actions.append(button(n.t_open, 'link', () => host.open(q.path)))
    box.append(meta, linked('p', '', q[n.p_question] || nameOf(q)), el('p', 'xeito-sub', `${n.t_lacks} ${flaws(n, q, cards).join(', ')}`), actions)
    return box
  }

  function ago(at) {
    const hours = Math.floor((Date.now() - at) / 36e5)
    if (hours < 1) return n.t_lately
    return new Intl.RelativeTimeFormat(n.t_lang, { numeric: 'always' }).format(hours < 48 ? -hours : -Math.floor(hours / 24), hours < 48 ? 'hour' : 'day')
  }
  const TONE = { silent: 'red', stuck: 'red', way: 'blue' }
  function alive({ card, name, at, how, turn }) {
    const box = el('div', 'xeito-row'), meta = el('div', 'xeito-meta')
    const open = button(name, 'link xeito-name', () => host.open(card.path)), last = el('span', 'xeito-last', at ? ago(at) : '')
    meta.append(open, el('span', TONE[how] ? 'xeito-' + TONE[how] : '', { new: n.h_new, silent: n.h_silent, stuck: n.h_stuck, turn: n.h_turn, way: n.h_way, idle: n.h_idle }[how] + (how === 'turn' ? ` · ${turn}` : '')), last)
    box.append(meta)
    const more = how === 'silent' ? `${n.t_silent} https://claude.ai/code/routines` : how === 'way' ? card[n.c_doing] : how === 'idle' ? card[n.c_next] : ''
    if (more) box.append(linked('p', 'xeito-sub', more))
    return box
  }

  function sleeper(q) {
    const box = el('div', 'xeito-row')
    const meta = el('div', 'xeito-meta')
    const at = when(wakes(q))
    meta.append(el('b', '', project(q)), el('span', '', at === n.z_never ? at : `${n.t_until} ${at}`))
    const actions = el('div', 'xeito-do')
    actions.append(button(n.t_open, 'link', () => host.open(q.path)), button(n.b_wake, '', () => change(q, '')))
    box.append(meta, el('p', '', q[n.p_question]), actions)
    return box
  }
  // Sends the answer that the person is writing. False when they are not in a text box.
  function submit() {
    const field = document.activeElement
    if (field?.tagName !== 'TEXTAREA' || !page.contains(field)) return false
    field.closest('article').querySelector('.xeito-do .main').click() // a disabled button does nothing
    return true
  }
  async function change(q, until) {
    busy = true
    await snooze(q, until).catch(() => {})
    busy = false
    undo = null
    shown = ''
    draw()
  }

  page.addEventListener('pointerdown', e => { if (picking && !e.target.closest('.xeito-menu, .xeito-clock')) closeMenu() })

  // Any other time: a date with its hour, or how long. The page waits while it is open.
  function custom(sleep, from) {
    const box = el('dialog'), fields = el('div', 'xeito-two'), kinds = el('div', 'xeito-kinds')
    const field = (type, value) => { const i = el('input'); i.type = type; i.value = value; i.oninput = check; return i }
    const named = (name, i) => { const l = el('label', '', name); l.append(i); return l }
    const now = new Date(), tomorrow = stamp(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9))
    let byDate = true
    const target = () => new Date(byDate ? `${date.value}T${time.value}` : Date.now() + amount.value * unit.value)
    const check = () => { const at = target(); go.disabled = !(at > new Date() && at.getFullYear() < 9999) }
    const end = () => { busy = false; box.remove() }
    const go = button(n.b_snooze, 'main', () => { const at = target(); if (at > new Date()) { end(); sleep(stamp(at)) } })
    const date = field('date', tomorrow.slice(0, 10)), time = field('time', '09:00'), amount = field('number', 2), unit = el('select')
    date.min = stamp(now).slice(0, 10)
    amount.min = 1
    for (const [ms, name] of [[6e4, n.z_minutes], [36e5, n.z_hour], [864e5, n.z_days]]) { const o = el('option', '', name); o.value = ms; unit.append(o) }
    unit.value = 36e5
    unit.onchange = check
    const choose = on => {
      byDate = on
      a.setAttribute('aria-pressed', on)
      b.setAttribute('aria-pressed', !on)
      fields.replaceChildren(...(on ? [named(n.z_day, date), named(n.z_time, time)] : [named(n.z_for, amount), named(n.z_unit, unit)]))
      check()
    }
    const a = button(n.z_date, '', () => choose(true)), b = button(n.z_length, '', () => choose(false))
    kinds.append(a, b)
    const actions = el('div', 'xeito-do')
    const leave = () => { end(); from.focus() }
    actions.append(button(n.b_cancel, 'link', leave), go)
    box.append(el('h3', '', n.z_until), kinds, fields, actions)
    box.oncancel = e => { e.preventDefault(); leave() }
    box.onkeydown = e => { if (e.key === 'Escape') e.stopPropagation(); if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); go.click() } }
    choose(true)
    busy = true
    page.append(box)
    // The browser draws its date icons for a light or a dark page.
    const [r, g, bl] = getComputedStyle(page).backgroundColor.match(/[\d.]+/g) ?? [0, 0, 0]
    box.style.colorScheme = +r + +g + +bl < 384 ? 'dark' : 'light'
    box.showModal()
  }

  function section(key, name, items) {
    if (!items.length) return ''
    const box = el('details')
    box.open = !folds[key]
    box.ontoggle = () => {
      if (folds[key] === !box.open) return
      folds[key] = !box.open
      try { localStorage.setItem(FOLDS, JSON.stringify(folds)) } catch {}
    }
    box.append(el('summary', '', `${name} · ${items.length}`), ...items)
    return box
  }

  async function draw() {
    if (busy) return
    const mine = ++asked
    const [notes, sync] = await Promise.all([
      host.notes().catch(() => null),
      host.status().catch(() => null),
    ])
    if (!notes || busy || mine !== asked) return // a newer reading is on its way
    const now = pulse(n, notes, sync), { bad, good: all, projects } = now
    notices(n, now, host.reach ?? reach, !page.hidden && document.hasFocus(), host.notify)
    const snoozed = all.filter(q => q[n.p_status] === n.s_pending && !waits(n, q)).sort((a, b) => wakes(a) - wakes(b))
    const turn = all.filter(q => waits(n, q)).sort((a, b) => urgency(a)[0] - urgency(b)[0] || (a[n.p_due] || '9').localeCompare(b[n.p_due] || '9') || a.path.localeCompare(b.path))
    const done = all.filter(q => q[n.p_status] === n.s_applied).sort((a, b) => b.mtime - a.mtime)
    const way = all.filter(q => ![n.s_pending, n.s_applied].includes(q[n.p_status]))
    const problem = !sync || Date.now() - sync.at > 90000 ? n.t_stale : sync.refused?.length ? `${n.t_refused} ${sync.refused.join(', ')}` : sync.problem ? n.t_unsent : ''
    aside = (sync?.aside ?? []).filter(a => !dismissed.includes(a.at))
    waiting = now.count
    label()
    const state = JSON.stringify([turn, snoozed, undo, way, way.map(q => stuck(n, q)), done, problem, aside, bad, projects.map(p => [p, p.at && ago(p.at)])])
    if (page.hidden || state === shown) return
    shown = state
    const active = document.activeElement
    const typing = active?.tagName === 'TEXTAREA' && page.contains(active) ? [active.closest('article').dataset.path, active.selectionStart] : null
    const inside = el('div', 'xeito-in')
    if (problem) {
      const note = el('div', 'xeito-note', problem)
      note.setAttribute('role', 'status')
      inside.append(note)
    }
    for (const a of aside) {
      const mine = read(a.text), note = el('div', 'xeito-note'), actions = el('div', 'xeito-do')
      const put = [mine[n.p_status], mine[n.p_answer], ...listed(mine[n.p_files]).map(f => f.split('/').pop())]
      if (mine[n.p_status] === n.s_pending) put[0] = wakes(mine) ? n.v_snoozed : n.s_pending
      note.setAttribute('role', 'status')
      actions.append(button(n.b_dismiss, 'link', () => { dismiss(a); draw() }))
      note.append(el('b', '', mine[n.p_question]), el('p', '', `${n.t_aside} ${put.filter(Boolean).join(' · ')}`), actions)
      inside.append(note)
    }
    const silent = projects.filter(p => p.how === 'silent')
    if (silent.length) {
      const note = linked('div', 'xeito-note', `${silent.map(p => p.name).join(', ')} · ${n.h_silent}. ${n.t_silent} https://claude.ai/code/routines`)
      note.setAttribute('role', 'status')
      inside.append(note)
    }
    if (undo) {
      const { q, was, until } = undo, note = el('div', 'xeito-undo'), at = when(+new Date(until))
      note.setAttribute('role', 'status')
      note.append(el('span', '', `${n.t_snoozed} · ${at}`), button(n.b_undo, '', () => change(q, was)))
      inside.append(note)
    }
    const head = el('div', 'xeito-head')
    head.append(el('h1', '', waiting ? n.v_turn : n.t_empty), bell())
    inside.append(head)
    if (unseen && n.t_unseen && sync?.upload?.settings) {
      const note = el('div', 'xeito-undo')
      note.append(el('span', '', n.t_unseen), button(n.b_settings, '', () => host.settings()), button(n.b_dismiss, 'link', () => { unseen = false; shown = ''; draw() }))
      note.firstChild.style.flex = 1
      inside.append(note)
    }
    if (blocked) inside.append(el('p', 'xeito-red', n.t_nonotices))
    inside.append(
      section('bad', n.t_wrong, bad.map(q => broken(q, notes.cards))),
      section('turn', n.v_pending ?? n.s_pending, turn.map(q => { const c = card(q); c.dataset.path = q.path; return c })),
      section('way', n.v_way, way.map(q => row(q))),
      section('snoozed', n.v_snoozed, snoozed.map(sleeper)),
      section('done', n.v_done, done.map(q => row(q, true))),
      section('projects', n.v_projects, projects.map(alive)),
    )
    const inMenu = !!active?.closest?.('.xeito-menu')
    const top = page.scrollTop
    page.replaceChildren(inside)
    page.scrollTop = top
    if (inMenu) page.querySelector('.xeito-menu button')?.focus()
    if (typing) {
      const field = [...page.querySelectorAll('article')].find(a => a.dataset.path === typing[0])?.querySelector('textarea')
      field?.focus()
      field?.setSelectionRange(typing[1], typing[1])
    }
  }

  label()
  return { page, tab, style, draw, show, submit }
}
