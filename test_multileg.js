const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const ctx={}
vm.runInNewContext(fs.readFileSync('plus.js','utf8'),ctx)
const quotes=[[100,'CE',9],[100,'PE',10],[110,'PE',17],[110,'CE',2]]
assert.equal(ctx.pickContract({mode:'ATM offset',value:10,kind:'PE'},quotes),110)
assert.equal(ctx.pickContract({mode:'Premium',value:8,kind:'CE'},quotes),100)
assert.throws(()=>ctx.pickContract({mode:'Strike',value:99,kind:'CE'},quotes))
const leg={side:-1,lots:2,kind:'CE',strike:100,stop:40,target:40,retries:1}
const rows=[10,12,10,8,5].map((v,i)=>['2026-12-21 09:3'+i,0,0,0,v])
const test=r=>ctx.simulateLeg(leg,{rows:r,lot:10},'09:30','09:34',3)
const trades=test(rows)
assert.equal(trades.length,2)
assert.equal(trades[0].at(-1),-43)
assert.equal(trades[1].at(-1),37)
assert.equal(trades[1][3],'09:32')
assert.throws(()=>test(rows.filter((_,i)=>i!==2)),/gap/)
console.log('Multi-leg tests passed')
