import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'

const root = new URL('../../', import.meta.url)
type Evidence = { file: string; title: string }
const evidence = (file: string, ...titles: string[]): Evidence[] => titles.map(title => ({ file, title }))

// Named executable cases are a partial baseline, not a certification of feature coverage.
const requirements = [
  { id: 'R1', scope: 'active', cases: evidence('app/tests/posting.form.test.tsx',
    'posts to the catalog, shows the new ID, and lists the event with its host',
    'flags reversed times on END and a missing host name at the same time',
    'caps the date input one campus year ahead and shows a field error beyond it',
    'shows an honest error on server failure and keeps what the user typed') },
  { id: 'R2', scope: 'active', cases: [
    ...evidence('app/tests/campusCalendars.test.ts', 'adds club listings next to posted ones, skips one the SCU calendar already lists, and finds each by ID', 'keeps the last good read when a later read fails, and reports the failure'),
    ...evidence('app/tests/scu-calendar.test.ts', 'refreshes automatically, preserves saved IDs across reschedules, and removes cancellations'),
    ...evidence('app/e2e/shared-catalog.spec.ts', 'a shared catalog read failure offers retry and never silently switches to browser storage')] },
  { id: 'R3', scope: 'active', cases: [
    ...evidence('app/tests/model.fits.test.ts', 'accepts an event exactly matching the window', 'validates clock times and real calendar dates'),
    ...evidence('app/tests/deviceBusy.test.ts', 'still has its busy time after a reload', 'reports a refused write and never throws when the browser blocks storage'),
    ...evidence('app/e2e/google-import.spec.ts', 'Google consent preserves the signed-in tab and refreshes its busy times')] },
  { id: 'R4', scope: 'active', cases: [
    ...evidence('app/e2e/shared-catalog.spec.ts', 'independent browser sessions share public posts and keep their personal plans separate', 'failed plan lookups retain the ID, allow retry, and still allow local removal while offline'),
    ...evidence('app/tests/dropInPlan.oracle.test.ts', 'finds a feasible arrangement even when the earlier deadline must go second', 'matches exhaustive two- and three-plan scenarios with and without fixed obstacles')] },
  { id: 'R5', scope: 'disabled', cases: [] },
  { id: 'R6', scope: 'disabled', cases: [] },
  { id: 'R7', scope: 'active', cases: evidence('app/e2e/accessibility-release-gate.spec.ts', 'a populated mobile Discover event and walking-directions control remain accessible', 'denied location permission preserves keyboard and read-only map alternatives') },
  { id: 'R8', scope: 'active', cases: evidence('app/tests/ask-words.view.test.tsx', 'stays on screen, says ASK without AI, and finds events by their words', 'falls back to the word search when the AI does not answer') },
  { id: 'R9', scope: 'active', cases: [
    ...evidence('app/tests/architecture.boundaries.test.ts', 'Model modules have no React, View or Controller imports'),
    ...evidence('app/e2e/shared-catalog.spec.ts', 'production build keeps database credentials on the server and posts through its API'),
    ...evidence('app/e2e/cross-browser.spec.ts', 'core pages, invalid posting feedback and phone layout work @cross-browser')] },
] as const

function isAssertion(node: ts.Node): boolean {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return false
  let receiver: ts.Expression = node.expression.expression
  while (ts.isPropertyAccessExpression(receiver)) receiver = receiver.expression
  return ts.isCallExpression(receiver) && ts.isIdentifier(receiver.expression) && receiver.expression.text === 'expect'
}

function hasAssertion(node: ts.Node): boolean {
  return isAssertion(node) || Boolean(ts.forEachChild(node, child => hasAssertion(child) || undefined))
}

// Parse declarations instead of treating comments, strings or skipped suites as evidence.
function registeredCases(source: string, file = 'fixture.ts'): string[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  const titles: string[] = []
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression
      if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)
        && ['describe', 'test', 'it'].includes(callee.expression.text) && ['skip', 'todo', 'only', 'skipIf', 'runIf', 'fixme'].includes(callee.name.text)) return
      const [title, callback] = node.arguments
      if (ts.isIdentifier(callee) && ['it', 'test'].includes(callee.text)
        && title && ts.isStringLiteral(title) && callback
        && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) && hasAssertion(callback.body)) {
        titles.push(title.text)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return titles
}

describe('final-project rubric case traceability (evidence integrity, not a grade)', () => {
  it('covers the current requirement IDs and keeps disabled features distinct', () => {
    const spec = readFileSync(new URL('REQUIREMENTS.md', root), 'utf8')
    const ids = Array.from(spec.matchAll(/^## (R\d+):/gm), match => match[1])
    expect(requirements.map(r => r.id)).toEqual(ids)
    for (const row of requirements) {
      const heading = spec.split('\n').find(line => line.startsWith(`## ${row.id}:`))!
      expect(row.scope === 'disabled', row.id).toBe(heading.includes('(switched off)'))
      if (row.scope === 'active') expect(row.cases.length, row.id).toBeGreaterThan(0)
    }
  })

  it('requires a named registered case with a real assertion for every mapped reference', () => {
    const cache = new Map<string, string[]>()
    for (const row of requirements) for (const item of row.cases) {
      expect(item.file).toMatch(/^app\/(tests|e2e)\/[\w./-]+\.(test|spec)\.tsx?$/)
      expect(item.file).not.toContain('..')
      if (!cache.has(item.file)) {
        const file = fileURLToPath(new URL(item.file, root))
        cache.set(item.file, registeredCases(readFileSync(file, 'utf8'), file))
      }
      expect(cache.get(item.file), `${row.id}: ${item.file} :: ${item.title}`).toContain(item.title)
    }
  })

  it('rejects placeholder, comment-only, skipped and unasserted test evidence', () => {
    const source = `
      // it('comment', () => { expect(true).toBe(true) })
      const fake = "it('string', () => expect(true).toBe(true))"
      it('empty', () => {})
      it('no matcher', () => { expect(1) })
      it.skip('skipped', () => expect(1).toBe(1))
      describe.skip('disabled suite', () => { it('nested', () => expect(1).toBe(1)) })
      test('real', async () => { await expect(read()).rejects.toThrow('error') })
    `
    expect(registeredCases(source)).toEqual(['real'])
  })
})
