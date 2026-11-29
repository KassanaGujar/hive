import { useEffect, useLayoutEffect, useState } from 'react'
import { useStore, type Page } from '../store'

/** One card of the first-run walkthrough. `target` is a [data-tour] value; no target = a centred card. */
interface Step {
  target?: string
  page?: Page
  title: string
  body: string
}

export const TOUR: Step[] = [
  { title: 'Welcome to Hive', body: "Here's a quick look around. It takes about a minute, and you can skip it any time." },
  { target: 'code', page: 'code', title: 'Code', body: 'Your files, the editor and a terminal. Changes save by themselves.' },
  { target: 'run', page: 'code', title: 'Run your project', body: 'Run starts your app, website or script. Turn on Safe mode to keep a program inside this project folder.' },
  { target: 'ask', page: 'code', title: 'Ask AI', body: 'Ask about the file you have open. Suggested changes show as a diff you accept or reject.' },
  { target: 'team', page: 'team', title: 'AI team', body: 'Describe what you want built. A team of AI models plans it, writes it, and checks each other’s work.' },
  { target: 'chat', page: 'chat', title: 'Chat and plan', body: 'Talk ideas through with friends. The Planner turns plan ideas into a plan and skips the small talk.' },
  { target: 'models', page: 'models', title: 'Models', body: 'Pick the free AI models Hive uses. Each one says whether it will run well on this computer.' },
  { target: 'history', page: 'history', title: 'History', body: 'Every change, who made it and when. You can undo from here.' },
  { target: 'people', page: 'people', title: 'Work together', body: 'Share & invite sends a friend a link. You both edit the same project live, from your own computers.' },
  { target: 'home', page: 'code', title: 'Home', body: 'Go back to your projects, start a new one, or join a friend’s. The project name at the top has the same options.' },
  { target: 'help', title: "You're set", body: 'Press ? any time to see this tour again. Have fun building.' }
]

/** The walkthrough: a spotlight on one part of Hive at a time and a card beside it. */
export function Tour({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const step = TOUR[i]
  const last = i === TOUR.length - 1

  useEffect(() => {
    if (step.page) useStore.getState().set({ page: step.page })
  }, [i])

  // find the target (it may appear a moment after a page switch) and follow it on resize
  useLayoutEffect(() => {
    let raf = 0
    let tries = 0
    const find = () => {
      const el = step.target ? document.querySelector(`[data-tour="${step.target}"]`) : null
      if (step.target && !el && tries++ < 30) return void (raf = requestAnimationFrame(find))
      setRect(el ? el.getBoundingClientRect() : null)
    }
    find()
    const onResize = () => find()
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [i])

  const finish = () => {
    useStore.getState().set({ page: 'code' })
    onClose()
  }
  const next = () => (last ? finish() : setI(i + 1))
  const back = () => i > 0 && setI(i - 1)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight' || e.key === 'Enter') next()
      else if (e.key === 'ArrowLeft') back()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })

  const pad = 6
  const card = 320
  // card beside the target: right of things on the left rail, below things along the top, centred otherwise
  let pos: React.CSSProperties = { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
  if (rect) {
    if (rect.left < 120) pos = { left: rect.right + 16, top: Math.max(16, Math.min(rect.top - 8, window.innerHeight - 220)) }
    else pos = { left: Math.max(16, Math.min(rect.right - card, window.innerWidth - card - 16)), top: rect.bottom + 14 }
  }

  return (
    <div className="tour fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-labelledby="tour-title" data-tour-step={i}>
      {rect ? (
        <div
          className="tour-spot pointer-events-none fixed rounded-xl"
          // kept inside the window so the ring isn't cut off at an edge (Run sits in the top-right corner)
          style={{
            left: Math.max(2, rect.left - pad),
            top: Math.max(2, rect.top - pad),
            width: Math.min(rect.width + pad * 2, window.innerWidth - 4 - Math.max(2, rect.left - pad)),
            height: Math.min(rect.height + pad * 2, window.innerHeight - 4 - Math.max(2, rect.top - pad))
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-black/55" />
      )}
      <div className="tour-card card fixed flex flex-col gap-2 p-4" style={{ width: card, ...pos }}>
        <div className="flex items-center gap-1" aria-hidden="true">
          {TOUR.map((_, n) => (
            <span key={n} className={`h-1.5 rounded-full ${n === i ? 'w-4 bg-accent' : 'w-1.5 bg-line'}`} />
          ))}
          <span className="flex-1" />
          <span className="text-[11px] text-muted">
            {i + 1} of {TOUR.length}
          </span>
        </div>
        <h2 id="tour-title" className="display text-[17px] font-bold leading-tight">
          {step.title}
        </h2>
        <p className="text-[13px] leading-relaxed text-muted">{step.body}</p>
        <div className="mt-1 flex items-center gap-2">
          {!last && (
            <button className="btn-ghost text-[12px]" onClick={finish}>
              Skip tour
            </button>
          )}
          <span className="flex-1" />
          {i > 0 && (
            <button className="btn" onClick={back}>
              Back
            </button>
          )}
          <button className="btn-primary" onClick={next} autoFocus>
            {last ? 'Start building' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
