// Group chat: small talk vs plan ideas, delete, and notifications — two real Hive instances over a relay.
import { Hive, check, assert, until, wait, freshDir, startRelay, share, join } from './lib.mjs'
const P = 'P6'
const relay = await startRelay(4491, freshDir('chatf-relay'))
const tess = await new Hive('chatf-t', 9441).launch()
const omar = await new Hive('chatf-o', 9442).launch()
await tess.profileAs('Tess')
await omar.profileAs('Omar')
const proj = await tess.invoke('project:create', freshDir('chatf-tess'), 'proj')
await tess.openProject(proj)
const inv = await share(tess, relay.url)
await join(omar, freshDir('chatf-omar'), inv)

const page = (app, p) => app.eval(`H.store.getState().set({page:${JSON.stringify(p)}});await w(400);return 1`)
// type into the chat box and press Send, like a person
const say = (app, text) =>
  app.eval(`const i=document.querySelector('input[placeholder="Message the group…"]');if(!i)throw new Error('no chat box');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(text)});i.dispatchEvent(new Event('input',{bubbles:true}));
    await w(50);document.querySelector('button[aria-label="Send"]').click();await w(300);return 1`)
const msgsOn = (app) => app.eval(`return [...document.querySelectorAll('[data-msg]')].map(e=>({id:e.dataset.msg,kind:e.dataset.kind,text:e.querySelector('.whitespace-pre-wrap')?.textContent,canDelete:!!e.querySelector('[aria-label="Delete message"]')}))`)
const badge = (app) => app.eval(`return H.store.getState().chatUnread`)
const toasts = (app) => app.eval(`return H.store.getState().toasts.map(t=>t.text)`)

await page(tess, 'chat')
await page(omar, 'code')

await check(P, 'New chat messages show a badge and a pop-up on other pages', async () => {
  await say(tess, 'hey omar')
  await until(async () => (await badge(omar)) === 1, 8000).catch(() => {})
  assert((await badge(omar)) === 1, 'badge: ' + (await badge(omar)))
  const t = await toasts(omar)
  assert(t.some((x) => x.includes('Tess') && x.includes('hey omar')), 'toasts: ' + JSON.stringify(t))
  assert((await badge(tess)) === 0, 'your own message counted on your badge')
  await omar.eval(`[...document.querySelectorAll('nav[aria-label="Pages"] .rail-item')].find(b=>b.textContent.includes('Chat')).click();await w(500);return 1`)
  assert((await badge(omar)) === 0, 'opening Chat did not clear the badge')
})

await check(P, 'Group chat tells small talk from plan ideas and can hide small talk', async () => {
  // each check sets up its own page, so a partial rerun (QA_ONLY) doesn't depend on a skipped check
  await page(omar, 'chat')
  await page(tess, 'chat')
  await say(tess, 'lol nice')
  await say(tess, 'we should add a high score table')
  await until(async () => (await msgsOn(omar)).length >= 3, 8000)
  const all = await msgsOn(omar)
  const kind = (t) => all.find((m) => m.text === t)?.kind
  assert(kind('lol nice') === 'talk' && kind('hey omar') === 'talk' && kind('we should add a high score table') === 'plan', 'kinds: ' + JSON.stringify(all))
  await omar.eval(`[...document.querySelectorAll('[aria-label="Show messages"] button')].find(b=>b.textContent==='Plan ideas').click();await w(300);return 1`)
  const only = (await msgsOn(omar)).map((m) => m.text)
  assert(only.length === 1 && only[0] === 'we should add a high score table', 'filtered: ' + JSON.stringify(only))
  await omar.eval(`[...document.querySelectorAll('[aria-label="Show messages"] button')].find(b=>b.textContent==='All').click();await w(300);return 1`)
  const btn = await tess.eval(`return [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Update plan'))?.textContent`)
  assert(/\(1 new\)/.test(btn ?? ''), 'Planner would read small talk: ' + btn)
})

