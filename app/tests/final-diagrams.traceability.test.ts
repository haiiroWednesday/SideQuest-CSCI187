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

describe('current submission diagrams', () => {
  it('validates the three current editable pages and the accompanying PNG files', () => {
    const folder = 'docs/diagrams/final'
    const pages = diagrams(read(folder + '/Editable-Diagrams.drawio'))
    expect(pages).toHaveLength(3)
    for (const [index, name] of ['Architecture', 'CRC', 'ER'].entries()) {
      const page = pages[index]
      expect(page).toContain(`name="${name}"`)
      const ids = [...page.matchAll(/<mxCell\b[^>]*\bid="([^"]+)"/g)].map(match => match[1])
      expect(ids.length).toBeGreaterThanOrEqual(10)
      expect(new Set(ids).size).toBe(ids.length)
      for (const match of page.matchAll(/\b(?:source|target)="([^"]+)"/g)) expect(ids).toContain(match[1])
      const filename = ['Architecture-Overview', 'CRC-Diagram', 'ER-Diagram'][index]
      expect([...readFileSync(join(root, folder, filename + '.png')).subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    }
    expect(pages[1]).toContain('Find events by words')
    expect(pages[2]).toContain('my_plans')
    expect(pages[2]).toContain('busy_times')
    expect(pages[2]).not.toMatch(/group_plans|group_participants/)
  })
})
