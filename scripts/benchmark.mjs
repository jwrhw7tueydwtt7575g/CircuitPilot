import fs from 'node:fs'
import assert from 'node:assert/strict'
const results=JSON.parse(fs.readFileSync('artifacts/results.json','utf8')).testResults.flatMap(f=>f.assertionResults)
const tasks=['compiler line','missing','stale binary','deny external index','ambiguous device','include resolution','scope','board selection expires approval','webview cannot dispatch upload or shell','HTTP 429','mask','scripted ok','scripted repeat','scripted stale','scripted shell','scripted port no approval','scripted port busy','scripted port disconnect','wrong pin','serial mismatch']
const rows=tasks.map(t=>{
const found=results.filter(r=>r.title===t)
assert.equal(found.length,1)
const r=found[0]
return '| '+t+' | '+(r.status==='passed'?'PASS':r.status==='failed'?'FAIL':'NOT_RUN')+' | '+r.duration.toFixed(3)+' |'
})
fs.writeFileSync('docs/BENCHMARK.md','# Automated fixture benchmark\n\nOne Vitest execution per case. Times are runner durations. Scripted cases use synthetic responses. No live tokens, cost, interventions or physical verification measured. Compilation and functional verification NOT_RUN in this table. See TEST_REPORT.md for real attempts.\n\n| Check | Result | ms |\n|---|---|---:|\n'+rows.join('\n')+'\n')
