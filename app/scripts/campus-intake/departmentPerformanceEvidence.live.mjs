import {collectDepartmentEvidence} from './departmentPerformanceEvidence.mjs'
import {readPublic} from './independentSources.mjs'
import {discoverPresentsPages,parsePresentsPage} from './scuPresents.mjs'
try {
  const report=await collectDepartmentEvidence({approvedRead:true,
    read:(url,mime)=>readPublic(url,mime,fetch,2_000_000),
    discover:discoverPresentsPages,parse:parsePresentsPage})
  console.log(JSON.stringify({source:'scu-presents-live-department-discovery',...report}))
} catch {
  console.log(JSON.stringify({source:'scu-presents-live-department-discovery',status:'unavailable-or-invalid',published:0}))
}
