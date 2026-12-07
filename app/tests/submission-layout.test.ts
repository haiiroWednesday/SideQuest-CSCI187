import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../', import.meta.url))
const sections = ['01-Proposal-and-Interviews', '02-User-Requirements', '03-Specifications', '04-Architecture', '05-Usability-Testing', '06-Demo-Video']

describe('final submission layout', () => {
  it('keeps the six deliverables and one index', () => {
    const entries = readdirSync(join(root, 'docs'), { withFileTypes: true })
    expect(entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()).toEqual(sections)
    expect(entries.filter(entry => !entry.isDirectory()).map(entry => entry.name)).toEqual(['README.md'])
  })

  it('retains the required deliverables and canonical editable drawings', () => {
    for (const path of [
      ...sections.map(section => 'docs/' + section + '/README.md'),
      'docs/04-Architecture/Editable-Diagrams.drawio',
      'docs/04-Architecture/Architecture-Overview.png',
      'docs/04-Architecture/CRC-Diagram.png',
      'docs/04-Architecture/ER-Diagram.png',
      'docs/04-Architecture/Ports-and-Adapters.png',
      'docs/05-Usability-Testing/SideQuest-Usability-Study.pdf',
      'docs/06-Demo-Video/SideQuest-demo-video.mp4',
      'docs/06-Demo-Video/EXTRA_CREDIT.md',
      'REQUIREMENTS.md', 'SPECIFICATIONS.md', 'engineering/README.md',
    ]) expect(existsSync(join(root, path)), path).toBe(true)
  })
})
