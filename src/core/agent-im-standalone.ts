import { lstatSync, readlinkSync, statSync, watch, type FSWatcher } from 'node:fs'
import { request } from 'node:http'
import { join, resolve } from 'node:path'
import { ImRuntime, type ImIdentity } from '../../scripts/agent-mail/runtime.mjs'

/** Only the migrated, default macOS profile participates in this account's Agent IM. */
export function standaloneImDirectory(platform: NodeJS.Platform, appData: string, userData: string): string | undefined {
  if (platform !== 'darwin' || resolve(userData) !== resolve(appData, 'node-terminal')) return
  const directory = join(appData, 'Agent IM')
  const marker = lstatSync(join(directory, 'installed-v1'), { throwIfNoEntry: false })
  if (marker?.isFile()) return directory
  // The migration may already have linked this database when the marker was interrupted.
  const legacy = join(userData, 'agent-im.sqlite')
  if (lstatSync(legacy, { throwIfNoEntry: false })?.isSymbolicLink() &&
      resolve(userData, readlinkSync(legacy)) === join(directory, 'mail.sqlite')) return directory
}

export function imRuntimeFor(directory: string | undefined, userData: string): ImRuntime {
  if (!directory) return new ImRuntime(join(userData, 'agent-im.sqlite'))
  const database = join(directory, 'mail.sqlite')
  const file = statSync(database, { throwIfNoEntry: false })
  if (!file?.isFile() || !file.size) throw Error('Agent IM mailbox is missing. Restore its database before using IM.')
  return new ImRuntime(database, { existingOnly: true })
}

/** The native hook has authenticated the node; the service verifies the complete runtime binding again. */
export function standaloneImDispatch(directory: string, identity: ImIdentity, operation: string, args: string[], input: unknown): Promise<unknown> {
  const payload = JSON.stringify({ identity, operation, args, input })
  return new Promise((resolveReply, reject) => {
    const req = request({
      socketPath: join(directory, 'service.sock'), path: '/v1/nodeterm', method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }
    }, response => {
      let data = ''
      response.setEncoding('utf8')
      response.on('error', reject)
      response.on('data', (chunk: string) => {
        data += chunk
        if (data.length > 2_000_000) response.destroy(Error('Agent IM response too large'))
      })
      response.on('end', () => {
        try {
          const reply = JSON.parse(data)
          if (response.statusCode !== 200 || reply.ok !== true) throw Error(reply.error || 'Agent IM refused the request')
          resolveReply(reply.result)
        } catch (error) { reject(error) }
      })
    })
    req.setTimeout(4500, () => req.destroy(Error('Agent IM service timed out')))
    req.on('error', reject)
    req.end(payload)
  })
}

/** Watch the parent so an atomic replacement of the changes file doesn't detach the watcher.
 * A successful reattachment also rechecks unread mail missed while the watch was down. */
export function watchImChanges(directory: string, schedule: () => void): () => void {
  let watcher: FSWatcher | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  const reconnect = () => {
    if (stopped) return
    watcher?.close()
    watcher = undefined
    if (!retry) retry = setTimeout(attach, 1500).unref()
  }
  function attach(): void {
    retry = undefined
    if (stopped) return
    try {
      watcher = watch(directory, { persistent: false }, (_event, file) => {
        if (!file || file === 'changes') schedule()
      })
      watcher.on('error', reconnect)
      schedule()
    } catch { reconnect() }
  }
  attach()
  return () => {
    stopped = true
    clearTimeout(retry)
    watcher?.close()
  }
}
