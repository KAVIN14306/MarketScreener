const {listEvents,grade}=require('./radar')
const assert=require('node:assert/strict')
const {compareScans}=require('./radar')
{
 const old=['ABC','Daily','2026-12-21',100,'Hammer','Forming',101]
 const next=['ABC','Daily','2026-12-22',102,'Hammer','Break up',101]
 const absent=['ABC','Daily','—',null,'—','Unavailable',null]
 const none=['ABC','Daily','2026-12-22',102,'—','No match',null]
 assert.deepEqual(compareScans([old],[next])[0].slice(2,7),['Changed','Hammer','Forming','Break up',2])
 for(const [a,b,k] of [[none,next,'New'],[old,none,'Ended'],[old,old,'Unchanged'],[old,absent,'Not comparable'],[absent,next,'Not comparable']])
  assert.equal(compareScans([a],[b])[0][2],k)
 assert.equal(compareScans([],[next])[0][2],'Not comparable')
}
const {orbitPatterns}=require('./radar')
const {patternBars}=require('./radar')
const dayBars=Array.from({length:75},(_,i)=>['2026-12-22 '+new Date(Date.UTC(2026,11,22,9,15+i*5)).toISOString().slice(11,16),0,0,0,i+1])
const endTime=Date.parse('2026-12-22T15:30:00+05:30')
assert.equal(patternBars(dayBars,60,endTime).length,7)
assert.equal(patternBars(dayBars,15,endTime).length,25)
assert.equal(patternBars(dayBars,30,endTime).at(-1)[1],75)
assert.equal(patternBars(dayBars,15,endTime-60000).length,24)
assert.equal(patternBars(dayBars.filter((_,i)=>i!==70),15,endTime).length,1)
assert.deepEqual(patternBars([['2026-11-30',0,0,0,88],...dayBars],0,endTime),[['2026-11',88]])
for(const sign of [1,-1]){
 const mirror=x=>sign===1?x:220-x
 const three=Array(64).fill(106)
 three[24]=three[39]=three[54]=100
 three[63]=108
 assert.ok(orbitPatterns(three.map(mirror)).some(r=>r[0]===(sign===1?'Triple bottom':'Triple top')))
 three[39]=93
 assert.ok(orbitPatterns(three.map(mirror)).some(r=>r[0]===(sign===1?'Inverse head and shoulders':'Head and shoulders')))
 const pennant=Array(43).fill(100).concat([101,102,103,104,105,106,107,108,109,110,109,105,108,106,107,108,106,107,107,107,111])
 assert.ok(orbitPatterns(pennant.map(mirror)).some(r=>r[0]===(sign===1?'Bull pennant':'Bear pennant')))
 const wider=Array(43).fill(100).concat([1,2,3,4].flatMap(n=>[100+n,100-n,100,100,100]),105)
 assert.ok(orbitPatterns(wider).some(r=>r[0]==='Broadening formation'))
 const flag=Array(43).fill(100).concat([101,102,103,104,105,106,107,108,109,110,109,108,109,108,107,108,107,106,107,106,111])
 assert.ok(orbitPatterns(flag.map(mirror)).some(r=>r[0]===(sign>0?'Bull flag':'Bear flag')&&r[1]===(sign>0?'Break up':'Break down')))
 for(const shape of ['channel','wedge','Rectangle']){
  const bars=[0,1,2,3].flatMap(i=>{
   const low=95+(shape==='Rectangle'?0:i*(shape==='channel'?2:4))
   const high=107+(shape==='Rectangle'?0:i*2)
   return [low,high,low,high,low]
  })
  const label=shape==='Rectangle'?shape:(sign>0?'Rising ':'Falling ')+shape
  assert.ok(orbitPatterns(Array(43).fill(100).concat(bars,116).map(mirror)).some(r=>r[0]===label),label)
 }
}
const turns=Array(64).fill(105)
turns[31]=100
turns[41]=110
turns[54]=101
turns[63]=111
assert.deepEqual(orbitPatterns(turns),[['Double bottom','Break up',110]])
assert.deepEqual(orbitPatterns(turns.map(x=>210-x)),[['Double top','Break down',100]])
assert.deepEqual(orbitPatterns(Array(64).fill(50)),[])
for(const [name,up,down] of [['Ascending',3,0],['Descending',0,3],['Symmetrical',3,3]]){
 const path=Array(33).fill(100).concat([0,1,2].flatMap(i=>[90+i*up,110-i*down,...Array(8).fill(100)]),100)
 assert.equal(orbitPatterns(path).at(-1)[0],name+' triangle')
}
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
const bars=Array.from({length:23},(_,i)=>['2026-12-21 '+new Date(Date.UTC(2026,11,21,9,15*i+15)).toISOString().slice(11,16),100,110,90,105,i===21?300:100])
const time=Date.parse('2026-12-21T14:50:00+05:30')
assert.equal(ctx.volumeBar(bars,time).ratio,3)
assert.equal(ctx.volumeBar(bars,time).date,'2026-12-21 14:30')
assert.equal(ctx.volumeBar(bars.slice(1),time),null)
bars[0][5]=null
assert.equal(ctx.volumeBar(bars,time),null)
const delivery=[...r]
delivery[3]=60;delivery[15]=40
assert.deepEqual([...ctx.deliveryRow(delivery)],['TEST',60,40,20,5,1.5,110,2000,100])
delivery[15]=0
assert.equal(ctx.deliveryRow(delivery)[5],null)
delivery[15]=null
assert.equal(ctx.deliveryRow(delivery)[3],null)
const rangeTest=[...r]
rangeTest[17]=100;rangeTest[18]=50;rangeTest[1]=95
assert.deepEqual([...ctx.rangePosition(rangeTest).slice(4,7)],[5,90,90])
rangeTest[1]=50
assert.equal(ctx.rangePosition(rangeTest)[5],0)
rangeTest[17]=50
assert.equal(ctx.rangePosition(rangeTest)[6],null)
rangeTest[18]=null
assert.equal(ctx.rangePosition(rangeTest),null)
console.log('Range positions passed')
assert.equal(ctx.rsiMatch(31,30,30,2),true)
assert.equal(ctx.rsiMatch(29,30,30,1),true)
assert.equal(ctx.rsiMatch(30,31,30,1),false)
assert.equal(ctx.rsiMatch(40,null,30,2),false)
assert.equal(ctx.rsiMatch(40,null,30,3),true)
assert.equal(ctx.rsiMatch(29,null,30,0),true)
assert.equal(ctx.rsiMatch(29,31,101,1),false)
console.log('RSI crossing checks passed')
const slices=Array.from({length:5},(_,i)=>({ABC:[0,0,0,Array.from({length:15},(_,j)=>61-15*i+j)]}))
const closes=ctx.recentCloses(slices,'ABC',76)
assert.equal(closes.length,64)
assert.equal(closes[0],13)
assert.equal(closes[63],76)
assert.equal(ctx.recentCloses(slices,'XYZ',76),null)
assert.equal(ctx.recentCloses(null,'ABC',76),null)
assert.equal(ctx.recentCloses(slices,'ABC',0),null)
console.log('Trend order and missing history passed')
const momentumRow=(name,n)=>{const a=[name];for(const k of [5,7,8,22])a[k]=n;return a}
const scores=ctx.momentumRanks([momentumRow('A',1),momentumRow('B',2),momentumRow('C',2),momentumRow('D',4),momentumRow('E',null)])
assert.deepEqual([...scores.values()],[0,50,50,100])
assert.equal(scores.has('E'),false)
assert.equal(ctx.momentumRanks([momentumRow('A',1)]).size,0)
console.log('Momentum ranking and ties passed')
const quote=[]
quote[10]='24-Dec-2026 15:30:00';quote[14]=110
assert.equal(ctx.lowerClose(r,quote,'2026-12-24'),'At limit')
assert.equal(ctx.lowerClose(r,quote,'2026-12-23'),null)
quote[14]=100
assert.equal(ctx.lowerClose(r,quote,'2026-12-24'),'Away')
quote[14]=0
assert.equal(ctx.lowerClose(r,quote,'2026-12-24'),null)
console.log('Lower limit dates and missing bands passed')
const fy=['2025',8,null,0.9,2,1]
assert.equal(ctx.pennyQuality(60,fy),'Pass')
assert.equal(ctx.pennyQuality(null,fy),'Incomplete')
assert.equal(ctx.pennyQuality(0,fy),'Fail')
assert.equal(ctx.pennyQuality(12,[]),'Incomplete')
fy[3]=1
assert.equal(ctx.pennyQuality(12,fy),'Fail')
console.log('Penny screen boundaries passed')
const primary=['2026',9,null,0,null,null]
const merged=ctx.fillFinancials(primary,null,['stock',14,8,2,5,6])
assert.deepEqual([...merged.f],['2026',9,null,0,5,6])
assert.equal(primary[4],null)
assert.equal(merged.pe,14)
assert.equal(ctx.fillFinancials([],null,['fund',2,3,4,5,6]).missing.length,5)
const turn=ctx.financialReview(['PE','Debt','Profit','Sales'],[-1,-2,-10000000,20000000,100,'2026'])
assert.equal(turn[0],'Returned to profit')
assert.equal(turn[1],3)
assert.equal(turn[3],'Sales')
assert.equal(ctx.financialReview(['PE'],[null])[3],'PE')
assert.equal(ctx.financialReview(['Profit'],[null,null,-5,-7])[0],'Loss widened')
console.log('Financial review passed')
const fiscal=[null,null,null,-1e7,null,null,null,null,2,3e7,5e7]
assert.deepEqual([...ctx.fyContext(20,fiscal)],[-1,'Yahoo Finance',5,2,10])
fiscal[3]=null;fiscal[8]=-1
assert.deepEqual([...ctx.fyContext(20,fiscal)],[3,'TradingView',5,-1,null])
assert.equal(ctx.fyContext(20,null)[4],null)
console.log('Annual context tests passed')
const extra={period:'TTM',pe:.81,eps:2.08,checked:'2026-12-25'}
const patch=(date,px)=>ctx.applyEarnings('GRADIENTE',px,date,ctx.fillFinancials([],null,null),null,extra)
assert.equal(patch('2026-12-24',1.69).pe,.81)
assert.equal(patch('2026-12-24',2.2).pe,null)
assert.equal(patch('2027-01-30',1.69).pe,null)
const basisF=[];basisF[3]=-28774300000;basisF[10]=21933700000
const fel=ctx.applyEarnings('FEL',1,'2026-12-24',ctx.fillFinancials(['2022-03-31'],null,null),basisF,null)
assert.equal(fel.f[4].toFixed(2),'54.23')
assert.equal(basisF[2],undefined)
const stock=(s,n)=>{const x=[s];x[8]=x[22]=x[21]=n;return x}
const ratings=ctx.strengthRanks([stock('A',-1),stock('B',0),stock('C',0),stock('D',2),stock('E',null)])
assert.deepEqual([...ratings.values()],[1,50,50,99])
assert.equal(ctx.strengthRanks([stock('S',1)]).get('S'),50)
console.log('Relative strength ranks passed')
const weeks=Array.from({length:53},(_,i)=>[new Date(Date.UTC(2025,0,6+7*i)).toISOString().slice(0,10),0,0,0,100])
const prices=weeks.map(r=>r.slice())
prices[52][4]=120
const series=ctx.mansfieldSeries(prices,weeks,'2026-12-31')
assert.equal(series.length,2)
assert.equal(series[0][3],0)
assert.ok(Math.abs(series[1][3]-100*(1.2/(52.2/52)-1))<1e-8)
assert.equal(ctx.mansfieldSeries(prices,weeks.filter((_,i)=>i!==25),'2026-12-31').length,0)
assert.equal(ctx.mansfieldSeries(prices,weeks,weeks[51][0]).length,1)
console.log('Mansfield window, gaps and cutoffs passed')
