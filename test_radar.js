const {listEvents,grade}=require('./radar')
const assert=require('node:assert/strict')
const r=['TEST',110,5,55,2000,2,2,4,8,100,29,'Breakout','Bull','Yes',255,49,104,110,80,110,108]
assert.equal(grade(r),100)
assert.equal(listEvents([r],['TEST'],[true,true,true,true,true,true]).length,4)
assert.deepEqual(listEvents([r],['TEST'],[true]),['TEST Breakout'])
assert.deepEqual(listEvents([r],[],[true]),[])
console.log('Watchlist and quality checks passed')
