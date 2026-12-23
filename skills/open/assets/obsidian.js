// Xeito in Obsidian. Built by files.py: notes.js, panel.js and sync.js go above this text.
const { ItemView, Plugin, FileSystemAdapter, Scope, addIcon } = require('obsidian')
const VIEW = 'xeito-turn'
// Obsidian's colours under the names that panel.js uses.
const COLOURS = '{ --bg: var(--background-primary); --ink: var(--text-normal); --sub: var(--text-muted); --line: var(--background-modifier-border); --side: var(--background-secondary); --sans: var(--font-interface); --tone: var(--interactive-accent); --on-tone: var(--text-on-accent); }'

class Turn extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin }
  getViewType() { return VIEW }
  getDisplayText() { return this.plugin.names.v_turn }
  getIcon() { return 'xeito-logo' }
  async onOpen() {
    const { app, names: n } = this.plugin
    const { page, style, draw, show, submit } = panel(n, {
      notes: () => this.plugin.notes(),
      async read(path) { return { text: await app.vault.read(app.vault.getFileByPath(path)) } },
      async write(path, text, { text: before }) {
        let saved = false
        await app.vault.process(app.vault.getFileByPath(path), now => (now === before ? ((saved = true), text) : now))
        return saved
      },
      async attach(path, file) {
        const folder = `${n.f_files}/${path.split('/').pop().replace(/\.md$/, '')}`
        for (const part of [n.f_files, folder]) if (!(await app.vault.adapter.exists(part))) await app.vault.createFolder(part)
        const clean = file.name.replace(/[\\/:*?"<>|#^[\]%\x00-\x1f]/g, '-').replace(/^[. ]+/, '') || 'file'
        const [, stem, end] = clean.match(/^(.*?)(\.[^.]{1,10})?$/)
        let to = `${folder}/${stem.slice(0, 100)}${end ?? ''}`
        for (let i = 2; await app.vault.adapter.exists(to); i++) to = `${folder}/${stem.slice(0, 100)} ${i}${end ?? ''}`
        await app.vault.createBinary(to, await file.arrayBuffer())
        return to
      },
      reach: () => this.plugin.reveal(),
      open: path => app.workspace.openLinkText(path, '', 'tab'),
      // The part that syncs lives in this same window, so it cannot be closed: only slow.
      status: async () => ({ ...this.plugin.status, at: Date.now() }),
    })
    // Obsidian keeps Cmd+Enter for itself unless the view asks for it.
    this.scope = new Scope(app.scope)
    this.scope.register(['Mod'], 'Enter', () => !submit())
    page.classList.add('xeito-obsidian')
    style.textContent += `
.xeito-obsidian ${COLOURS}
.xeito-obsidian .xeito-in { padding-top: 40px; }
.xeito-obsidian button { height: auto; box-shadow: none; background: transparent; font-size: 13px; }
.xeito-obsidian button.main { background: var(--ink); }
.theme-light .xeito-red { color: #B3261E; } .theme-light .xeito-orange { color: #8A5300; } .theme-light .xeito-blue { color: #1F5FBF; } .theme-light .xeito-green { color: #2E6B2E; }
`
    this.contentEl.style.position = 'relative'
    this.contentEl.replaceChildren(style, page)
    show(true)
    this.draw = draw
    this.registerEvent(app.vault.on('modify', () => draw()))
    this.registerEvent(app.vault.on('create', () => draw()))
    this.registerEvent(app.vault.on('delete', () => draw()))
  }
}

module.exports = class Xeito extends Plugin {
  async onload() {
    const adapter = this.app.vault.adapter
    if (!(adapter instanceof FileSystemAdapter)) return
    this.folder = adapter.getBasePath()
    this.names = JSON.parse(await adapter.read('xeito.json')).names
    this.status = { at: Date.now(), problem: '' }
    this.registerView(VIEW, leaf => new Turn(leaf, this))
    addIcon('xeito-logo', LOGO)
    this.addCommand({ id: 'open', name: this.names.v_turn, callback: () => this.reveal() })
    this.inbox()
    this.app.workspace.onLayoutReady(() => { this.place(); this.count(); this.reveal() })
    this.pulled = 0
    this.registerInterval(window.setInterval(() => this.tick(), 1000))
    // A snoozed question comes back without any change in the files.
    this.registerInterval(window.setInterval(() => { this.count(); for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) leaf.view.draw?.() }, 10000))
  }
  async notes() {
    const { vault } = this.app
    const of = folder => Promise.all(vault.getMarkdownFiles().filter(f => f.path.startsWith(folder + '/')).map(async f => ({ ...read(await vault.read(f)), path: f.path, mtime: f.stat.mtime })))
    const [all, cards] = await Promise.all([of(this.names.f_questions), of(this.names.f_projects)])
    return { all, cards }
  }
  // Always at the top right.
  inbox() {
    const style = document.head.createEl('style', { text: `${BUTTON} .xeito-inbox ${COLOURS} button.xeito-inbox { height: 28px; margin: 0 6px; }` })
    this.button = octopus(this.names.v_turn, () => this.reveal())
    this.register(() => { style.remove(); this.button.remove() })
    this.registerEvent(this.app.workspace.on('layout-change', () => this.place()))
    for (const event of ['modify', 'create', 'delete', 'rename']) this.registerEvent(this.app.vault.on(event, () => this.count()))
  }
  // Obsidian builds its top bar again when the panes change.
  place() {
    const end = document.querySelector('.workspace-tab-header-container .sidebar-toggle-button.mod-right')
    if (end && this.button.nextElementSibling !== end) end.before(this.button)
    // The tab already says its name: no floating sign that repeats it.
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) leaf.tabHeaderEl?.removeAttribute('aria-label')
  }
  async count() {
    const notes = await this.notes().catch(() => null)
    if (!notes) return
    const now = pulse(this.names, notes, this.status)
    this.button.count(now.count)
    // Also with the tab closed.
    notices(this.names, now, () => this.reveal(), document.hasFocus() && this.app.workspace.getActiveViewOfType(Turn))
  }
  async reveal() {
    const { workspace } = this.app
    const leaf = workspace.getLeavesOfType(VIEW)[0] ?? workspace.getLeaf('tab')
    await leaf.setViewState({ type: VIEW, active: true })
    await workspace.revealLeaf(leaf)
  }
  async tick() {
    this.place()
    if (this.busy) return
    this.busy = true
    try {
      if (Date.now() - this.pulled > 10000 || (await git(this.folder, ['status', '--porcelain'])).out) {
        const news = await sync(this.folder)
        this.pulled = Date.now()
        this.status = { ...(news.later ? this.status : news), at: Date.now() }
        for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) leaf.view.draw?.()
      }
    } finally { this.busy = false }
  }
}
