const assert=require('node:assert/strict')
const simulate=require('./portfolio')
const d=i=>'2025-01-0'+i
const series={A:{rows:[[d(1),10,12,10,11],[d(2),12,12,7,8],[d(3),9,10,9,10]],studies:[]},B:{rows:[[d(1),2,2,2,2],[d(3),2,2,2,2]],studies:[]}}
const cfg={start:d(1),end:d(3),capital:240,fee:0,entry:[['Close','>',10]],exit:[['Close','<',10]],mode:'every'}
const r=simulate(series,cfg)
assert.deepEqual(r.trades,[[d(2),'A','Buy',10,12,null],[d(3),'A','Sell',10,9,-30]])
assert.equal(r.curve[1][1],200)
assert.equal(r.curve[2][1],210)
assert.equal(r.curve[2][2],240)
assert.ok(Math.abs(r.drawdown+100/6)<1e-8)
assert.equal(simulate(series,{...cfg,start:d(2)}).trades.length,0)
assert.ok(Math.abs(simulate(series,{...cfg,fee:100}).trades[1][5]+28.89)<1e-8)
assert.throws(()=>simulate(series,{...cfg,start:d(4)}))
console.log('Portfolio checks passed')
