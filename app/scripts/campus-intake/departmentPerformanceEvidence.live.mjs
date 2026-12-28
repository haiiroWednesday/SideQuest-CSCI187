import {collectDepartmentEvidence} from './departmentPerformanceEvidence.mjs'
import {readPublic} from './independentSources.mjs'
import {discoverPresentsPages,parsePresentsPage} from './scuPresents.mjs'
try {
  const report=await collectDepartmentEvidence({approvedRead:true,
    read:(url,mime,maxBytes=2_000_000)=>readPublic(url,mime,fetch,maxBytes),
    discover:discoverPresentsPages,parse:parsePresentsPage})
  console.log(JSON.stringify({source:'scu-presents-live-department-discovery',...report}))
} catch {
  console.log(JSON.stringify({source:'scu-presents-live-department-discovery',status:'unavailable-or-invalid',published:0}))
}
