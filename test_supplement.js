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
