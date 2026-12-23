// Keeps the inbox in step with GitHub. One copy for both screens: open.py runs it with node and files.py builds it into the Obsidian plugin.
// It never lets git write in the folder before it has looked at what comes, and it never joins two versions of a question.
const { execFile } = require('child_process')
const fs = require('fs')
const nodePath = require('path')
const { read, set } = require('./notes.js')
const NONE = '0'.repeat(40)
const WEEK = 7 * 864e5

function git(cwd, args, { env, input, raw } = {}) {
  return new Promise(done => {
    const child = execFile('git', args, { cwd, timeout: 180000, maxBuffer: 1 << 28, encoding: 'buffer', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true', ...env } },
      (error, out, err) => done({ ok: !error, out: raw ? out : out.toString().trim(), problem: (err.toString() || out.toString() || error?.message || '').trim() }))
    child.stdin.on('error', () => {}) // git can end before it reads everything
    child.stdin.end(input)
  })
}

// What changes between two commits: path -> { mode, id, old }.
async function changes(cwd, from, to) {
  const list = await git(cwd, ['diff', '--raw', '-z', '--no-renames', '--no-abbrev', from, to], { raw: true })
  if (!list.ok) throw new Error(list.problem)
  const parts = list.out.toString().split('\0'), found = new Map()
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [, mode, old, id] = parts[i].split(' ')
    found.set(parts[i + 1], { mode, id, old })
  }
  return found
}

// Agents can push here. These files run code, read the tokens or give orders to every agent, so only the person changes them:
// anything hidden (.obsidian, .github, .git*, .claude), xeito.json, the guide, and links to other places.
function guarded(names, path, { mode }) {
  if (mode === '120000' || mode === '160000') return true
  // The disk may not tell capitals or invisible letters apart.
  const plain = s => s.normalize('NFKC').replace(/\p{Cf}/gu, '').toLowerCase()
  const name = plain(path)
  return name === 'xeito.json' || name === plain(names.f_guide) || name.split('/').some(part => part.startsWith('.') && part !== '.gitkeep')
}

// My changes on top of theirs, without touching the folder. Returns the new commit and the answers that could not go.
async function join(cwd, names, up, mine, theirs) {
  const env = { GIT_INDEX_FILE: nodePath.join(cwd, '.git', 'xeito-index') }
  const must = async (...all) => { const r = await git(cwd, ...all); if (!r.ok) throw new Error(r.problem); return r.out }
  const lines = [], aside = []
  const take = (path, { mode, id }) => lines.push(`${id === NONE ? '0' : mode} ${id}\t${path}\0`)
  for (const [path, my] of mine) {
    const their = theirs.get(path)
    if (!their) take(path, my)
    else if (their.id === my.id && their.mode === my.mode) continue
    // A question that changed on both sides: the person has not seen the new text, so their answer does not count for it.
    else if (path.startsWith(names.f_questions + '/')) aside.push(path)
    else if (my.id === NONE) continue
    else if (their.id === NONE) take(path, my)
    else {
      const folder = fs.mkdtempSync(nodePath.join(cwd, '.git', 'xeito-join-'))
      try {
        const [a, b, c] = await Promise.all([my.id, my.old, their.id].map(async (id, i) => {
          const file = nodePath.join(folder, String(i))
          const blob = id === NONE ? { ok: true, out: '' } : await git(cwd, ['cat-file', 'blob', id], { raw: true })
          if (!blob.ok) throw new Error(blob.problem)
          fs.writeFileSync(file, blob.out)
          return file
        }))
        const joined = my.old === NONE ? { ok: false } : await git(cwd, ['merge-file', '-p', '-q', a, b, c], { raw: true })
        if (joined.ok) take(path, { mode: their.mode, id: await must(['hash-object', '-w', '--stdin'], { input: joined.out }) })
        else {
          // Both stay: theirs in its place, mine beside it.
          const { dir, name, ext } = nodePath.posix.parse(path)
          take(nodePath.posix.join(dir, `${name} (${names.t_copy ?? 'my copy'} ${my.id.slice(0, 6)})${ext}`), my)
        }
      } finally { fs.rmSync(folder, { recursive: true, force: true }) }
    }
  }
  try {
    await must(['read-tree', up], { env })
    if (lines.length) await must(['update-index', '-z', '--index-info'], { env, input: lines.join('') })
    const tree = await must(['write-tree'], { env })
    if (tree === await must(['rev-parse', up + '^{tree}'])) return { next: up, aside }
    return { next: await must(['commit-tree', tree, '-p', up, '-m', 'Answer from this computer']), aside }
  } finally { fs.rmSync(env.GIT_INDEX_FILE, { force: true }) }
}

