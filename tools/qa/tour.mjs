// First-run walkthrough: shows once, every card points at something real, Back/Skip work, ? replays it.
import { Hive, check, assert, until, wait, freshDir } from './lib.mjs'
const P = 'P1'
const a = await new Hive('tour', 9434).launch()
await a.profileAs('Tess')
await a.eval(`const s=await h.invoke('settings:set',{tourDone:false});H.store.getState().set({settings:s});return 1`)
const proj = await a.invoke('project:create', freshDir('tour'), 'first')
await a.openProject(proj)
const card = () => a.eval(`const d=document.querySelector('[data-tour-step]');if(!d)return null;return {step:+d.dataset.tourStep,title:d.querySelector('#tour-title').textContent,spot:!!d.querySelector('.tour-spot')}`)
const press = (label) => a.eval(`[...document.querySelectorAll('[data-tour-step] button')].find(b=>b.textContent.trim()===${JSON.stringify(label)}).click();await w(350);return 1`)

let total = 0
await check(P, 'A new person gets a walkthrough the first time they open a project', async () => {
  const c = await until(card, 5000)
  assert(c.step === 0 && c.title === 'Welcome to Hive', 'first card: ' + JSON.stringify(c))
  total = await a.eval(`return document.querySelector('[data-tour-step]').textContent.match(/of (\\d+)/)[1]*1`)
  assert(total >= 8, 'only ' + total + ' cards')
})

await check(P, 'Each walkthrough card points at the part of Hive it describes', async () => {
  const missing = []
  for (let n = 1; n < total; n++) {
    await press('Next')
    const c = await card()
    assert(c.step === n, `Next went to ${c.step}, wanted ${n}`)
    await wait(300)
    if (!(await card()).spot) missing.push(c.title)
  }
  assert(!missing.length, 'cards with nothing highlighted: ' + missing.join(', '))
  await press('Back')
  assert((await card()).step === total - 2, 'Back did not go back')
  await press('Next')
  await press('Start building')
  assert(!(await card()), 'tour still open after the last card')
  assert(await a.eval(`return H.store.getState().settings.tourDone===true`), 'finishing was not remembered')
  assert(await a.eval(`return H.store.getState().page==='code'`), 'did not end on the Code page')
})

await check(P, 'The walkthrough does not come back by itself, and ? replays it', async () => {
  await a.eval(`await H.actions.closeProject();return 1`)
  await a.openProject(proj)
  await wait(800)
  assert(!(await card()), 'tour showed again on the next open')
  await a.eval(`document.querySelector('[data-tour="help"]').click();await w(400);return 1`)
  assert((await card())?.step === 0, '? did not start the tour')
  await a.eval(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));await w(300);return 1`)
  assert(!(await card()), 'Escape did not close the tour')
})

assert(!a.errors.length, 'page errors: ' + JSON.stringify(a.errors).slice(0, 300))
await a.kill()
process.exit(0)
