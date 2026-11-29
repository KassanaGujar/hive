import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { canDeleteMsg, chatNotice, deleteMsg, docParts, guessKind, isPlanWorthy, setMsgKind, type ChatMsg } from './index'

const msg = (text: string, extra: Partial<ChatMsg> = {}): ChatMsg => ({ id: `m${Math.random().toString(36).slice(2)}`, at: Date.now(), author: 'Tess', color: '#fff', text, channel: 'planning', ...extra })

describe('telling small talk from plan ideas', () => {
  it('marks greetings, reactions and short replies as small talk', () => {
    for (const t of ['hi', 'Hey!', 'lol', 'haha nice', 'ok', 'thanks!', 'brb', 'gn guys', '😂😂', 'good morning', "what's up", 'yeah', 'sounds good', '+1', 'how are you?', 'hey omar', 'thanks Tess!', 'gm everyone', 'bye guys see you'])
      expect(guessKind(t), t).toBe('talk')
  })
  it('keeps anything that could be an idea, a decision or a task', () => {
    for (const t of [
      'we should add a high score table',
      'Let’s use canvas instead of DOM for the board',
      'Omar can you do the login page?',
      'the snake should speed up every 5 apples',
      'no, use TypeScript',
      'what about multiplayer?',
      'ok but the menu needs a pause button'
    ])
      expect(guessKind(t), t).toBe('plan')
  })
  it("a person's choice wins over the guess", () => {
    expect(isPlanWorthy(msg('hi'))).toBe(false)
    expect(isPlanWorthy(msg('hi', { kind: 'plan', kindBy: 'person' }))).toBe(true)
    expect(isPlanWorthy(msg('we need a scoreboard', { kind: 'talk', kindBy: 'person' }))).toBe(false)
  })
})

describe('changing a message tag', () => {
  it('a person can flip a message; the Planner cannot override a person', () => {
    const doc = new Y.Doc()
    const p = docParts(doc)
    const m = msg('hi')
    p.chat.push([m])
    setMsgKind(p.chat, m.id, 'plan', 'person')
    expect(p.chat.get(0)).toMatchObject({ kind: 'plan', kindBy: 'person', text: 'hi' })
    setMsgKind(p.chat, m.id, 'talk', 'auto')
    expect(p.chat.get(0).kind).toBe('plan')
  })
})

describe('deleting chat messages', () => {
  const me = { id: 'me1', name: 'Tess' }
  it('you can delete your own messages; the host can delete anyone’s', () => {
    expect(canDeleteMsg(msg('x', { by: 'me1' }), me, false)).toBe(true)
    expect(canDeleteMsg(msg('x', { by: 'other', author: 'Omar' }), me, false)).toBe(false)
    expect(canDeleteMsg(msg('x', { by: 'other', author: 'Omar' }), me, true)).toBe(true)
    // messages from before ids were recorded: matched by name
    expect(canDeleteMsg(msg('x', { author: 'Tess' }), me, false)).toBe(true)
  })
  it('delete removes it everywhere and undo puts it back in the same place', () => {
    const doc = new Y.Doc()
    const p = docParts(doc)
    const a = msg('a'), b = msg('b'), c = msg('c')
    p.chat.push([a, b, c])
    const undo = deleteMsg(p.chat, b.id)
    expect(p.chat.toArray().map((m) => m.text)).toEqual(['a', 'c'])
    undo?.()
    expect(p.chat.toArray().map((m) => m.text)).toEqual(['a', 'b', 'c'])
    expect(deleteMsg(p.chat, 'nope')).toBeNull()
  })
})

describe('chat notifications', () => {
  const me = { name: 'Tess' }
  const from = (text: string) => msg(text, { author: 'Omar', by: 'o1' })
  it('all: every message from someone else, unless you are looking at the chat', () => {
    expect(chatNotice(from('hello'), me, 'all', { onChat: false, focused: true })).toEqual({ badge: true, toast: true, desktop: false, mention: false })
    expect(chatNotice(from('hello'), me, 'all', { onChat: true, focused: true })).toEqual({ badge: false, toast: false, desktop: false, mention: false })
    expect(chatNotice(from('hello'), me, 'all', { onChat: true, focused: false })).toMatchObject({ badge: true, desktop: true })
  })
  it('mentions: only messages that @mention you pop up; the badge still counts', () => {
    expect(chatNotice(from('hello'), me, 'mentions', { onChat: false, focused: true })).toEqual({ badge: true, toast: false, desktop: false, mention: false })
    expect(chatNotice(from('@Tess look'), me, 'mentions', { onChat: false, focused: false })).toEqual({ badge: true, toast: true, desktop: true, mention: true })
  })
  it('off: nothing pops up; your own messages never notify', () => {
    expect(chatNotice(from('@Tess look'), me, 'off', { onChat: false, focused: false })).toEqual({ badge: true, toast: false, desktop: false, mention: true })
    expect(chatNotice(msg('mine', { author: 'Tess' }), me, 'all', { onChat: false, focused: false })).toBeNull()
  })
})
