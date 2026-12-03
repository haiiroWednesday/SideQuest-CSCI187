import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../', import.meta.url))
const sections = ['01-Proposal-and-Interviews', '02-User-Requirements', '03-Specifications', '04-Architecture', '05-Usability-Testing', '06-Demo-Video']

describe('final submission organization', () => {
  it('keeps exactly six numbered deliverable directories and one index', () => {
    const entries = readdirSync(join(root, 'docs'), { withFileTypes: true })
    expect(entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()).toEqual(sections)
    expect(entries.filter(entry => !entry.isDirectory()).map(entry => entry.name)).toEqual(['README.md'])
  })

  it('retains the required deliverables and supporting material', () => {
    for (const path of [
      'docs/01-Proposal-and-Interviews/README.md',
      'docs/02-User-Requirements/README.md',
      'docs/03-Specifications/README.md',
      'docs/04-Architecture/Architecture-Overview.png',
      'docs/04-Architecture/CRC-Diagram.png',
      'docs/04-Architecture/ER-Diagram.png',
      'docs/04-Architecture/Editable-Diagrams.drawio',
      'docs/05-Usability-Testing/Summary.md',
      'docs/05-Usability-Testing/Interview-Questions.md',
      'docs/05-Usability-Testing/Interview-Notes.pdf',
      'docs/05-Usability-Testing/Consent-Forms.md',
      'docs/06-Demo-Video/README.md',
      'engineering/kandel-rubric-evidence.json',
      'engineering/auth/verification-code.html',
      'engineering/diagrams/FINAL_PROJECT_CRC.drawio',
      'engineering/diagrams/FINAL_PROJECT_ER.drawio',
    ]) expect(existsSync(join(root, path)), path).toBe(true)
    const index = readFileSync(join(root, 'docs/README.md'), 'utf8')
    for (const section of sections) expect(index).toContain(section + '/')
  })
})
