const {listEvents,grade}=require('./radar')
const assert=require('node:assert/strict')
const r=['TEST',110,5,55,2000,2,2,4,8,100,29,'Breakout','Bull','Yes',255,49,104,110,80,110,108]
assert.equal(grade(r),100)
assert.equal(listEvents([r],['TEST'],[true,true,true,true,true,true]).length,4)
assert.deepEqual(listEvents([r],['TEST'],[true]),['TEST Breakout'])
assert.deepEqual(listEvents([r],[],[true]),[])
console.log('Watchlist and quality checks passed')
const ctx={}
require('node:vm').runInNewContext(require('node:fs').readFileSync('radar.js','utf8'),ctx)
const setup=[...r]
setup[16]=110
setup[5]=1.2
assert.equal(ctx.breakoutDetails(setup).status,'Near pivot')
assert.equal(ctx.breakoutDetails(setup).score,75)
assert.equal(ctx.breakoutDetails(setup).band,'A')
setup[13]='No'
assert.equal(ctx.breakoutDetails(setup).band,'B')
setup[5]=1
assert.equal(ctx.breakoutDetails(setup).band,'C')
setup[16]=120
assert.equal(ctx.breakoutDetails(setup),null)
assert.equal(ctx.breakoutDetails(r).status,'Confirmed')
console.log('Quality thresholds and pivot rules passed')