// The answers that could not go, with their text, until the person answers again or a week goes by.
function kept(cwd, sent = new Map(), more = []) {
  const file = nodePath.join(cwd, '.git', 'xeito-aside.json')
  let list = []
  try { list = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
  const now = list.filter(a => !sent.has(a.path) && Date.now() - a.at < WEEK).concat(more)
  if (JSON.stringify(now) !== JSON.stringify(list)) {
    fs.writeFileSync(file + '.new', JSON.stringify(now))
    fs.renameSync(file + '.new', file)
  }
  return now
}

// The one thing that an answer does from this computer, with the person's own GitHub account: merge a pull request.
// It is an exact address and an exact commit, never a command.
const MERGE = /^merge https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+) ([0-9a-f]{40})$/

// GitHub's own gh, which keeps the sign-in. Obsidian does not get the PATH of the terminal.
function gh(args) {
  const env = { ...process.env, GH_PROMPT_DISABLED: '1', PATH: [process.env.PATH, '/opt/homebrew/bin', '/usr/local/bin', nodePath.join(require('os').homedir(), '.local/bin')].join(nodePath.delimiter) }
  return new Promise(done => execFile('gh', args, { env, timeout: 60000 }, (error, out, err) => done({ error, out, problem: error && (err.trim() || error.message) })))
}
async function github(query, values) {
  const { error, out, problem } = await gh(['api', 'graphql', '--hostname', 'github.com', '-f', 'query=' + query, ...Object.entries(values).flatMap(([key, value]) => [typeof value === 'number' ? '-F' : '-f', `${key}=${value}`])])
  let answer = null
  try { answer = JSON.parse(out) } catch {}
  // Without a session gh can also ask as nobody, and then the reason that it gives is another one.
  const missing = !!error && !answer?.data && !!(await gh(['auth', 'token', '--hostname', 'github.com'])).error
  return { data: answer?.data, missing, problem: error && (answer?.errors?.[0]?.message || problem) }
}

// What to write in the result.
async function merge(names, action) {
  const [, owner, name, number, commit] = action.match(MERGE) ?? []
  if (!owner) return `${names.t_unmerged} ${names.t_badact}`
  const link = `[${owner}/${name}#${number}](https://github.com/${owner}/${name}/pull/${number})`
  const no = why => `${names.t_unmerged} ${link}, ${why}`
  let pull, repo
  for (let i = 0; i < 4; i++) {
    const seen = await github(`query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { viewerDefaultMergeMethod
      pullRequest(number: $number) { id state headRefOid mergeStateStatus isMergeQueueEnabled mergeQueueEntry { id } } } }`, { owner, name, number: +number })
    if (seen.missing) return no(names.t_nogh)
    repo = seen.data?.repository
    pull = repo?.pullRequest
    if (pull && pull.mergeStateStatus !== 'UNKNOWN') break
    if (!pull && (seen.data || i === 3)) return no(seen.problem)
    await new Promise(done => setTimeout(done, 2000)) // GitHub is still working it out
  }
  // Also when this computer did it before and could not write it down.
  if (pull.headRefOid !== commit) return no(names.t_moved)
  if (pull.state === 'MERGED') return `${names.t_merged} ${link}`
  if (pull.mergeQueueEntry) return `${names.t_queued} ${link}`
  if (pull.state !== 'OPEN' || !['CLEAN', 'HAS_HOOKS'].includes(pull.mergeStateStatus)) return no(names.t_unready)
  const done = pull.isMergeQueueEnabled
    ? await github('mutation($id: ID!, $commit: GitObjectID!) { enqueuePullRequest(input: { pullRequestId: $id, expectedHeadOid: $commit }) { clientMutationId } }', { id: pull.id, commit })
    : await github('mutation($id: ID!, $commit: GitObjectID!, $method: PullRequestMergeMethod!) { mergePullRequest(input: { pullRequestId: $id, expectedHeadOid: $commit, mergeMethod: $method }) { clientMutationId } }', { id: pull.id, commit, method: repo.viewerDefaultMergeMethod })
  return done.problem ? no(done.problem) : `${pull.isMergeQueueEnabled ? names.t_queued : names.t_merged} ${link}`
}

