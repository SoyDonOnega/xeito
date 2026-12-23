// Xeito in Naveta: "your turn" as the first page of the inbox desk.
// Installed by /xeito:open in custom/. Reads and writes only through Naveta's own API.
import { panel, read } from '/custom/xeito-panel.js'

const { vault, names: n } = await (await fetch('/custom/xeito.json', { cache: 'no-store' })).json()

// To open.py, which has its own port.
async function send(what, params, body) {
  const { upload } = await (await fetch('/custom/xeito-status.json', { cache: 'no-store' })).json()
  return fetch(`http://127.0.0.1:${upload.port}/${what}?${new URLSearchParams(params)}`, { method: 'POST', headers: { 'x-xeito': upload.token }, body })
}

const { page, tab, style, draw, show } = panel(n, {
  async notes() {
    const files = await (await fetch('/api/fronts?vault=' + encodeURIComponent(vault))).json()
    const of = folder => files.filter(f => f.path.startsWith(`${vault}/${folder}/`)).map(f => ({ ...read(f.front ?? ''), path: f.path, mtime: f.mtime }))
    return { all: of(n.f_questions), cards: of(n.f_projects) }
  },
  async read(path) {
    const note = await fetch('/api/note?path=' + encodeURIComponent(path))
    if (!note.ok) throw new Error(n.t_changed)
    return note.json()
  },
  async write(path, text, { mtimeMs }) {
    return (await fetch('/api/note', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, text, mtimeMs }) })).ok
  },
  // The browser may not allow notices, and some have no setting for it: then open.py gives them.
  notify: (title, text, brief) => send('notice', { title, text, brief: brief ? 1 : 0 }, '').then(r => r.ok, () => false),
  settings: () => send('settings', {}, '').catch(() => {}),
  async attach(path, file) {
    const saved = await send('', { question: path.slice(vault.length + 1), name: file.name }, file)
    if (!saved.ok) throw new Error(n.t_unsaved)
    return saved.text()
  },
  open(path) {
    location.href = '/?p=' + encodeURIComponent(path)
  },
  async status() {
    const file = await fetch('/custom/xeito-status.json', { cache: 'no-store' })
    return file.ok ? file.json() : null
  },
})

// The desk may not be on the page yet when this file loads.
let desk
for (let i = 0; !desk && i < 100; i++) {
  desk = document.querySelector(`.desk[data-vault="${CSS.escape(vault)}"]`)
  if (!desk) await new Promise(done => setTimeout(done, 100))
}
if (desk) {
  document.head.append(style)
  desk.append(page, tab)
  show(!new URLSearchParams(location.search).has('p'))
  new EventSource('/api/events').onmessage = draw
  setInterval(draw, 10000)
}
