const assert=require('node:assert/strict')
const {validMinutes}=require('./derivatives')
const d='2026-12-22'
const a=[d+' 09:15',1,2,1,2,50],b=[d+' 09:17',2,3,2,2,0]
assert.equal(validMinutes([a,b],d).length,2)
for(const rows of [[a,a],[b,a],[],[[d+' 09:15',1,1,1,2,1]],[[d+' 15:30',1,2,1,2,1]]])assert.throws(()=>validMinutes(rows,d))
console.log('Replay validation passed')
