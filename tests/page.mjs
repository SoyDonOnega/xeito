// The page in a real browser: node tests/page.mjs <folder of Naveta, with its node_modules>
// It works on a copy of Naveta, on a free port, with an inbox and a "GitHub" that live in a temporary folder.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (!process.argv[2]) throw new Error('give the folder of Naveta')
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..'), from = resolve(process.argv[2])
const { chromium } = createRequire(join(from, 'server.js'))('playwright')
const base = fs.realpathSync(fs.mkdtempSync(join(os.tmpdir(), 'xeito-page-')))
const [inbox, github, naveta] = ['inbox', 'github.git', 'naveta'].map(name => join(base, name))
const run = (...args) => execFileSync(args[0], args.slice(1), { encoding: 'utf8' })
const git = (...args) => run('git', '-C', inbox, '-c', 'user.name=t', '-c', 'user.email=t', ...args)
const wait = ms => new Promise(done => setTimeout(done, ms))
const until = async (what, check) => { for (let i = 0; i < 100; i++) { if (await check()) return; await wait(200) } throw new Error('never: ' + what) }

// Naveta keeps its port and its settings in its own folder, so the copy goes without them.
fs.cpSync(from, naveta, { recursive: true, filter: path => !['node_modules', '.git', 'custom', 'instances', 'naveta.config.json'].some(name => path === join(from, name)) })
fs.symlinkSync(join(from, 'node_modules'), join(naveta, 'node_modules'))
fs.writeFileSync(join(naveta, 'naveta.config.json'), JSON.stringify({ root: base, port: 4390 })) // so that the inbox gets the next free one

run('git', 'init', '-q', '--bare', '-b', 'main', github)
run('git', 'clone', '-q', github, inbox)
git('symbolic-ref', 'HEAD', 'refs/heads/main')
git('config', 'user.name', 't')
git('config', 'user.email', 't')
const files = join(repo, 'skills/setup/scripts/files.py')
run('python3', files, 'init', inbox, '--lang', 'en', '--repo', 'me/inbox')
run('python3', files, 'add', inbox, 'Shop')
const n = JSON.parse(fs.readFileSync(join(inbox, 'xeito.json'), 'utf8')).names
const template = fs.readFileSync(join(inbox, n.f_template), 'utf8')
const ask = (name, values) => fs.writeFileSync(join(inbox, n.f_questions, name + '.md'), Object.entries({ [n.p_project]: 'Shop', [n.p_rec]: 'Blue.', ...values }).reduce((text, [key, value]) => text.replace(new RegExp(`^${key}:.*$`, 'm'), () => `${key}: ${JSON.stringify(value)}`), template))
ask('colour', { [n.p_question]: 'Which colour?', [n.p_options]: ['Blue', 'White'] })
ask('open', { [n.p_question]: 'Do I open it?', [n.p_rec]: 'Yes.' })
ask('broken', { [n.p_question]: 'Who sees me?', [n.p_status]: '' })
git('add', '-A')
git('commit', '-qm', 'start')
git('push', '-qu', 'origin', 'main')

const open = spawn('python3', [join(repo, 'skills/open/scripts/open.py'), '--inbox', inbox, '--naveta', naveta], { env: { ...process.env, HOME: base } })
let out = '', browser
open.stdout.on('data', d => (out += d))
open.stderr.on('data', d => (out += d))
const saved = name => run('git', '-C', github, 'show', `main:${n.f_questions}/${name}.md`)
try {
  await until('Naveta starts', () => /http:\S+/.test(out))
  browser = await chromium.launch()
  const page = await browser.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(out.match(/http:\S+/)[0])
  const card = text => page.locator('.xeito article', { hasText: text }), count = () => page.locator('.xeito-inbox b').first().textContent()
  await card('Which colour?').waitFor()
  assert.equal(await count(), '3', 'two questions and a broken one')
  assert.match(await page.locator('.xeito details').first().innerText(), /Who sees me\?/)

  await card('Which colour?').getByRole('button', { name: 'White' }).click()
  await until('an option leaves', () => saved('colour').includes(`${n.p_status}: "${n.s_answered}"`))
  assert.match(saved('colour'), /"White"/)

  await card('Do I open it?').getByRole('button', { name: n.b_answer }).click()
  await card('Do I open it?').locator('textarea').fill('Not yet')
  await card('Do I open it?').locator('textarea').press('ControlOrMeta+Enter')
  await until('a written answer leaves', () => saved('open').includes('"Not yet"'))

  // Nothing to answer, but something is wrong: the page cannot say that nothing waits.
  await until('the count goes down', async () => (await count()) === '1')
  assert.equal(await page.locator('.xeito h1').textContent(), n.v_turn)
  ask('broken', { [n.p_question]: 'Who sees me?', [n.p_status]: n.s_applied })
  await until('nothing waits', async () => (await page.locator('.xeito h1').textContent()) === n.t_empty)
  assert.deepEqual(errors, [])
  console.log('OK')
} catch (e) {
  console.error(e.message, '\n' + out)
  process.exitCode = 1
} finally {
  await browser?.close()
  open.kill('SIGTERM')
  await new Promise(done => (open.exitCode === null ? open.on('exit', done) : done()))
  fs.rmSync(base, { recursive: true, force: true })
}
