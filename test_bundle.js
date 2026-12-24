const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const ctx={validMinutes:require('./derivatives').validMinutes}
vm.runInNewContext(fs.readFileSync('clearing.js','utf8'),ctx)
const header='symbol,expiry,strike,type,lot,timestamp,open,high,low,close,volume'
const first='NIFTY,2026-12-22,25500,CE,65,2026-12-21 09:15,5,7,3,6,100'
const second=first.replace('21 09','22 09')
const both=ctx.readMinuteBundle([header,first,second].join('\n'))
assert.equal(both.length,2)
assert.equal(both[1].rows[0][4],6)
assert.throws(()=>ctx.readMinuteBundle([header,first,first].join('\n')))
assert.throws(()=>ctx.readMinuteBundle([header,first.replace('21 09','23 09')].join('\n')))
console.log('Multi-session CSV checks passed')
