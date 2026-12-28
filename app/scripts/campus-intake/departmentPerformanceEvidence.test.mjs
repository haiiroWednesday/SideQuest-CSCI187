import test from 'node:test'
import assert from 'node:assert/strict'
import {departmentLinks,freeMusicClaims,collectDepartmentEvidence,DEPARTMENT_PAGES} from './departmentPerformanceEvidence.mjs'
const origin='https://scupresents.scu.edu'
const a=(path)=>'<a href="'+origin+path+'">Tickets</a>'
const now=new Date('2026-12-16T18:00:00Z')
test('department links are discovered from the current page, not fixed show slugs',()=>{
 assert.deepEqual(departmentLinks(a('/event/new-show')+a('/section/new-series')+a('/event/new-show')+a('/event/private?token=secret')+'<a href="https://example.invalid/event/x">x</a>'),[origin+'/event/new-show',origin+'/section/new-series'])
 assert.throws(()=>departmentLinks('<html>maintenance</html>'),/Unexpected/)
})
test('free section exposes current claims without generating recurring instances',()=>{
 const html='<h2>Fabulous &amp; Free Series</h2><p>50 Minute in-class performances<br>January 13-March 10, 2027<br>Wednesdays, 12:00 p.m.<br>Music Recital Hall</p><h4>COMING SOON</h4><p>50 Minute Free Performances<br>2026 - 2027 Season<br>Thursday, 5:30 p.m.<br>Music Recital Hall</p><h4>JANUARY 28 - RICHARD ROPER</h4>'
 const report=freeMusicClaims(html)
 assert.equal(report.status,'free-claims-received')
 assert.equal(report.claims.length,2)
 assert.equal(report.claims[0].schedulePending,true)
 assert.deepEqual(report.claims[0].dateText,['January 13-March 10, 2027'])
 assert.deepEqual(report.claims[1].notices,['JANUARY 28 - RICHARD ROPER'])
 assert.equal(report.claims[1].durationMinutes,50)
 assert.equal(report.claims[1].reviewState,'held')
 assert.deepEqual(freeMusicClaims('<h2>Something new</h2>'),{status:'free-section-not-observed',claims:[]})
 assert.equal(freeMusicClaims(html.replace('JANUARY 28','FEBRUARY 4')).claims[1].notices[0],'FEBRUARY 4 - RICHARD ROPER')
})
test('live discovery follows changed links, deduplicates and respects the shared parser result',async()=>{
 const calls=[]
 const run=slug=>collectDepartmentEvidence({approvedRead:true,now,read:async url=>{
  calls.push(url)
  if(url===DEPARTMENT_PAGES[0])return a('/event/'+slug)
  if(url===DEPARTMENT_PAGES[1])return a('/section/current-series')
  if(url===origin+'/section/current-series')return 'section'
  return 'detail'
 },discover:()=>[origin+'/event/'+slug,origin+'/event/canceled'],parse:(_html,url)=>url.endsWith('/canceled')?{omitted:'other'}:{record:{sourceUrl:url,end:null,reviewState:'held'}}})
 const first=await run('original'),second=await run('replacement')
 assert.equal(first.showtimePages,2);assert.deepEqual(first.omitted,{other:1})
 assert.equal(first.records[0].sourceUrl,origin+'/event/original')
 assert.equal(second.records[0].sourceUrl,origin+'/event/replacement')
 assert.equal(second.published,0)
 assert.ok(!JSON.stringify(second).includes('/original'))
 assert.equal(calls.length,10)
})
test('larger department HTML stays bounded by decoded bytes without raising the ticket limits', async () => {
  const music = a('/section/music') + ' '.repeat(3_588_650)
  const report = await collectDepartmentEvidence({ approvedRead: true, now,
    read: async (url, mime, limit) => {
      assert.equal(mime, 'text/html')
      if (DEPARTMENT_PAGES.includes(url)) {
        assert.equal(limit, 4_000_000)
        return url === DEPARTMENT_PAGES[0] ? music : a('/section/theatre')
      }
      assert.equal(limit, undefined)
      return 'ticket'
    },
    discover: () => [origin + '/event/show'],
    parse: () => ({ omitted: 'outsideWindow' }),
  })
  assert.equal(report.complete, true)
  assert.equal(report.ticketRoutes, 2)
  assert.equal(report.showtimePages, 1)
  const oversized = a('/event/show') + 'é'.repeat(2_000_000)
  assert.throws(() => departmentLinks(oversized), /Invalid department/)
  assert.throws(() => freeMusicClaims(oversized), /Invalid music/)
})

test('a failed department does not reuse old records or imply cancellation',async()=>{
 const result=await collectDepartmentEvidence({approvedRead:true,now,read:async url=>{
  if(url===DEPARTMENT_PAGES[0])throw Error('private@example.invalid')
  if(url===DEPARTMENT_PAGES[1])return a('/event/current')
  return 'detail'
 },discover:()=>[],parse:()=>({record:{title:'Current',reviewState:'held'}})})
 assert.equal(result.complete,false);assert.equal(result.records.length,1)
 assert.equal(result.freeMusic.status,'music-page-unavailable')
 assert.doesNotMatch(JSON.stringify(result),/private@example/)
 await assert.rejects(collectDepartmentEvidence({now,read:()=>assert.fail('network'),discover:()=>[],parse:()=>({})}),/Approved/)
})
