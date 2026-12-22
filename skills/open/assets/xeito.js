// Xeito in Naveta: "your turn" as the first page of the inbox desk.
// Installed by /xeito:open in custom/. Reads and writes only through Naveta's own API.
import { panel, read } from '/custom/xeito-panel.js'

const { vault, names: n } = await (await fetch('/custom/xeito.json', { cache: 'no-store' })).json()

const { page, tab, style, draw, show } = panel(n, {
  async questions() {
    const files = await (await fetch('/api/fronts?vault=' + encodeURIComponent(vault))).json()
    return files.filter(f => f.path.startsWith(`${vault}/${n.f_questions}/`) && f.front).map(f => ({ ...read(f.front), path: f.path, mtime: f.mtime }))
  },
  async read(path) {
    const note = await fetch('/api/note?path=' + encodeURIComponent(path))
    if (!note.ok) throw new Error(n.t_changed)
    return note.json()
  },
  async write(path, text, { mtimeMs }) {
    return (await fetch('/api/note', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, text, mtimeMs }) })).ok
  },
  async attach(path, file) {
    const { upload } = await (await fetch('/custom/xeito-status.json', { cache: 'no-store' })).json()
    const saved = await fetch(`http://127.0.0.1:${upload.port}/?${new URLSearchParams({ question: path.slice(vault.length + 1), name: file.name })}`, { method: 'POST', headers: { 'x-xeito': upload.token }, body: file })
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
