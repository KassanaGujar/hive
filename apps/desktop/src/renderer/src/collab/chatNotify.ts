import type * as Y from 'yjs'
import { chatNotice, type ChatMsg } from '@hive/collab'
import { invoke } from '../lib/api'
import { useStore } from '../store'
import { memberId, type ProjectSession } from './session'

/**
 * Watches the group chat for the whole time a project is open (on every page, not only Chat): counts unread
 * messages for the Chat badge and shows pop-ups / desktop notifications per the chatNotify setting.
 * Returns a stop function.
 */
export function watchChat(s: ProjectSession): () => void {
  // Messages that arrive while joining or catching up are history, not news.
  const since = Date.now() - 2000
  const onAdd = (e: Y.YArrayEvent<ChatMsg>, tr: Y.Transaction) => {
    if (tr.local) return
    const st = useStore.getState()
    const me = { id: memberId(), name: st.settings?.profile?.name }
    const mode = st.settings?.chatNotify ?? 'all'
    for (const item of e.changes.added) {
      for (const m of item.content.getContent() as ChatMsg[]) {
        if (m.at < since || (m.channel !== 'planning' && m.channel !== 'project')) continue
        // a re-tag replaces the message; that's not a new message
        if (e.changes.deleted.size && [...e.changes.deleted].some((d) => (d.content.getContent() as ChatMsg[]).some((x) => x.id === m.id))) continue
        const n = chatNotice(m, me, mode, { onChat: st.page === 'chat', focused: document.hasFocus() })
        if (!n) continue
        if (n.badge) useStore.setState((x) => ({ chatUnread: x.chatUnread + 1 }))
        const short = m.text.length > 90 ? m.text.slice(0, 87) + '…' : m.text
        if (n.toast) st.toast(`${m.author}${n.mention ? ' mentioned you' : ''}: ${short}`, 'info', { label: 'Open chat', run: () => useStore.getState().set({ page: 'chat' }) })
        if (n.desktop) invoke('notify', n.mention ? `${m.author} mentioned you` : `${m.author} in Hive`, m.text).catch(() => {})
      }
    }
  }
  s.parts.chat.observe(onAdd)
  return () => s.parts.chat.unobserve(onAdd)
}
