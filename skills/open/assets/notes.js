// The properties at the top of a note. Plain text that the page, the sync and the Obsidian plugin share: open.py and files.py put it above panel.js.
const FRONT = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

const bare = s => s.trim().replace(/^(['"])(.*)\1$/, '$2')
const listed = v => (Array.isArray(v) ? v : v ? [v] : [])

// The properties of a question: one line each, or an indented block as Obsidian writes long texts.
function read(front) {
  const lines = (front.match(FRONT)?.[1] ?? '').split(/\r?\n/)
  const out = {}
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([^\s:#][^:]*):\s*(.*)$/)
    if (!m) continue
    let v = m[2].trim()
    if (/^[|>][+-]?$/.test(v)) {
      const block = []
      while (/^(\s+|$)/.test(lines[i + 1] ?? 'x')) block.push(lines[++i].trim())
      v = block.join('\n').trim()
    } else if (v.startsWith('"')) { try { v = JSON.parse(v) } catch { v = v.slice(1, -1) } }
    else if (v.startsWith("'")) v = v.slice(1, -1).replaceAll("''", "'")
    else if (/^\[(?!\[)/.test(v)) { try { v = JSON.parse(v) } catch { v = v.slice(1, -1).split(',').map(bare).filter(Boolean) } }
    else if (!v && /^\s*- /.test(lines[i + 1] ?? '')) {
      v = []
      while (/^\s*- /.test(lines[i + 1] ?? '')) v.push(bare(lines[++i].replace(/^\s*- /, '')))
    }
    out[m[1].trim().replace(/^["']|["']$/g, '')] = v
  }
  return out
}

// Sets one property and leaves every other byte of the note as it was.
function set(text, key, value) {
  const front = text.match(FRONT)
  if (!front) throw new Error('no properties')
  const lines = front[1].split('\n')
  const at = lines.findIndex(l => l.startsWith(key + ':') || l.startsWith(`"${key}":`))
  const line = `${key}: ${JSON.stringify(value)}`
  if (at < 0) lines.push(line)
  else {
    let end = at + 1
    while (end < lines.length && /^(\s+\S|- )/.test(lines[end])) end++
    lines.splice(at, end - at, line)
  }
  return text.replace(front[1], () => lines.join('\n'))
}

if (typeof module !== 'undefined') module.exports = { read, set }
