const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const scope={}
vm.runInNewContext(fs.readFileSync('radar.js','utf8'),scope)
function state(price,open,high,low,prior=100){
 const r=[null,price,null,open,high,low]
 r[12]=prior
 return Array.from(scope.gapState(r))
}
assert.deepEqual(state(108,105,110,102),['Open',75,'Up'])
assert.deepEqual(state(92,95,98,90),['Open',25,'Down'])
assert.deepEqual(state(106,105,108,100),['Filled',75,null])
assert.deepEqual(state(101,98,102,97),['Filled',80,null])
assert.deepEqual(state(100,100,100,100),['Flat',null,null])
assert.deepEqual(state(100,105,110,null),[null,null,null])
const groups=fs.readFileSync('app.js','utf8').match(/const groups=(\{[^}]+\})\s+const nav/)[1]
assert.deepEqual(Object.values(vm.runInNewContext('('+groups+')')).flat().sort((a,b)=>a-b),Array.from({length:40},(_,i)=>i))
console.log('Gap direction, fill, price position and 40 navigation destinations passed')
assert.equal(scope.quoteDate('24-Dec-2026 15:29:00'),'2026-12-24')
assert.equal(scope.quoteDate('Unknown'),'')
const quote=[null,16,null,14,16,13,200]
quote[12]=15
const baseline=[15,13,100,Array.from({length:15},(_,i)=>i+1),15]
assert.deepEqual(Array.from(scope.intradayLevels(quote,baseline)),[15,13,2,100,'Above'])
quote[12]=14
assert(scope.intradayLevels(quote,baseline).every(v=>v===null))
console.log('Date parsing, RVOL, RSI and prior close guard passed')