// The questions that the person has just agreed to on this computer. One that comes agreed from GitHub, where agents write, does nothing.
async function act(cwd, names) {
  if (!names.p_action) return
  const list = (await git(cwd, ['diff', '--name-only', '-z', '--diff-filter=M', 'HEAD', '--', names.f_questions], { raw: true })).out.toString()
  let fetched
  for (const path of list.split('\0').filter(p => p.endsWith('.md'))) {
    const file = nodePath.join(cwd, path), text = fs.readFileSync(file, 'utf8')
    const now = read(text), old = read((await git(cwd, ['show', 'HEAD:' + path], { raw: true })).out.toString())
    const action = now[names.p_action]
    if (!action || action !== old[names.p_action] || old[names.p_status] !== names.s_pending || now[names.p_status] !== names.s_agreed) continue
    // Without a connection everything waits for the next pass.
    fetched ??= await git(cwd, ['fetch', '-q'])
    if (!fetched.ok) throw new Error(fetched.problem)
    // The question changed on GitHub: this yes is for the old text, and join() sets it aside.
    if (!(await git(cwd, ['diff', '--quiet', 'HEAD', '@{u}', '--', path])).ok) continue
    const result = await merge(names, action)
    if (fs.readFileSync(file, 'utf8') === text) fs.writeFileSync(file, set(text, names.p_result, result))
  }
}

async function exchange(cwd) {
  const { names } = JSON.parse(fs.readFileSync(nodePath.join(cwd, 'xeito.json'), 'utf8'))
  const failed = problem => ({ problem: problem || 'git failed', aside: kept(cwd) })
  // Older versions could leave one halfway.
  if (fs.existsSync(nodePath.join(cwd, '.git', 'rebase-merge'))) await git(cwd, ['rebase', '--abort'])
  const dirty = async () => (await git(cwd, ['status', '--porcelain'])).out
  if (await dirty()) {
    await act(cwd, names)
    await git(cwd, ['add', '-A'])
    const done = await git(cwd, ['commit', '-qm', 'Answer from this computer'])
    if (!done.ok) return failed(done.problem)
  }
  let pushed
  for (let i = 0; i < 3; i++) {
    const fetched = await git(cwd, ['fetch', '-q'])
    if (!fetched.ok) return failed(fetched.problem)
    const [head, up] = [await git(cwd, ['rev-parse', 'HEAD']), await git(cwd, ['rev-parse', '@{u}'])]
    if (!up.ok) return failed(up.problem)
    const base = await git(cwd, ['merge-base', head.out, up.out])
    if (!base.ok) return failed('the repository on GitHub has another history')
    const [mine, theirs] = [await changes(cwd, base.out, head.out), await changes(cwd, base.out, up.out)]
    const refused = [...theirs].filter(([path, their]) => guarded(names, path, their) && !(mine.get(path)?.id === their.id && mine.get(path).mode === their.mode)).map(([path]) => path)
    if (refused.length) return { problem: 'refused: ' + refused.join(', '), refused, aside: kept(cwd) }
    const { next, aside } = !mine.size ? { next: up.out, aside: [] } : base.out === up.out ? { next: head.out, aside: [] } : await join(cwd, names, up.out, mine, theirs)
    const lost = []
    for (const path of aside) {
      const text = mine.get(path).id === NONE ? '' : (await git(cwd, ['cat-file', 'blob', mine.get(path).id])).out
      if (text) lost.push({ path, at: Date.now(), text })
    }
    if (next !== head.out) {
      // --keep stops if something was saved in between: the next pass sends it.
      const moved = await git(cwd, ['reset', '-q', '--keep', next])
      if (!moved.ok) return (await dirty()) ? { later: true, aside: kept(cwd) } : failed(moved.problem)
    }
    const all = kept(cwd, mine, lost)
    if ((await git(cwd, ['rev-list', '--count', '@{u}..HEAD'])).out === '0') return { problem: '', aside: all }
    pushed = await git(cwd, ['-c', 'http.postBuffer=52428800', 'push', '-q'])
    if (pushed.ok) return { problem: '', aside: all }
  }
  return failed(pushed.problem)
}

// Naveta and Obsidian can be open on the same folder: one at a time. The lock of a program that died does not count.
async function sync(cwd) {
  const lock = nodePath.join(cwd, '.git', 'xeito.lock')
  try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }) } catch {
    try {
      const age = Date.now() - fs.statSync(lock).mtimeMs, pid = +fs.readFileSync(lock, 'utf8')
      let alive = pid ? true : age < 5000
      if (pid) try { process.kill(pid, 0) } catch (e) { alive = e.code === 'EPERM' }
      if (!alive || age > 900000) fs.rmSync(lock, { force: true })
    } catch {}
    return { later: true }
  }
  try { return await exchange(cwd) } catch (e) { return { problem: e.message, aside: kept(cwd) } } finally { fs.rmSync(lock, { force: true }) }
}

if (typeof require !== 'undefined' && require.main && require.main === module) sync(process.argv[2]).then(r => console.log(JSON.stringify(r)))
