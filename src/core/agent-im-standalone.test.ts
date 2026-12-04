import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import { existsSync, mkdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { testTmpDir } from './test-tmp'
import { standaloneImDirectory, imRuntimeFor, standaloneImDispatch, watchImChanges } from './agent-im-standalone'

describe('standalone IM bridge', () => {
  const stops: Array<() => void> = []
  afterEach(() => { for (const stop of stops.splice(0)) stop() })

  it('selects only a migrated default profile, refuses to create a new managed inbox', () => {
    const root = testTmpDir('im-select-')
    const directory = join(root, 'Agent IM')
    const userData = join(root, 'node-terminal')
    mkdirSync(directory); mkdirSync(userData)
    expect(standaloneImDirectory('darwin',root,userData)).toBeUndefined()
    symlinkSync(join(directory,'mail.sqlite'),join(userData,'agent-im.sqlite'))
    expect(standaloneImDirectory('darwin',root,userData)).toBe(directory)
    writeFileSync(join(directory,'installed-v1'),'v1')
    expect(standaloneImDirectory('linux',root,userData)).toBeUndefined()
    expect(standaloneImDirectory('darwin',root,join(root,'dev-profile'))).toBeUndefined()
    expect(() => imRuntimeFor(directory,userData)).toThrow(/mailbox is missing/)
    expect(existsSync(join(directory,'mail.sqlite'))).toBe(false)
  })

  it('forwards verified identities and service refusals over a local Unix socket', async () => {
    const root = testTmpDir('im-rpc-')
    const identity = {project:'p',node:'a',session:'s',generation:'g',cli:'codex'}
    const bodies: unknown[] = []
    const server: Server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk)
      const body = JSON.parse(Buffer.concat(chunks).toString())
      bodies.push(body)
      expect(req.url).toBe('/v1/nodeterm')
      res.writeHead(body.operation === 'ack' ? 400 : 200)
      res.end(body.operation === 'ack' ? '{"ok":false,"error":"stale receipt"}' : '{"ok":true,"result":{"id":3}}')
    })
    stops.push(() => { server.close() })
    await new Promise<void>((resolve, reject) => server.once('error', reject).listen(join(root,'service.sock'), resolve))
    const input = {to:'b',body:'mail',thread:'job',key:'test'}
    expect(await standaloneImDispatch(root,identity,'send',[],input)).toEqual({id:3})
    expect(bodies[0]).toEqual({identity,operation:'send',args:[],input})
    await expect(standaloneImDispatch(root,identity,'ack',['r'],undefined)).rejects.toThrow(/stale receipt/)
  })

  it('schedules a catch-up and notices external signals even after file replacement', async () => {
    const root = testTmpDir('im-signal-')
    const schedule = vi.fn()
    const stop = watchImChanges(root,schedule)
    stops.push(stop)
    expect(schedule).toHaveBeenCalledTimes(1)
    writeFileSync(join(root,'changes'),'a')
    await vi.waitFor(() => expect(schedule.mock.calls.length).toBeGreaterThan(1))
    const before = schedule.mock.calls.length
    writeFileSync(join(root,'incoming'),'b')
    renameSync(join(root,'incoming'),join(root,'changes'))
    await vi.waitFor(() => expect(schedule.mock.calls.length).toBeGreaterThan(before))
  })
})
