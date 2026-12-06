import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Diagram validation is a source-integrity check, not a substitute for opening
// the drawings in diagrams.net or reviewing the real SQL/auth implementation.
const root = fileURLToPath(new URL('../../', import.meta.url))
const read = (path: string) => readFileSync(join(root, path), 'utf8')
const crc = read('docs/history/diagrams/FINAL_PROJECT_CRC.drawio')
const er = read('docs/history/diagrams/FINAL_PROJECT_ER.drawio')

function diagrams(xml: string): string[] {
  return [...xml.matchAll(/<diagram\b[^>]*>[\s\S]*?<\/diagram>/g)].map(match => match[0])
}

describe('final CRC / ER drawing source and course evidence', () => {
  it('keeps two separately editable pages in both diagrams.net files', () => {
    for (const source of [crc, er]) {
      expect(source.startsWith('<?xml')).toBe(true)
      expect(source).toMatch(/<mxfile\b[^>]*pages="2"/)
      const pages = diagrams(source)
      expect(pages).toHaveLength(2)
      expect(source).not.toContain('&amp;lt;br/')
      expect(source).not.toContain('&amp;#xa;')
      for (const page of pages) {
        expect(page).toContain('<mxGraphModel')
        expect(page).toContain('<mxGeometry')
        const ids = [...page.matchAll(/<mxCell\b[^>]*\bid="([^"]+)"/g)].map(match => match[1])
        expect(ids.length).toBeGreaterThanOrEqual(10)
        expect(new Set(ids).size).toBe(ids.length)
        const names = new Set(ids)
        const refs = [...page.matchAll(/\b(?:source|target)="([^"]+)"/g)].map(match => match[1])
        for (const id of refs) expect(names.has(id), `missing shape for edge endpoint ${id}`).toBe(true)
      }
    }
  })

  it('does not claim deployed SQL for local Someday or account-related group plans', () => {
    const erPages = diagrams(er)
    expect(erPages[0]).toContain('public.events')
    expect(erPages[0]).toContain('NOT SQL')
    expect(erPages[0]).toContain('localStorage')
    expect(erPages[1]).toContain('PROPOSED')
    expect(erPages[1]).toContain('group_participants')
    expect(erPages[1]).toContain('auth.users')
    const migration = read('supabase/migrations/20261103000000_create_events.sql')
    expect(migration).toContain('create table public.events')
    expect(migration).not.toContain('create table public.group_plans')
    expect(migration).not.toContain('create table public.group_participants')
  })

  it('documents implementation boundaries and links the editable sources', () => {
    const crcPages = diagrams(crc)
    expect(crcPages[0]).toContain('EventCatalog')
    expect(crcPages[0]).toContain('Someday')
    expect(crcPages[1]).toContain('GroupPlanService')
    expect(crcPages[1]).toContain('authorization')

    const guide = read('docs/history/FINAL_PROJECT_ARCHITECTURE_TRACEABILITY.md')
    const readme = read('README.md')
    for (const name of ['FINAL_PROJECT_CRC.drawio', 'FINAL_PROJECT_ER.drawio']) expect(guide).toContain(name)
    // Dec 3: the README links the final diagrams checked against staging; the November drafts say they are superseded.
    expect(readme).toContain('docs/diagrams/final/FINAL_DIAGRAMS.md')
    expect(readme).toContain('docs/diagrams/final/Editable-Diagrams.drawio')
    const final = read('docs/diagrams/final/Editable-Diagrams.drawio')
    expect(final.match(/<diagram /g)).toHaveLength(3)
    for (const page of ['Architecture', 'CRC', 'ER']) expect(final).toContain(`name="${page}"`)
    for (const draft of ['docs/history/diagrams/FINAL_PROJECT_CRC_PREVIEW.md', 'docs/history/diagrams/FINAL_PROJECT_ER_PREVIEW.md']) expect(read(draft)).toContain('Superseded on December 3, 2026')
    expect(guide).toContain('NOT IMPLEMENTED')
    expect(guide).toContain('NOT MIGRATED')
    expect(guide).toContain('Email-code sign-in and verified token gateway')
    expect(guide).toContain('feature OFF by default')
    expect(guide).toContain('NOT IMPLEMENTED')
    expect(read('docs/history/diagrams/FINAL_PROJECT_ER_PREVIEW.md')).toContain('not yet deployed')
    expect(read('docs/history/diagrams/FINAL_PROJECT_CRC_PREVIEW.md')).toContain('not connected yet')
  })
})


