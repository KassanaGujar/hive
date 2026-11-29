// A build must be visible while it runs and after it finishes: live code on the AI team page, a banner on Code that
// says where the draft files are. (Found 2026-11-29: a real build wrote 5 files into its draft and looked like nothing.)
// Simulated run state, no AI needed.
import { Hive, check, assert, wait, freshDir } from './lib.mjs'
const P = 'P5'
const a = await new Hive('runvis', 9436).launch()
await a.profileAs('Tess')
const proj = await a.invoke('project:create', freshDir('runvis'), 'game')
await a.openProject(proj)
await a.invoke('fs:write', '.hive/worktrees/run-x/_integration/game.js', 'let score = 0\nfunction tick() { score++ }\n')
const draft = proj.replace(/\\/g, '/') + '/.hive/worktrees/run-x/_integration'
const setRun = (phase) =>
  a.eval(`const s=H.store.getState();s.set({runs:[{id:'run-x',goal:'snake game',phase:${JSON.stringify(phase)},createdAt:Date.now(),tasks:[{id:'t1',runId:'run-x',title:'loop',description:'',files:['game.js'],dependsOn:[],owner:'bee',status:'merged',attempts:1,log:[]}],agents:[],baseBranch:'main',previewDir:${JSON.stringify(draft)}}]});await w(300);return 1`)
const banner = () => a.eval(`const b=document.querySelector('[data-run-banner]');return b?{phase:b.dataset.runBanner,text:b.textContent}:null`)

await check(P, 'While the AI team builds, the Code page says so and offers the live view', async () => {
  await setRun('working')
  await a.eval(`H.store.getState().set({page:'code',codeView:'files',live:[{path:'.hive/worktrees/run-x/_integration/game.js',agent:'bee',taskId:'t1',runId:'run-x',at:Date.now()}]});await w(400);return 1`)
  const b = await banner()
  assert(b?.phase === 'working' && /building in a draft copy: 1 file/.test(b.text) && b.text.includes('Watch live'), 'banner: ' + JSON.stringify(b))
  await a.eval(`[...document.querySelectorAll('[data-run-banner] button')].find(x=>x.textContent==='Watch live').click();await w(300);return 1`)
  assert(await a.eval(`return H.store.getState().codeView==='live'`), 'Watch live did not open the live view')
})

await check(P, 'The AI team page shows the code being written while you watch it', async () => {
  await a.eval(`H.store.getState().set({page:'team'});await w(1500);return 1`)
  const live = await a.eval(`const s=document.querySelector('[data-live-here]');return s?{text:s.textContent,tiles:s.querySelectorAll('.live-tile').length,code:s.querySelector('.view-lines')?.textContent??''}:null`)
  assert(live && live.tiles === 1 && /Writing now: 1 file/.test(live.text), 'live section: ' + JSON.stringify(live))
  assert(live.code.includes('score'), 'code not shown: ' + JSON.stringify(live.code.slice(0, 80)))
})

await check(P, 'A finished build says its files are waiting in a draft and how to see them', async () => {
  await setRun('awaiting-merge-approval')
  await a.eval(`H.store.getState().set({page:'code'});await w(300);return 1`)
  const b = await banner()
  assert(b?.phase === 'awaiting-merge-approval' && /draft until you merge/.test(b.text) && b.text.includes('Review and merge'), 'banner: ' + JSON.stringify(b))
  await a.eval(`[...document.querySelectorAll('[data-run-banner] button')].find(x=>x.textContent==='See the draft files').click();await w(600);return 1`)
  const ex = await a.eval(`const s=H.store.getState();return {root:s.explorerRoot?.dir,side:s.side,names:[...document.querySelectorAll('[data-path]')].map(e=>e.getAttribute('data-path'))}`)
  assert(ex.root === draft && ex.side === 'explorer', 'explorer not on the draft: ' + JSON.stringify(ex))
  assert(ex.names.some((n) => n.endsWith('game.js')), 'draft file not listed: ' + JSON.stringify(ex.names))
  await setRun('done')
  assert(!(await banner()), 'banner stayed after merging')
})

assert(!a.errors.length, 'page errors: ' + JSON.stringify(a.errors).slice(0, 300))
await a.kill()
process.exit(0)
