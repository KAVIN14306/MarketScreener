const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const scope={validMinutes:require('./derivatives').validMinutes}
vm.runInNewContext(fs.readFileSync('plus.js','utf8'),scope)
const date='2026-12-16',ref=[date,25000,'PE',1]
ref[9]=20;ref[10]=10;ref[16]=1
const a=[date+' 09:15',12,14,11,12,2],b=[date+' 09:16',14,15,10,11,1]
const broker={lot:65,rows:[a]},item={lot:65,date,strike:25000,type:'PE',rows:[a,b]}
const extra=scope.verifiedSupplement(item,ref,broker)
scope.money=n=>n.toFixed(2)
const lockLeg={lot:10,rows:[10,14,9,15].map((v,i)=>[date+' 09:'+(15+i),v,v,v,v,1])}
const trace=[]
const locked=scope.pairedDay(lockLeg,lockLeg,'09:15','09:18',1,0,0,0,undefined,0,60,30,trace)
assert.equal(locked[3],'Profit lock')
assert.equal(locked[4],-20)
assert.equal(trace.length,2)
assert.equal(scope.pairedDay(lockLeg,lockLeg,'09:15','09:18',1,0,0,0,undefined,0,90,30)[3],'Time')
const complete={lot:65,rows:[a,b]}
assert.equal(scope.pairedDay(complete,complete,'09:15','09:16',-1,10,0,0,undefined,.25)[4],55)
assert.equal(scope.pairedSession(date,date,'expiry','3'),true)
assert.equal(scope.pairedSession(date,date,'other',''),false)
assert.equal(scope.pairedSession(date,date,'all','2'),false)
assert.equal(extra.rows.length,1)
assert.equal(extra.rows[0][0],b[0])
assert.equal(broker.rows.length,1)
const check=ref.slice()
check[6]=2
assert.throws(()=>scope.verifiedSupplement(item,check,broker),/Volume exceeds/)
check[6]=3
assert.equal(scope.verifiedSupplement(item,check,broker).rows.length,1)
check[14]=1
assert.throws(()=>scope.supplementDay(broker,item,check),/Execution count/)
const failures=[]
const paired=(ce,pe)=>scope.pairedDay(ce,pe,'09:15','09:16',1,0,0,0,(...args)=>failures.push(args))
paired(broker,{lot:65,rows:[a,b]})
paired(broker,{})
paired(broker,{lot:1,rows:[a]})
assert.deepEqual(failures,[['Missing minute','CE','09:16'],['No session bars','PE','09:15'],['Lot mismatch','CE + PE','09:15']])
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