await check(P, 'Anyone can move a message between small talk and the plan; everyone sees it', async () => {
  await page(omar, 'chat')
  await page(tess, 'chat')
  const id = (await msgsOn(omar)).find((m) => m.text === 'lol nice').id
  await omar.eval(`const row=document.querySelector('[data-msg="${id}"]');[...row.querySelectorAll('button')].find(b=>b.textContent.includes('For the plan')).click();await w(400);return 1`)
  await until(async () => (await msgsOn(tess)).find((m) => m.id === id)?.kind === 'plan', 8000)
  const btn = await tess.eval(`return [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Update plan'))?.textContent`)
  assert(/\(2 new\)/.test(btn ?? ''), 'not queued for the Planner: ' + btn)
})

await check(P, 'People can delete their own chat messages, the host anyone’s, with undo', async () => {
  await page(omar, 'chat')
  await page(tess, 'chat')
  await say(omar, 'oops wrong chat')
  await until(async () => (await msgsOn(tess)).some((m) => m.text === 'oops wrong chat'), 8000)
  const onOmar = await msgsOn(omar)
  assert(!onOmar.find((m) => m.text === 'we should add a high score table').canDelete, "Omar can delete Tess's message")
  const mine = onOmar.find((m) => m.text === 'oops wrong chat')
  assert(mine.canDelete, 'Omar cannot delete his own message')
  assert((await msgsOn(tess)).find((m) => m.text === 'oops wrong chat').canDelete, 'host cannot delete a message')
  await omar.eval(`document.querySelector('[data-msg="${mine.id}"] [aria-label="Delete message"]').click();await w(400);return 1`)
  await until(async () => !(await msgsOn(tess)).some((m) => m.id === mine.id), 8000)
  await omar.eval(`const t=H.store.getState().toasts.find(t=>t.text==='Message deleted.');t.action.run();await w(400);return 1`)
  await until(async () => (await msgsOn(tess)).some((m) => m.id === mine.id), 8000)
  const order = (await msgsOn(tess)).map((m) => m.text)
  assert(order.at(-1) === 'oops wrong chat', 'undo put it in the wrong place: ' + JSON.stringify(order))
})

await check(P, 'Chat notifications can be set to mentions only or off', async () => {
  await page(omar, 'code')
  await omar.eval(`const s=await h.invoke('settings:set',{chatNotify:'mentions'});H.store.getState().set({settings:s});H.store.getState().set({toasts:[]});return 1`)
  const before = await badge(omar)
  await say(tess, 'anyone around')
  await until(async () => (await badge(omar)) === before + 1, 8000)
  assert(!(await toasts(omar)).some((x) => x.includes('anyone around')), 'popped up in mentions-only mode')
  await say(tess, '@Omar can you take the menu?')
  await until(async () => (await toasts(omar)).some((x) => x.includes('mentioned you')), 8000)
  await omar.eval(`const s=await h.invoke('settings:set',{chatNotify:'off'});H.store.getState().set({settings:s,toasts:[]});return 1`)
  await say(tess, '@Omar ping')
  await until(async () => (await badge(omar)) === before + 3, 8000)
  assert(!(await toasts(omar)).length, 'popped up while off: ' + JSON.stringify(await toasts(omar)))
})

await check(P, 'A past chat can be deleted for everyone, with undo', async () => {
  await tess.eval(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('New chat')).click();await w(500);return 1`)
  const n = () => omar.eval(`return H.session().doc.getArray('threads').length`)
  await until(async () => (await n()) === 1, 8000)
  await tess.eval(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Past chats')).click();await w(300);document.querySelector('[role=menuitem]').click();await w(300);
    [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Delete').click();await w(400);return 1`)
  await until(async () => (await n()) === 0, 8000)
  await tess.eval(`H.store.getState().toasts.find(t=>t.text.startsWith('Deleted')).action.run();await w(300);return 1`)
  await until(async () => (await n()) === 1, 8000)
})

assert(!tess.errors.length && !omar.errors.length, 'page errors: ' + JSON.stringify([...tess.errors, ...omar.errors]).slice(0, 400))
await tess.kill()
await omar.kill()
await relay.stop()
process.exit(0)
