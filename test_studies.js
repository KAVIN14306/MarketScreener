const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const ctx={}
for(const file of ['insights.js','plus.js'])vm.runInNewContext(fs.readFileSync(file,'utf8'),ctx)
const bar=(day,time,p,v)=>['2026-12-'+day+' '+time,p,p,p,p,v]
const a=[bar(21,'09:15',5,1),bar(21,'09:20',9,3),bar(22,'09:15',10,1)]
const b=[bar(21,'09:15',3,0),bar(21,'09:20',4,1),bar(22,'09:15',7,1)]
const r=ctx.weightedPair(a,b)
assert.equal(r[0][2],null)
assert.equal(r[1][2],12)
assert.equal(r[2][2],17)
assert.equal(ctx.weightedPair(a,b.slice(1)).length,2)
console.log('Daily VWAP reset and timestamp alignment passed')
const gaps=ctx.minuteWindows([bar(22,'09:16',1,0),bar(22,'09:19',2,1)])
assert.equal(gaps.length,3)
assert.equal(gaps[1][2],2)
assert.equal(gaps.reduce((n,x)=>n+x[2],0),373)
const ref=['2026-12-22',25500,'CE',1,null,null,20,20,10,20,1]
const item={lot:65,date:ref[0],strike:ref[1],type:ref[2],rows:[bar(22,'09:15',4,10),bar(22,'09:16',7,20)]}
const stitched=ctx.supplementDay({lot:65,rows:[bar(22,'09:15',3,12)]},item,ref)
assert.equal(stitched.added,1)
assert.equal(stitched.rows[0][4],3)
assert.throws(()=>ctx.supplementDay({lot:5},item,ref))
assert.throws(()=>ctx.supplementDay({},{...item,rows:[bar(22,'09:16',30,1)]},ref))
