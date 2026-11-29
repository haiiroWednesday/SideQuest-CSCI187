import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { waitForOwnedStartup } from './owned-server-startup.mjs'

test('refuses an occupied port even if another server is healthy', async () => {
  let requests = 0
  const other = createServer((_req, res) => { requests++; res.end('healthy') })
  await new Promise(resolve => other.listen(0, '127.0.0.1', resolve))
  const port = other.address().port
  const child = spawn(process.execPath, ['-e', `require('node:http').createServer().listen(${port}, '127.0.0.1', () => console.log('owned'))`], { stdio: ['ignore', 'pipe', 'ignore'] })
  try {
    await assert.rejects(waitForOwnedStartup(child, 'owned', 5000), /exited before owning/)
    assert.equal(requests, 0)
  } finally {
    child.kill()
    await new Promise(resolve => other.close(resolve))
  }
})

test('accepts the launched child only after its listen announcement', async () => {
  const child = spawn(process.execPath, ['-e', "require('node:http').createServer().listen(0, '127.0.0.1', () => console.log('owned'))"], { stdio: ['ignore', 'pipe', 'ignore'] })
  try { await waitForOwnedStartup(child, 'owned', 5000) } finally { child.kill() }
})
