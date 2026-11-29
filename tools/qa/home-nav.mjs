// Getting back to Home and starting another project from inside a project, by clicking what a person sees.
import { readFileSync } from 'node:fs'
import { Hive, check, assert, until, wait, freshDir, openFile } from './lib.mjs'
const P = 'P1'
const base = freshDir('home-nav')
const a = await new Hive('home', 9431).launch()
await a.profileAs('Tess')
const click = (sel) => a.eval(`const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('missing '+${JSON.stringify(sel)});e.click();await w(500);return 1`)
const onHome = () => a.eval(`return !H.store.getState().root && !!document.querySelector('[data-project]')`)

const proj = await a.invoke('project:create', base, 'gamma')
await a.openProject(proj)

await check(P, 'Home button in the side rail goes back to the Home page', async () => {
  await click('nav[aria-label="Pages"] button[title^="Home"]')
  assert(await until(onHome, 5000).then(() => true, () => false), 'still inside the project')
  const listed = await a.eval(`return [...document.querySelectorAll('[data-project]')].some(e=>e.textContent.includes('gamma'))`)
  assert(listed, 'project missing from the recent list')
})

await check(P, 'Project menu offers Home, New project and Open folder', async () => {
  await a.openProject(proj)
  await click('[data-project-menu] button[aria-haspopup="menu"]')
  const items = await a.eval(`return [...document.querySelectorAll('[role=menuitem]')].map(e=>e.textContent.trim())`)
  assert(['Home', 'New project…', 'Open folder…'].every((x) => items.includes(x)), 'menu items: ' + items)
  await a.eval(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));await w(200);return 1`)
  assert(!(await a.eval(`return !!document.querySelector('[role=menu]')`)), 'Escape did not close the menu')
  await click('[data-project-menu] button[aria-haspopup="menu"]')
  await a.eval(`[...document.querySelectorAll('[role=menuitem]')].find(e=>e.textContent.includes('Home')).click();await w(600);return 1`)
  assert(await onHome(), 'menu Home did not go Home')
})

await check(P, 'Going Home saves edits that were not saved yet', async () => {
  await a.openProject(proj)
  await openFile(a, 'README.md')
  // type into the editor and leave before autosave (900 ms) runs
  await a.eval(`const m=H.monaco.editor.getModel(H.monaco.Uri.parse('hive:///README.md'));m.setValue(m.getValue()+'\\nleft-in-a-hurry\\n');return 1`)
  await a.eval(`document.querySelector('nav[aria-label="Pages"] button[title^="Home"]').click();return 1`)
  await wait(1500)
  const disk = readFileSync(proj + '/README.md', 'utf8')
  assert(disk.includes('left-in-a-hurry'), 'edit lost on disk: ' + JSON.stringify(disk.slice(-60)))
})

await a.kill()
process.exit(0)
