import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../', import.meta.url))
const read = (path: string) => readFileSync(join(root, path), 'utf8')
const folder = 'docs/04-Architecture'
const source = read(folder + '/Editable-Diagrams.drawio')
const pages = [...source.matchAll(/<diagram\b[^>]*>[\s\S]*?<\/diagram>/g)].map(match => match[0])

describe('canonical final submission diagram evidence', () => {
  it('keeps three separately editable drawings with valid edge endpoints', () => {
    expect(pages).toHaveLength(3)
    for (const [index, name] of ['Architecture-Overview', 'CRC-Diagram', 'ER-Diagram'].entries()) {
      const pageName = ['Architecture', 'CRC', 'ER'][index]
      const page = pages[index]
      expect(page).toContain('name="' + pageName + '"')
      expect(page).toContain('<mxGraphModel')
      expect(page).toContain('<mxGeometry')
      expect(page).not.toContain('&amp;lt;br/')
      expect(page).not.toContain('&amp;#xa;')
      const ids = [...page.matchAll(/<mxCell\b[^>]*\bid="([^"]+)"/g)].map(match => match[1])
      expect(ids.length).toBeGreaterThanOrEqual(10)
      expect(new Set(ids).size).toBe(ids.length)
      const names = new Set(ids)
      for (const match of page.matchAll(/\b(?:source|target)="([^"]+)"/g)) {
        expect(names.has(match[1]), 'missing shape for edge endpoint ' + match[1]).toBe(true)
      }
      const png = readFileSync(join(root, folder, name + '.png'))
      expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    }
  })

  it('excludes inactive group classes and tables from the submitted CRC and ER', () => {
    for (const page of pages.slice(1)) {
      expect(page).not.toMatch(/GroupPlanService|GroupPlanningView|group_plans|group_participants/i)
    }
    const migrations = read('supabase/migrations/20261103000000_create_events.sql')
    expect(migrations).toContain('create table public.events')
    expect(migrations).not.toContain('create table public.group_plans')
    expect(migrations).not.toContain('create table public.group_participants')
    const groupProposal = read('supabase/proposals/20261120000000_group_plan_storage_REVIEW_ONLY.sql')
    expect(groupProposal).toContain('group_plans')
    expect(groupProposal).toContain('group_participants')
    expect(pages[1]).toContain('EventCatalog')
    expect(pages[2]).toContain('events')
    expect(pages[2]).toContain('auth.users')
    for (const field of ['event_id', 'title', 'host_name', 'description', 'location', 'event_date', 'start_time', 'end_time', 'created_at', 'tags', 'attend']) {
      expect(pages[2]).toContain(field)
    }
  })

  it('links the canonical drawing and distinguishes fixture schema from hosted deployment', () => {
    expect(read('README.md')).toContain(folder + '/Editable-Diagrams.drawio')
    const guide = read(folder + '/README.md')
    expect(guide).toContain('Groups is shown in grey because access is disabled')
    expect(guide).toContain('composite key (user_id, event_id)')
    expect(guide).toContain('confirmed by the database owner')
    expect(read('engineering/FINAL_PROJECT_ARCHITECTURE_TRACEABILITY.md')).toContain('review-only')
  })
})
