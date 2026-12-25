const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const scope={validMinutes:require('./derivatives').validMinutes}
vm.runInNewContext(fs.readFileSync('plus.js','utf8'),scope)
const date='2026-12-16',ref=[date,25000,'PE',1]
ref[9]=20;ref[10]=10;ref[16]=1
const a=[date+' 09:15',12,14,11,12,2],b=[date+' 09:16',14,15,10,11,1]
const broker={lot:65,rows:[a]},item={lot:65,date,strike:25000,type:'PE',rows:[a,b]}
const extra=scope.verifiedSupplement(item,ref,broker)
assert.equal(extra.rows.length,1)
assert.equal(extra.rows[0][0],b[0])
assert.equal(broker.rows.length,1)
assert.throws(()=>scope.verifiedSupplement({...item,lot:60},ref,broker))
assert.throws(()=>scope.verifiedSupplement({...item,rows:[[b[0],12,22,10,11,1]]},ref,broker))
assert.equal(scope.verifiedSupplement({...item,rows:[[b[0],12,15,10,11,0]]},ref,broker),null)
ref[16]=0
assert.throws(()=>scope.verifiedSupplement(item,ref,broker))
assert.equal(scope.sessionSummary([ref])[0][6],1)
console.log('Supplement matching and bounds passed')
const short=['2026-12-21',25000,'PE',45],limited=['2026-12-22',25000,'CE',2]
short[16]=5; limited[16]=0
const sample=[short,limited,['2026-12-21',24800,'CE',375]]
assert.equal(scope.archiveSelection(sample,'','250','Both',6)[0],short)
assert.equal(scope.archiveSelection(sample,'','','CE',7)[0],limited)
assert.equal(scope.archiveSelection(sample,'2026-12-22','','PE',0).length,0)
scope.safeText=String
const grid=scope.archiveGrid(sample)
assert.match(grid,/data-index="2" aria-label="24800 CE 2026-12-21 375 minutes"/)
assert.match(grid,/data-index="0" aria-label="25000 PE 2026-12-21 45 minutes"/)
const boundRow=(n,t)=>{const r=[];r[3]=n;r[14]=t;return r}
assert.deepEqual([...scope.gapBounds([boundRow(1,1),boundRow(20,50),boundRow(360,500),boundRow(4,null),boundRow(375,700),boundRow(20,10)])],[5,1,2,2,699,45])