describe('canonical final diagrams, December 5 revision', () => {
  const source = read('docs/diagrams/final/Editable-Diagrams.drawio')
  const [architecture, model, database] = diagrams(source)
  const edges = (page: string) =>
    [...page.matchAll(/<mxCell\b[^>]*edge="1"[^>]*>/g)].map(match => match[0])
  const hasEdge = (page: string, from: string, to: string) =>
    edges(page).some(edge => edge.includes(`source="${from}"`) && edge.includes(`target="${to}"`))

  it('has three editable pages with unique IDs and valid connector endpoints', () => {
    expect(diagrams(source)).toHaveLength(3)
    for (const page of diagrams(source)) {
      const ids = [...page.matchAll(/<mxCell\b[^>]*\bid="([^"]+)"/g)].map(match => match[1])
      expect(new Set(ids).size).toBe(ids.length)
      for (const match of page.matchAll(/\b(?:source|target|parent)="([^"]+)"/g)) {
        expect(ids).toContain(match[1])
      }
      expect(page).not.toMatch(/Someday|GroupPlan|Groups/)
    }
  })

  it('uses unlabeled UML and Chen relationships and represents free-window and map dependencies', () => {
    for (const page of [model, database]) {
      for (const edge of edges(page)) expect(edge).toContain('value=""')
    }
    expect(model).toContain('startArrow=diamond;startFill=0')
    expect(model).toContain('startArrow=diamond;startFill=1')
    expect(model).toContain('dashed=1')
    expect(hasEdge(model, 'fit', 'free')).toBe(true)
    expect(hasEdge(model, 'fit', 'busy')).toBe(false)
    expect(hasEdge(model, 'mapview', 'mapPresenter')).toBe(true)
    expect(hasEdge(model, 'map', 'catalog')).toBe(false)
    expect(database).toContain('public.profiles')
    expect(database).toContain('public.my_plans')
    expect(database).toContain('rhombus;')
    expect(database).toContain('&lt;u&gt;id&lt;/u&gt;')
    expect(hasEdge(database, 'account', 'profile')).toBe(true)
    expect(hasEdge(database, 'account', 'event')).toBe(true)
    expect(hasEdge(database, 'account', 'busy')).toBe(true)
  })

  it('separates authentication, map location, and conditional calendar operations', () => {
    expect(hasEdge(architecture, 'map', 'presentMap')).toBe(true)
    expect(hasEdge(architecture, 'iframe', 'geo')).toBe(true)
    expect(hasEdge(architecture, 'directions', 'maps')).toBe(true)
    expect(hasEdge(architecture, 'guard', 'identity')).toBe(true)
    expect(hasEdge(architecture, 'identity', 'auth')).toBe(true)
    expect(hasEdge(architecture, 'otp', 'auth')).toBe(true)
    expect(hasEdge(architecture, 'calendarBusy', 'busyDb')).toBe(true)
    expect(architecture).toContain('calendar_busy_refresh')
    expect(architecture).toContain('RPC deployment unverified')
    expect(architecture).toContain('Not released')
    expect(architecture).toContain('Lost on restart')
    expect(architecture).toContain('watchPosition')
    expect(architecture).toContain('getCurrentPosition')
  })

  it('keeps direct-view PNGs beside the editable source', () => {
    for (const filename of ['Architecture-Overview.png', 'CRC-Diagram.png', 'ER-Diagram.png']) {
      const png = readFileSync(join(root, 'docs/diagrams/final', filename))
      expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
      expect(png.readUInt32BE(16)).toBeGreaterThan(1000)
      expect(png.readUInt32BE(20)).toBeGreaterThan(900)
    }
  })
})
