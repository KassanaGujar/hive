import { app } from 'electron'
import electronUpdater from 'electron-updater'
import { emit } from './ipc'
import { isNewer } from './version'

const { autoUpdater } = electronUpdater

const LATEST_RELEASE = 'https://api.github.com/repos/KassanaGujar/hive/releases/latest'

/** macOS only lets signed apps replace themselves, so unsigned Mac builds just ask GitHub for the latest version. */
async function latestMacVersion(): Promise<string | undefined> {
  const r = await fetch(LATEST_RELEASE, { headers: { accept: 'application/vnd.github+json' } })
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`)
  const tag = ((await r.json()) as { tag_name?: string }).tag_name
  return tag?.replace(/^v/, '')
}

const manual = process.platform === 'darwin'

/** Checks GitHub Releases on launch; Windows and Linux download in the background and install on restart. */
export function initUpdater() {
  if (!app.isPackaged) return
  if (manual) {
    setTimeout(async () => {
      try {
        const v = await latestMacVersion()
        if (v && isNewer(v, app.getVersion())) emit('updater:ready', { version: v, manual: true })
      } catch (e) {
        console.warn('[updater]', (e as Error).message)
      }
    }, 3000)
    return
  }
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-downloaded', (info) => emit('updater:ready', { version: info.version }))
  autoUpdater.on('error', (e) => console.warn('[updater]', e?.message))
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 3000)
}

export async function checkForUpdates() {
  if (!app.isPackaged) return { available: false, error: 'Updates only work in the installed app.' }
  try {
    const v = manual ? await latestMacVersion() : (await autoUpdater.checkForUpdates())?.updateInfo?.version
    return { available: !!v && isNewer(v, app.getVersion()), version: v }
  } catch (e) {
    return { available: false, error: (e as Error).message }
  }
}

export function installUpdate() {
  autoUpdater.quitAndInstall(false, true)
}
