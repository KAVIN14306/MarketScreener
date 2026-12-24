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
