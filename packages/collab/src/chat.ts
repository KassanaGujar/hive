import type * as Y from 'yjs'
import type { ChatMsg } from './doc'

/**
 * Small talk vs plan ideas. The guess only drops what is clearly chatter (greetings, reactions, short yes/no
 * replies); anything that might be an idea stays for the Planner, which can still mark it as chatter later.
 */
const TALK_WORDS = new Set(
  (
    'hi hey hello yo sup hiya heya howdy lol lmao lmfao rofl haha hahaha hehe xd ok okay k kk ty thx thanks thank you np ' +
    'brb gtg g2g afk bbl ttyl nice cool great awesome sweet dope sick wow omg yes yeah yep yup ya ye no nope nah sure ' +
    'same true facts fr bet gm gn morning night good evening afternoon guys all everyone bro dude man welcome back bye ' +
    'cya later see u you soon sounds good perfect alright aight lets go hype gg wp np rip oof hmm hm mm ah oh uh um ' +
    'what whats up wyd how are r u doing going it is its im i am fine well too me also love this that agreed agree'
  ).split(' ')
)

const GREETINGS = new Set('hi hey hello yo sup hiya heya howdy thanks thank ty thx gm gn morning night bye cya welcome'.split(' '))

export function guessKind(text: string): 'talk' | 'plan' {
  const t = text.toLowerCase().replace(/[’']/g, '').trim()
  if (!t) return 'talk'
  // only emoji, punctuation or reactions like +1
  if (!/[a-z0-9]/.test(t.replace(/\+1|-1/g, ''))) return 'talk'
  const words = t.split(/[^a-z0-9]+/).filter(Boolean)
  if (words.length > 6) return 'plan'
  if (words.every((w) => TALK_WORDS.has(w))) return 'talk'
  // a greeting or thanks aimed at someone: "hey omar", "thanks Tess", "bye guys see you"
  const unknown = words.filter((w) => !TALK_WORDS.has(w))
  return GREETINGS.has(words[0]) && unknown.length === 1 && words.length <= 5 ? 'talk' : 'plan'
}

/** Whether a message should go to the Planner. A person's choice beats the Planner's, which beats the guess. */
export function isPlanWorthy(m: ChatMsg): boolean {
  return (m.kind ?? guessKind(m.text)) === 'plan'
}

/** Tag a message as small talk or a plan idea. The Planner ('auto') never overrides a person's choice. */
export function setMsgKind(chat: Y.Array<ChatMsg>, id: string, kind: 'talk' | 'plan', by: 'auto' | 'person') {
  const idx = chat.toArray().findIndex((m) => m.id === id)
  if (idx < 0) return
  const m = chat.get(idx)
  if (by === 'auto' && m.kindBy === 'person') return
  if (m.kind === kind && m.kindBy === by) return
  chat.doc!.transact(() => {
    chat.delete(idx, 1)
    chat.insert(idx, [{ ...m, kind, kindBy: by }])
  })
}

/** You can delete your own messages; the host can delete anyone's. Old messages without an id match by name. */
export function canDeleteMsg(m: ChatMsg, me: { id: string; name?: string }, isHost: boolean): boolean {
  if (isHost) return true
  return m.by ? m.by === me.id : !!me.name && m.author === me.name
}

/** Delete a message for everyone. Returns an undo that puts it back where it was, or null if it wasn't there. */
export function deleteMsg(chat: Y.Array<ChatMsg>, id: string): (() => void) | null {
  const idx = chat.toArray().findIndex((m) => m.id === id)
  if (idx < 0) return null
  const m = chat.get(idx)
  chat.delete(idx, 1)
  return () => {
    if (chat.toArray().some((x) => x.id === m.id)) return
    chat.insert(Math.min(idx, chat.length), [m])
  }
}

export type ChatNotify = 'all' | 'mentions' | 'off'

/**
 * What to show for a message that just arrived from someone else. The unread badge always counts it unless you are
 * looking at the chat; pop-ups follow your setting; desktop notifications only when Hive isn't the focused window.
 */
export function chatNotice(
  m: ChatMsg,
  me: { id?: string; name?: string },
  mode: ChatNotify,
  view: { onChat: boolean; focused: boolean }
): { badge: boolean; toast: boolean; desktop: boolean; mention: boolean } | null {
  const mine = m.by ? m.by === me.id : !!me.name && m.author === me.name
  if (mine) return null
  const mention = !!me.name && m.text.toLowerCase().includes(`@${me.name.toLowerCase()}`)
  const seeing = view.onChat && view.focused
  const pops = mode === 'all' || (mode === 'mentions' && mention)
  return { badge: !seeing, toast: pops && !seeing, desktop: pops && !view.focused, mention }
}
