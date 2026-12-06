// FreeLLMAPI is selectable: the Free online tab finds a router on this PC, takes its unified key, switches on the
// router's own picks, and the AI team can call them. A stand-in router on a spare port plays FreeLLMAPI (no real one needed).
import http from 'node:http'
import { Hive, check, assert, until, freshDir } from './lib.mjs'
const P = 'P6'
const KEY = 'qa-local-only-key'
const seen = []
const router = http.createServer((req, res) => {
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    const authed = req.headers.authorization === `Bearer ${KEY}`
    seen.push({ url: req.url, authed })
    if (!authed) return res.writeHead(401, { 'content-type': 'application/json' }).end('{"error":"missing key"}')
    if (req.url === '/v1/models') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: [{ id: 'auto' }, { id: 'llama-3.3-70b' }] }))
    if (req.url === '/v1/chat/completions') {
      const j = JSON.parse(body || '{}')
      const text = `routed:${j.model}`
      if (j.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'x-routed-via': 'groq/llama' })
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`)
        res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\n`)
        return res.end('data: [DONE]\n\n')
      }
      return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }))
    }
    res.writeHead(404).end()
  })
})
await new Promise((r) => router.listen(0, '127.0.0.1', r))
const addr = `http://127.0.0.1:${router.address().port}/v1`

const a = await new Hive('freellm', 9438).launch()
await a.profileAs('Fay')
await a.openProject(await a.invoke('project:create', freshDir('freellm'), 'p'))
const setInput = (sel, value) =>
  `{const el=document.querySelector(${JSON.stringify(sel)});if(!el)throw new Error('no input '+${JSON.stringify(sel)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));}`

await check(P, 'The Free online tab offers FreeLLMAPI and says whether it is running on this PC', async () => {
  await a.eval(`H.store.getState().set({page:'models'});await w(800);[...document.querySelectorAll('[role=tab]')].find(b=>b.textContent==='Free online').click();await w(400);return 1`)
  await until(() => a.eval(`return /Found it running|Not running on this PC/.test(document.querySelector('[data-freellmapi-status]')?.textContent??'')`), 8000)
  const card = await a.eval(`return document.querySelector('[data-freellmapi]').textContent`)
  assert(card.includes('Unified key') && card.includes('How to install it'), 'card: ' + card.slice(0, 200))
})

await check(P, 'A wrong key is refused and nothing is saved', async () => {
  await a.eval(`${setInput('[data-freellmapi] input.font-mono', addr)}${setInput('[data-freellmapi] input[type=password]', 'wrong-key')}await w(100);[...document.querySelectorAll('[data-freellmapi] button')].find(b=>/Connect FreeLLMAPI/.test(b.textContent)).click();await w(1500);return 1`)
  const t = await a.eval(`return document.querySelector('[data-freellmapi]')?.textContent??''`)
  assert(/rejected/.test(t), 'no refusal shown: ' + t.slice(-160))
  assert(!(await a.invoke('custom:list')).length, 'saved anyway')
})

await check(P, 'Connecting with the unified key puts the router picks in the AI team, never as top tier', async () => {
  await a.eval(`${setInput('[data-freellmapi] input[type=password]', KEY)}await w(100);[...document.querySelectorAll('[data-freellmapi] button')].find(b=>/Connect FreeLLMAPI/.test(b.textContent)).click();await w(2000);return 1`)
  const list = await a.invoke('custom:list')
  assert(list.length === 1 && list[0].kind === 'freellmapi' && list[0].baseUrl === addr, 'saved: ' + JSON.stringify(list))
  const mine = (await a.invoke('models:installed')).filter((m) => m.name.includes('FreeLLMAPI'))
  const names = mine.map((m) => `${m.model}:${m.tier}`).sort()
  assert(JSON.stringify(names) === JSON.stringify(['auto:fast:worker', 'auto:lead', 'auto:smart:lead']), 'models: ' + JSON.stringify(names))
  assert(!(await a.eval(`return !!document.querySelector('[data-freellmapi]')`)), 'connect card still shown after connecting')
  const own = await a.eval(`[...document.querySelectorAll('[role=tab]')].find(b=>b.textContent==='Your keys').click();await w(500);return document.body.textContent.includes('No providers added yet')`)
  assert(own, 'FreeLLMAPI also listed under paid keys')
})

await check(P, 'A FreeLLMAPI model answers through the router with the unified key', async () => {
  const id = (await a.invoke('models:installed')).find((m) => m.model === 'auto:smart').id
  const text = await a.invoke('chat:once', id, [{ role: 'user', content: 'hi' }])
  assert(text.includes('routed:auto:smart'), 'reply: ' + text)
  assert(seen.filter((s) => s.url === '/v1/chat/completions').every((s) => s.authed), 'a request went without the key')
})

assert(!a.errors.length, 'page errors: ' + JSON.stringify(a.errors).slice(0, 300))
await a.kill()
router.close()
process.exit(0)
