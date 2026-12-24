const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const ctx={}
vm.runInNewContext(fs.readFileSync('wide.js','utf8'),ctx)
const close=(m,p)=>[m,0,0,0,p]
const a=[close('2024-12-31',100),close('2025-01-31',120),close('2025-02-27',90),close('2025-03-31',95),close('2025-04-30',85)]
const b=[close('2024-12-31',100),close('2025-01-31',110),close('2025-02-28',90),close('2025-03-31',95),close('2025-04-30',85)]
const rows=ctx.relativeSeasons(a,b,3,'2025-04')
assert.equal(rows.length,1)
assert.equal(rows[0][0],1)
assert.equal(rows[0][5],100)
assert(Math.abs(rows[0][4]-10)<1e-6)
assert.equal(ctx.relativeSeasons(a,b,3,'2029-01').length,0)
console.log('Matched month boundaries and excess returns passed')
