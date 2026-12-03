import { auditCampusSources, auditSelection } from './auditCampusSources'

async function main() {
  const receipts = await auditCampusSources(auditSelection(process.argv.slice(2)))
  console.log(JSON.stringify({ checkedAt: new Date().toISOString(), receipts }, null, 2))
  if (receipts.some(receipt => receipt.status === 'failed')) process.exitCode = 1
}
void main().catch(error => { console.error(error instanceof Error ? error.message : 'Audit failed'); process.exitCode = 1 })
