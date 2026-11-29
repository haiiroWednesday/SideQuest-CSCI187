// A health check alone can answer from an unrelated process on the same port.
// Wait for the child process to announce its own successful listen first.
export function waitForOwnedStartup(child, expectedLine, timeoutMs = 25_000) {
  return new Promise((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => finish(new Error('Built SideQuest server did not announce its own listener.')), timeoutMs)
    function finish(error) {
      clearTimeout(timer)
      child.stdout.off('data', onData)
      child.off('error', onError)
      child.off('exit', onExit)
      if (error) reject(error)
      else {
        // Continue draining later server output without logging credentials or
        // letting a full pipe stall a long-running acceptance run.
        child.stdout.resume()
        resolve()
      }
    }
    function onData(chunk) {
      output += chunk.toString()
      if (output.split(/\r?\n/).includes(expectedLine)) finish()
      else if (output.length > 8192) finish(new Error('Unexpected server startup output.'))
    }
    function onError() { finish(new Error('Built SideQuest server could not start.')) }
    function onExit() { finish(new Error('Built SideQuest server exited before owning its port.')) }
    child.stdout.on('data', onData)
    child.once('error', onError)
    child.once('exit', onExit)
  })
}
