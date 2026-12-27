let directoryPromise
function directoryData(){
 return directoryPromise??=api('/directory').catch(()=>{directoryPromise=null;return {members:{},fo:[]}})
}
const radarMap=rows=>Object.fromEntries(rows.map(r=>[r[0],r]))
const prettyRows=rows=>rows.map(r=>r.map(v=>typeof v==='number'?num(v):v))
function breakoutDetails(r){
 if(!r[16]||r[1]<r[16]*.97||r[9]==null||r[5]==null)return null
 const confirmed=r[1]>r[16]
 const parts={RS:30*r[9]/100,Volume:25*Math.min(1,r[5]/2),Trend:20*(r[13]==='Yes'),Breakout:15*confirmed,Close:10*(r[19]>r[20]?(r[1]-r[20])/(r[19]-r[20]):0)}
 const score=Math.round(Object.values(parts).reduce((a,b)=>a+b,0))
 return {score,band:score>=75?'A':score>=55?'B':'C',status:confirmed?'Confirmed':'Near pivot',distance:100*(r[1]/r[16]-1),parts}
}
function grade(r){return breakoutDetails(r)?.score??null}
async function radarPage(i){
 $('body').innerHTML='<section class=hero id=rdHead>Loading market data…</section><div id=rdMain></div>'
 const box=$('rdMain'),head=$('rdHead')
 if(i===28)return notesDesk(head,box)
 try{
 const [d,dir,m]=await Promise.all([api('/desk?s=equity'),directoryData(),api('/market')])
 if(!box.isConnected)return
 const live=radarMap(m.rows),daily=radarMap(d.rows)
 head.innerHTML='<b>'+pages[i]+'</b> · NSE archive '+d.date+' · Rolling quotes '+pulseTime(m.updated)
 if(i===25)return listDesk(box,daily,live)
 if(i===26)return sectorDesk(box,dir,daily,live)
 if(i===27)return dayDesk(box,dir,live)
 if(i===23){
  const prev=d.dates.at(-2)
  const leaders=d.rows.filter(r=>r[11]==='Breakout').sort((a,b)=>grade(b)-grade(a))
  const stocks=a=>dataTable(['Stock','Close','Day %','RS','Volume ×','Quality'],prettyRows(a.slice(0,20).map(r=>[r[0],r[1],r[2],r[9],r[5],grade(r)])))
  box.innerHTML='<div class=pair><section><h2>Global cues</h2><div id=worldRows>Loading…</div><p>Yahoo Finance · local session dates · latest bars can be partial</p></section><section><h2>Market health</h2>'+pulseCards([['Advances',d.rows.filter(r=>r[2]>0).length],['Declines',d.rows.filter(r=>r[2]<0).length],['Stage 2',d.rows.filter(r=>r[13]==='Yes').length],['Breakouts',leaders.length]])+'<p>Based on the last NSE daily archive, including ETFs.</p><div id=rdFlow></div></section></div><div class=pair><section><h2>New Stage 2 entries</h2><div id=newStage>Comparing sessions…</div></section><section><h2>55-session breakouts</h2>'+stocks(leaders)+'</section></div><section><h2>Latest exchange announcements</h2><div id=rdNews>Loading…</div></section>'
  const fill=(id,path,fn)=>{const el=$(id);api(path).then(x=>el.innerHTML=fn(x)).catch(()=>el.textContent='Feed unavailable')}
  fill('worldRows','/world',x=>dataTable(['Market','Date','Price','Day %'],prettyRows(x)))
  fill('newStage','/desk?s=equity:'+prev,x=>{const before=radarMap(x.rows);return stocks(d.rows.filter(r=>r[13]==='Yes'&&before[r[0]]?.[13]==='No').sort((a,b)=>b[9]-a[9]))})
  fill('rdFlow','/flows',x=>{let day=Object.keys(x).sort((a,b)=>Date.parse(b)-Date.parse(a))[0];return '<p>'+safeText(day)+' · provisional ₹ crore</p>'+pulseCards(['FII/FPI','DII'].map(k=>[k,money(x[day][k][2])]))})
  fill('rdNews','/report?s=Announcements',x=>dataTable(['Date','Symbol','Subject'],x.rows.slice(0,10).map(r=>r.slice(0,3))))
  return
 }
 const a=await api('/annual').catch(()=>({rows:{},unavailable:true}))
 if(!box.isConnected)return
 const tests={
 'Breakout quality':r=>grade(r)!=null,'Volume spikes':()=>true,'Delivery %':r=>Number.isFinite(r[3]),'Above delivery average':r=>r[15]!=null&&r[3]>r[15],
 'Penny stocks':()=>true,
 'Breakdown':()=>true,
 'Relative strength':()=>true,
 'Stage 2 runs':r=>r[13]==='Yes',
 'Stage 2 history':()=>true,
 'Momentum':()=>true,
 'Momentum acceleration':r=>r[6]>0&&r[7]>0&&r[6]*4>r[7]&&r[5]>1&&r[1]>=.9*r[17]&&r[17]>0,
 'Trend template':r=>r[13]==='Yes'&&r[18]>0&&r[1]>=1.3*r[18]&&r[1]>=.75*r[17]&&r[9]>=70,
 'Darvas-style breakout':r=>r[11]==='Breakout'&&r[5]>=1.5&&r[13]==='Yes',
 'Growth + strength':(r,f)=>f[4]>=20&&f[5]>=25&&f[1]>=15&&r[9]>=80,
 'Liquid penny':(r,f)=>r[1]<50&&r[4]>=100000&&f[1]>0&&f[3]!=null&&f[3]<=1,
 'Stage + candle':r=>!!d.candleSetups?.[r[0]],
 'Chart patterns':()=>true,
 'RSI 14':r=>Number.isFinite(r[10]),
 '52-week range':r=>rangePosition(r)!=null,
 'All symbols':()=>true
 }
 box.innerHTML='<section><div class=row><select id=rdScan>'+Object.keys(tests).map(n=>'<option>'+n+'</option>').join('')+'</select><input id=rdQuery placeholder="Symbol">'+field('rdRS','Min RS')+field('rdROE','Min ROE %')+field('rdVol','Min volume ×')+field('rdSales','Min sales growth %')+'</div><p>Orbit quality score for stocks at or above 97% of the prior 55-bar high. RS contributes 30 points, volume 25, trend 20, breakout 15 and close location 10. Presets are approximate. Reference high and low use the signal candle. Annual data is latest available.</p><div class=row><b id=rdCount></b><button id=rdPrev>Previous</button><button id=rdNext>Next</button></div><div id=rdRows></div></section>'
 if(a.unavailable||!a.rows){a.rows={};head.append(' · Annual data unavailable. Fundamental filters may return no results.')}
 else if(a.missing)head.append(' · Annual records missing for '+a.missing+' symbols')
 $('rdCount').parentElement.insertAdjacentHTML('beforebegin','<div id=qualityDesk><div class=row id=qualityTotals></div><div class=row><select id=qGrade aria-label="Quality grade"><option>All grades</option><option>A</option><option>B</option><option>C</option></select><select id=qStatus aria-label="Pivot status"><option>All setups</option><option>Confirmed</option><option>Near pivot</option></select><select id=qOrder aria-label="Sort breakouts"><option>Highest score</option><option>Closest to pivot</option><option>Highest volume ratio</option><option>Strongest RS</option></select><button id=qCsv>Export filtered CSV</button></div><p>A ≥ 75 · B 55–74 · C below 55. Confirmed means a close above the reference high. Select a symbol for its score breakdown.</p><div id=qDetail></div></div>')
 const volume=document.createElement('div')
 $('qualityDesk').before(volume)
 volume.innerHTML='<div class=row><select aria-label="Volume average" id=vPeriod><option value="21">Prior 21 sessions</option><option value="50">Prior 50 sessions</option></select><select id=vMove aria-label="Price direction"><option>All moves</option><option>Up</option><option>Down</option><option>Flat</option></select><button id=vExport>Export spikes</button></div><div class=row id=vBands></div><p>Daily NSE volume vs previous sessions. Direction uses the price change. Select a symbol for the latest completed 15-minute bar.</p><div id=vDetails role=status></div>'
 const batch=volumeBatch(volume)
 const historyDesk=document.createElement('section')
 volume.before(historyDesk)
 const candles=document.createElement('div')
 volume.before(candles)
 candles.innerHTML='<div class=row><select id=csType aria-label="Candle pattern"><option>All patterns</option><option>Breakout</option><option>Hammer</option><option>Bullish engulfing</option></select><label>Max risk % <input id=csRisk type=number min=0 max=100 step=0.1 placeholder="Any" style="width:6em"></label><button id=csExport>Export CSV</button></div><div class=row id=csStats></div><p>Daily candle high = trigger · Low = stop · 2R = trigger plus twice the range. Risk is measured from the trigger, before costs or slippage. Patterns can overlap.</p>'
 const days=d.entryDates||[]
 const options=days.map(day=>'<option>'+day+'</option>').join('')
 historyDesk.innerHTML='<div class=row><label>Entry from <select id=hFrom>'+options+'</select></label><label>Through <select id=hTo>'+options+'</select></label><select id=hResult aria-label="21-session outcome"><option>All outcomes</option><option>21D gain</option><option>21D loss</option><option>21D unavailable</option></select><button id=hCSV>Export CSV</button></div><div class=row id=hStats></div><p>Includes exits and repeat entries. '+days.length+' possible entry days after 222 warm-up sessions. Returns use unadjusted closes through each stock’s last observation. T+21 requires a close on the 21st subsequent cached session. Snapshot filters are off.</p>'
 $('hTo').selectedIndex=days.length-1
 const stages=document.createElement('div')
 volume.before(stages)
 stages.innerHTML='<div class=row id=stageStats></div><div class=row><select id=runAge aria-label="Stage duration"><option>All runs</option><option>Entered latest session</option><option>Last 5 sessions</option><option>Last 20 sessions</option><option>Entry unknown</option></select><select id=runSort aria-label="Stage order"><option>Newest first</option><option>Highest return</option><option>Strongest RS</option></select><label><input type=checkbox id=runBreak> Breakouts only</label><button id=runExport>Export runs</button></div><p>Close above 50, 150 and 200-session averages in descending order, with a rising 200-session average. Uses up to 260 unadjusted NSE closes. A + marks a minimum duration. Returns use the first observed close of the run, including when entry predates available history.</p>'
 const penny=document.createElement('div')
 volume.before(penny)
 penny.innerHTML='<div class=row><label>Price below ₹ <input id=pnPrice type=number min=0 step=0.01 value=20></label><label>Min 21-session avg shares <input id=pnShares type=number min=0 value=100000></label><label><input type=checkbox id=pnGood> Fundamentals only</label><button id=pnExport>Export matches</button></div><p id=pnStatus role=status></p><p>Fundamentals filter requires positive P/E up to 60, ROE ≥ 8%, debt/equity below 1 and positive annual sales and profit growth. Missing inputs are excluded. Low-priced shares may be illiquid.</p>'
 let peData,pePending=false
 let reference
 penny.insertAdjacentHTML('beforeend','<select id=pnReview aria-label="Financial review"><option>All outcomes</option><option>Incomplete ratios</option><option>Returned to profit</option><option>Loss narrowed</option><option>Loss widened</option><option>Needs more data</option></select><p id=pnReviewNote></p>')
 penny.insertAdjacentHTML('beforeend','<label><input id=pnRef type=checkbox checked> Include TradingView, Screener.in and company filings</label><p id=pnSource></p>')
 $('pnReview').add(new Option('P/E reported N/A'))
 const falls=document.createElement('div')
 volume.before(falls)
 falls.innerHTML='<div class=row id=fallBands></div><div class=row><label><input type=checkbox id=fallBand> Also include lower-band closes</label><label><input type=checkbox id=fallPrice> Exclude below ₹20</label><label>Min shares <input type=number min=0 step=1 id=fallShares value=0 style="width:110px"></label><button id=fallSave>Save filters</button><button id=fallCsv>Export declines</button><small id=fallStatus role=status></small></div><p>Daily NSE closes · Volume multiple vs 50 previous sessions. Band labels require a broker lower limit from the same date. A close at the limit does not establish a locked order book. Counts include the price and volume filters but exclude extra band matches.</p>'
 let threshold=5
 try{
  const saved=JSON.parse(localStorage.getItem('orbitDeclines'))
  if(saved&&[5,10,15,20].includes(saved.threshold)){
   threshold=saved.threshold
   $('fallPrice').checked=!!saved.price;$('fallBand').checked=!!saved.band
   $('fallShares').value=saved.shares
  }
 }catch{}
 $('fallSave').onclick=()=>{
  if(!$('fallShares').reportValidity())return
  try{
   localStorage.setItem('orbitDeclines',JSON.stringify({threshold,price:$('fallPrice').checked,band:$('fallBand').checked,shares:val('fallShares')}))
   $('fallStatus').textContent='Saved on this device'
  }catch{$('fallStatus').textContent='Storage unavailable'}
 }
 $('fallBands').onclick=e=>{
  const button=e.target.closest('button')
  if(button){threshold=Number(button.value);offset=0;draw()}
 }
 const rsi=document.createElement('div')
 volume.before(rsi)
 rsi.innerHTML='<div class=row><select id=rsMode aria-label="RSI condition"><option>Below</option><option>Breaking below</option><option>Crossing up</option><option>Above</option></select><label>RSI level <input id=rsLevel type=number min=1 max=99 value=30 style="width:75px"></label><button id=rsExport>Export RSI</button></div><div class=row id=rsBands></div><p id=rsInfo role=status></p>'
 let priorRS=null,loadingRS=false
 let historyPromise
 const patternDesk=document.createElement('div')
 volume.before(patternDesk)
 patternDesk.innerHTML='<div class=row><select id=ptName aria-label="Pattern"><option>All patterns</option><option>Double bottom</option><option>Double top</option><option>Ascending triangle</option><option>Descending triangle</option><option>Symmetrical triangle</option></select><select id=ptState aria-label="Status"><option>All states</option><option>Forming</option><option>Break up</option><option>Break down</option></select><button id=ptCsv>Export CSV</button></div><div class=row id=ptStats></div><details><summary>How Orbit finds patterns</summary>Each bar uses the last available close for its session or week. Double turns require two local extremes 8–42 bars apart, within 2%, and a 5% reversal. Triangles use three 10-session ranges with narrowing boundaries. Breaks compare the latest close with the prior pattern boundary. These are approximate matches.</details>'
 for(const name of ['Bull flag','Bear flag','Rising wedge','Falling wedge','Rising channel','Falling channel','Rectangle','Triple bottom','Triple top','Head and shoulders','Inverse head and shoulders','Broadening formation','Bull pennant','Bear pennant']){
  $('ptName').add(new Option(name,name))
 }
 patternDesk.querySelector('details').append(' Channels and wedges use fitted highs and lows across four five-bar blocks. Flags require an 8% move over ten bars followed by a ten-bar pullback of at most half the move. Dashed line = tested boundary. Select a chart to enlarge it.')
 $('ptName').insertAdjacentHTML('beforebegin','<select id=ptFrame aria-label="Chart timeframe"><option value="daily">Daily · 64 sessions</option><option value="weekly">Weekly · 52 weeks</option></select>')
 const periodNote=document.createElement('p')
 $('ptFrame').insertAdjacentHTML('afterend','<select id=ptGroup aria-label="Stock group"><option value="all">All NSE</option><option value="fo">F&amp;O</option><option value="cash">Non-F&amp;O</option><option value="50">Nifty 50</option><option value="500">Nifty 500</option><option value="bank">Bank Nifty</option></select>')
 const compare=document.createElement('section')
 compare.innerHTML='<div class=row><strong>Compare timeframes</strong><input aria-label="Compare symbol" placeholder="NSE symbol" maxlength="25" style="width:140px"><button>Compare</button></div><small>One stock · Angel One intraday bars in IST · Monthly from daily history. Minimum 31 bars. Daily scan filters do not apply.</small><div role=status style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:10px;margin-top:10px"></div>'
 patternDesk.prepend(compare)
 const ticker=compare.querySelector('input'),grid=compare.querySelector('[role=status]')
 let revision=0
 ticker.oninput=e=>{e.stopPropagation();revision++;grid.replaceChildren()}
 ticker.onkeydown=e=>{if(e.key==='Enter')compare.querySelector('button').click()}
 compare.querySelector('button').onclick=()=>{
  const s=ticker.value.trim().toUpperCase(),run=++revision
  if(!Object.hasOwn(daily,s)){grid.textContent='Enter a symbol from the NSE snapshot.';return}
  grid.replaceChildren()
  const fetchBars=frame=>api('/studio?frame='+frame+'&s='+encodeURIComponent(s)).then(x=>x.rows)
  const intraday=fetchBars(5)
  for(const frame of [5,15,30,60,0]){
   const card=document.createElement('div'),heading=document.createElement('strong'),info=document.createElement('div')
   card.style.cssText='padding:12px;border:1px solid #8295ac55;border-radius:12px;background:#8295ac0a'
   heading.textContent=s+' · '+(frame?frame+' min':'Monthly')
   info.textContent='Loading…'
   card.append(heading,info);grid.append(card)
   ;(frame?intraday:fetchBars(0)).then(rows=>{
    if(run!==revision)return
    const bars=patternBars(rows,frame)
    if(bars.length<31){info.textContent=bars.length+' bars · need 31';return}
    const prices=bars.map(r=>r[1]),matches=orbitPatterns(prices)
    info.textContent=bars.at(-1)[0]+' · ₹'+prices.at(-1).toFixed(2)+' · '+bars.length+' bars'
    card.insertAdjacentHTML('beforeend',matches.length?patternPlot(prices,matches[0][2],true):trendLine(prices))
    if(!matches.length)card.append('No match')
    for(const [name,state,level] of matches){
     const line=document.createElement('div')
     line.textContent=name+' · '+state+' · ₹'+level.toFixed(2)
     if(state!=='Forming')line.className=state==='Break up'?'up':'down'
     card.append(line)
    }
   }).catch(()=>{if(run===revision)info.textContent='History unavailable'})
  }
 }
 patternDesk.querySelector('details').before(periodNote)
 const preview=document.createElement('div')
 patternDesk.querySelector('details').append(' Triple turns use three pivots within 2%. Head and shoulders requires a central extreme at least 3% beyond both shoulders. Pennants narrow after an 8% move. Broadening formations expand across four five-bar blocks.')
 const chips=document.createElement('div')
 chips.style.cssText='display:flex;overflow:auto;gap:6px;padding:8px 0'
 chips.setAttribute('aria-label','Pattern counts before status filter')
 patternDesk.append(chips)
 patternDesk.append(preview)
 const stopPatterns=patternBatch(compare,daily,d,loadCloses)
 function loadCloses(){
  const dates=d.dates.filter(x=>x<=d.date).sort()
  return historyPromise??=Promise.all([0,15,30,45,60].map(async back=>{
   const end=dates.at(-1-back)
   if(!end)return null
   const part=await api('/day-baseline?date='+end)
   return part.date===dates.at(-2-back)?part.rows:null
  })).catch(()=>null)
 }
 const momentum=document.createElement('div')
 volume.before(momentum)
 momentum.innerHTML='<div class=row><select id=moPreset aria-label="Momentum preset"><option>All stocks</option><option>Within 5% of high</option><option>Volume ≥ 2×</option><option>RSI 60–80</option><option>Positive 1M and 3M</option><option>Accelerating</option></select><select id=moSort aria-label="Momentum sort"><option>Orbit score</option><option>1M return</option><option>3M return</option><option>6M return</option></select><button id=moCsv>Export momentum</button></div><p>Orbit score · NSE percentile ranks weighted 30% each for 1M and 3M returns, 20% for 6M, 10% for volume vs 50 sessions and 10% for acceleration (3 × 1M minus 3M). Missing inputs leave the score blank. Returns use 21, 63 and 126 sessions.</p>'
 let ranked
 const strength=document.createElement('div')
 volume.before(strength)
 const industries=[...new Set(Object.values(dir.members).map(v=>v[0]).filter(Boolean))].sort()
 strength.innerHTML='<div class=row><select id=strIndustry aria-label="Industry"><option value="">All industries</option></select><label><input type=checkbox id=strStage> Stage 2 only</label><label>Min market cap ₹ cr <input id=strCap type=number min=0 value=0 style="width:105px"></label><button id=strExport>Export ratings</button></div><p>Orbit RS · 1–99 percentile of weighted price returns over 3M (50%), 6M (30%) and 12M (20%). Requires all three periods. Industry leaders use mean rating with at least three mapped stocks.</p><div class=row id=strLeaders></div><small id=strNote></small>'
 for(const name of industries)$('strIndustry').add(new Option(name,name))
 let ratings,capInfo
 const mansfield=document.createElement('section')
 strength.append(mansfield)
 let selection=0
 async function inspectStrength(symbol){
  const id=++selection
  mansfield.textContent='Comparing '+symbol+' with Nifty 50…'
  try{
   const [stock,index]=await Promise.all([symbol,'NIFTY50'].map(s=>api('/studio?s='+encodeURIComponent(s))))
   if(id!==selection||!mansfield.isConnected)return
   const series=mansfieldSeries(stock.rows,index.rows,d.date)
   if(!series.length)throw Error()
   const last=series.at(-1),points=series.slice(-52)
   const scale=Math.max(1,...points.map(r=>Math.abs(r[3])))
   const width=640/points.length
   mansfield.innerHTML='<h3>'+safeText(symbol)+' vs Nifty 50 · Mansfield RS</h3>'+
    pulseCards([['Latest common close',last[0]],['RS vs 52W mean',last[3].toFixed(2)+'%'],['Positive weeks',points.filter(r=>r[3]>0).length+' / '+points.length]])+
    '<svg viewBox="0 0 640 140" style="width:100%;max-height:180px" role="img" aria-label="Weekly relative strength around zero"><path d="M0 70H640" stroke="#8298ac"/>'+points.map((r,i)=>{
     const h=Math.abs(r[3])*64/scale
     return '<rect x="'+(i*width)+'" y="'+(r[3]>0?70-h:70)+'" width="'+width*.85+'" height="'+h+'" fill="'+(r[3]>=0?'#13b394':'#db5475')+'"><title>'+safeText(r[0])+' · '+r[3].toFixed(2)+'%</title></rect>'
    }).join('')+'</svg><p>Weekly stock / index close divided by its 52-week mean, minus one, as a percentage. Yahoo Finance daily closes. Latest week may be partial. Missing weeks restart the window.</p><button>Export weekly values</button>'
   mansfield.querySelector('button').onclick=()=>wideCSV('orbit-mansfield-'+symbol,['Date','Ratio','52W mean','Mansfield %'],series)
  }catch{if(id===selection)mansfield.textContent=symbol+' · Need 52 consecutive weeks of shared prices.'}
 }
 $('strLeaders').onclick=e=>{
  const b=e.target.closest('button')
  if(b){$('strIndustry').value=b.value;offset=0;draw()}
 }
 const previousDate=d.dates?.filter(x=>x<d.date).sort().at(-1)
 $('rsBands').onclick=e=>{
  const b=e.target.closest('button')
  if(b){$('rsLevel').value=b.value;offset=0;draw()}
 }
 const range=document.createElement('div')
 volume.before(range)
 range.innerHTML='<div class=row><select id=rangeEnd aria-label="Range endpoint"><option>Near high</option><option>Near low</option></select><select id=rangeLimit aria-label="Distance from endpoint"><option value="0">At extreme</option><option value="2">Within 2%</option><option value="5" selected>Within 5%</option><option value="10">Within 10%</option><option value="1000000">All distances</option></select><button id=rangeCsv>Export range</button></div><p>Last 252 available NSE sessions including the selected close. Position runs from 0% at the low to 100% at the high. Prices are unadjusted.</p>'
 const delivery=document.createElement('div')
 volume.before(delivery)
 const fo=new Set(dir.fo),nifty=new Set(Object.keys(dir.members).filter(s=>dir.members[s].slice(1).includes('50')))
 const universe=[null,fo,nifty]
 const summary=universe.map((set,i)=>{
  const values=d.rows.filter(r=>(!set||set.has(r[0]))&&Number.isFinite(r[3])).map(r=>r[3])
  return [['NSE','F&O','Nifty 50'][i]+' · '+values.length+' stocks',values.length?(values.reduce((a,b)=>a+b,0)/values.length).toFixed(2)+'%':'—']
 })
 delivery.innerHTML='<h3>Average delivery · '+safeText(d.date)+'</h3>'+pulseCards(summary)+'<p>Equal-weight averages before filters. Compare each stock with its previous 20 sessions. Price direction alone does not identify buyers or sellers.</p><div class=row><select id=dlSet aria-label="Delivery universe"><option>All NSE</option><option>F&O</option><option>Nifty 50</option></select><select id=dlMove aria-label="Delivery signal"><option>All moves</option><option>Above average · price up</option><option>Above average · price down</option><option>At least 1.5× average</option><option>At least 2× average</option></select><select id=dlOrder aria-label="Delivery sort"><option>Highest delivery %</option><option>Largest jump (pp)</option><option>Highest multiple</option></select><button id=dlCsv>Export delivery</button></div>'
 const legacy=!d.rows.some(r=>r.length>=25)
 if(legacy){$('vPeriod').options[0].disabled=true;$('vPeriod').value='50'}
 let offset=0,minimum=2,request=0
 $('vBands').onclick=e=>{
  const button=e.target.closest('button')
  if(button){minimum=Number(button.value);offset=0;draw()}
 }
 function draw(){
  const spikes=$('rdScan').value==='Volume spikes',period=Number($('vPeriod').value)
  volume.hidden=!spikes
  batch.reset([])
  $('qualityDesk').hidden=$('rdScan').value!=='Breakout quality'
  const isDelivery=$('rdScan').value==='Delivery %'
  delivery.hidden=!isDelivery
  const isRange=$('rdScan').value==='52-week range'
  range.hidden=!isRange
  const isRS=$('rdScan').value==='RSI 14'
  rsi.hidden=!isRS
  const isMomentum=$('rdScan').value==='Momentum'
  momentum.hidden=!isMomentum
  const isFall=$('rdScan').value==='Breakdown'
  falls.hidden=!isFall
  const isPenny=$('rdScan').value==='Penny stocks'
  penny.hidden=!isPenny
  const isStrength=$('rdScan').value==='Relative strength'
  strength.hidden=!isStrength
  const isStage=$('rdScan').value==='Stage 2 runs'
  const isHistory=$('rdScan').value==='Stage 2 history'
  const isCandle=$('rdScan').value==='Stage + candle'
  const patterns=$('rdScan').value==='Chart patterns'
  if(!patterns)stopPatterns()
  patternDesk.hidden=!patterns
  candles.hidden=!isCandle
  historyDesk.hidden=!isHistory
  for(const id of ['rdRS','rdROE','rdSales','rdVol'])$(id).disabled=isHistory
  stages.hidden=!isStage
  $('rdScan').parentElement.nextElementSibling.hidden=spikes||isDelivery||isRange||isRS||isMomentum||isFall||isPenny||isStrength||isStage||isHistory||isCandle||patterns
  if(isStrength)ratings??=strengthRanks(d.rows)
  request++
  const rows=[]
  for(const r of d.rows){
   let f=a.rows[r[0]]||[]
   if(isPenny&&$('pnRef').checked)f=fillFinancials(f,null,reference?.rows?.[r[0]]).f
   if(!r[0].includes($('rdQuery').value.toUpperCase())||!tests[$('rdScan').value](r,f))continue
   const baseline=r[period===21?23:24]
   const ratio=spikes&&!legacy?(baseline>0?r[4]/baseline:null):r[5]
   if([['rdRS',isStrength?ratings.get(r[0]):r[9]],['rdROE',f[1]],['rdVol',ratio],['rdSales',f[4]]].some(([id,v])=>$(id).value!==''&&(v==null||v<val(id))))continue
   if(spikes){
    const move=r[2]==null?'—':r[2]>0?'Up':r[2]<0?'Down':'Flat'
    if(ratio>=1&&(!$('vMove').selectedIndex||$('vMove').value===move))rows.push([r[0],ratio,move,r[2],r[1],r[4],baseline??null,r[9],r[11],r[3]])
    continue
   }
   rows.push([r[0],grade(r),r[1],r[2],r[9],r[5],r[3],r[15],r[13],r[12],r[19],r[20],f[1],f[4],f[5]])
  }
  if(patterns){
   const ticket=request
   preview.replaceChildren()
   chips.replaceChildren()
   $('ptCsv').disabled=$('rdPrev').disabled=$('rdNext').disabled=true
   const frame=$('ptFrame').value,weekly=frame==='weekly'
   periodNote.textContent=weekly?'Weekly closes through '+d.date+' · Latest week may be incomplete. RS and stock filters use the daily snapshot.':'Daily closes through '+d.date
   $('rdCount').textContent='Checking '+frame+' closes…'
   $('ptStats').replaceChildren()
   $('rdRows').replaceChildren()
   const source=weekly?Promise.resolve(d.weekEnds?.length===52&&d.weekly?[]:null):loadCloses()
   source.then(parts=>{
    if(ticket!==request||!box.isConnected)return
    if(!parts||parts.includes(null)){
     historyPromise=null
     $('rdCount').textContent=weekly?'52 consecutive weeks unavailable. Select Daily.':'History unavailable. Change a filter to retry.'
     return
    }
    const all=[],series=new Map(),counts=new Map()
    const group=$('ptGroup').value
    const selected=rows.filter(([s])=>group==='all'||(group==='fo'||group==='cash'?fo.size>0&&fo.has(s)===(group==='fo'):dir.members[s]?.slice(1).includes(group)))
    if(group!=='all'&&!selected.length)periodNote.textContent+=' · No matching symbols. Check filters and membership data.'
    for(const [s,,close] of selected){
     const prices=weekly?d.weekly[s]:recentCloses(parts,s,close)
     if(!prices)continue
     series.set(s,prices)
     for(const [name,state,level] of orbitPatterns(prices)){
      counts.set(name,(counts.get(name)||0)+1)
      if($('ptName').selectedIndex&&$('ptName').value!==name)continue
      all.push([s,name,state,close,level,+((close/level-1)*100).toFixed(2),daily[s][9]])
     }
    }
    $('ptStats').innerHTML=pulseCards([['Scanned',series.size],['Skipped',selected.length-series.size],['Break up',all.filter(r=>r[2]==='Break up').length],['Break down',all.filter(r=>r[2]==='Break down').length]])
    for(const [name,count] of [['All patterns',[...counts.values()].reduce((a,b)=>a+b,0)],...[...counts].sort((a,b)=>b[1]-a[1])]){
     const chip=document.createElement('button'),active=$('ptName').value===name
     chip.textContent=name+' · '+count
     chip.style.cssText='white-space:nowrap;flex:none;border-radius:18px;'+(active?'background:#10675e;color:white':'')
     chip.setAttribute('aria-pressed',String(active))
     chip.onclick=()=>{$('ptName').value=name;$('ptName').dispatchEvent(new Event('input',{bubbles:true}))}
     chips.append(chip)
    }
    const list=all.filter(r=>!$('ptState').selectedIndex||$('ptState').value===r[2]).sort((a,b)=>Math.abs(a[5])-Math.abs(b[5]))
    const labels=['Symbol','Pattern','Status','Close','Boundary','Distance %','RS']
    $('ptCsv').disabled=!list.length
    $('ptCsv').onclick=()=>wideCSV('orbit-patterns-'+group+'-'+frame+'-'+d.date,labels,list)
    const page=list.slice(offset,offset+100)
    $('rdRows').innerHTML=dataTable([...labels,weekly?'52 weeks':'64 sessions'],prettyRows(page.map(r=>[...r,''])))
    $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
     if(!page[i])return
     const [symbol,name,state,close,level]=page[i]
     const prices=series.get(symbol)
     const button=document.createElement('button')
     button.setAttribute('aria-label','Inspect '+symbol+' '+name)
     button.innerHTML=patternPlot(prices,level)
     button.onclick=()=>{
      const inspect=document.createElement('button')
      inspect.textContent='Compare timeframes'
      inspect.onclick=()=>{
       ticker.value=symbol
       compare.querySelector('button').click()
       compare.scrollIntoView({block:'start'})
      }
      const caption=document.createElement('strong'),hide=document.createElement('button')
      caption.textContent=symbol+' · '+name+' · '+state+' · Close ₹'+close+' · Boundary ₹'+level
      hide.textContent='Close chart'
      hide.onclick=()=>preview.replaceChildren()
      preview.replaceChildren(caption,hide,inspect)
      preview.insertAdjacentHTML('beforeend',patternPlot(prices,level,true))
      const timeline=document.createElement('div')
      timeline.style.cssText='display:flex;justify-content:space-between;max-width:680px;margin:auto;font-variant-numeric:tabular-nums'
      const axis=weekly?d.weekEnds:d.dates.filter(day=>day<=d.date).slice(-64)
      for(const idx of [0,Math.floor(prices.length/2),prices.length-1]){
       const tick=document.createElement('small')
       tick.textContent=axis[idx]
       timeline.append(tick)
      }
      preview.append(timeline)
      preview.scrollIntoView({block:'nearest'})
     }
     tr.cells[7].replaceChildren(button)
     if(page[i][2]!=='Forming')tr.cells[2].classList.add(page[i][2]==='Break up'?'up':'down')
    })
    $('rdCount').textContent=list.length+' patterns · page '+(offset/100+1)
    $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=list.length
   })
   return
  }
  if(isCandle){
   const cap=$('csRisk').value
   const setups=rows.map(([s])=>[s,...d.candleSetups[s]]).filter(r=>cap===''||r[5]<=Number(cap))
   const type=$('csType')
   $('csStats').innerHTML=d.candleSetups?pulseCards(Array.from(type.options,(o,i)=>[o.value,i?setups.filter(r=>r[1].includes(o.value)).length:setups.length])):'Candle data unavailable'
   const list=setups.filter(r=>!type.selectedIndex||r[1].includes(type.value)).sort((a,b)=>a[5]-b[5]).map(([s,t,...rest])=>[s,t.join(' + '),...rest,daily[s][1],daily[s][9],daily[s][5]])
   const labels=['Symbol','Pattern','Trigger','Stop','Risk ₹','Risk %','2R level','Close','RS','Vol ×']
   $('csExport').disabled=!list.length
   $('csExport').onclick=()=>wideCSV('orbit-candles-'+d.date,labels,list)
   const page=list.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(page))
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    if(!page[i])return
    tr.cells[2].classList.add('up')
    tr.cells[3].classList.add('down')
    tr.cells[5].style.background='linear-gradient(90deg,#edaa4655 '+Math.min(100,page[i][5]*10)+'%,transparent 0)'
   })
   $('rdCount').textContent=list.length+' setups · lowest risk first · page '+(1+offset/100)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=list.length
   return
  }
  if(isRS||isMomentum||isStrength){
   if(isRS){
   if(previousDate&&!priorRS&&!loadingRS){
    loadingRS=true
    api('/desk?s=equity:'+previousDate).then(prev=>{
     if(prev.date!==previousDate||!prev.rows?.length)throw Error()
     priorRS=radarMap(prev.rows)
    }).catch(()=>{priorRS={}}).finally(()=>{
     loadingRS=false
     if(box.isConnected&&$('rdScan').value==='RSI 14'){offset=0;draw()}
    })
   }
   }
   const mode=$('rsMode').selectedIndex,level=Number($('rsLevel').value)
   const all=rows.map(([s])=>{
    const r=daily[s],old=priorRS?.[s]?.[10]
    return [s,r[10],old??null,Number.isFinite(old)?+(r[10]-old).toFixed(1):null,r[1],r[2],r[5],r[9],r[13],r[8]]
   })
   const matches=n=>all.filter(r=>rsiMatch(r[1],r[2],n,mode))
   let list=matches(level).sort((a,b)=>mode<2?a[1]-b[1]:b[1]-a[1])
   $('rsBands').innerHTML=[20,30,40,50,60,70,80].map(n=>'<button style="flex:1;min-width:78px;background:'+(level===n?'#117660':'#20354c')+';color:white" aria-pressed="'+(level===n)+'" value="'+n+'">'+n+' · '+matches(n).length+'</button>').join('')
   const ready=priorRS&&Object.keys(priorRS).length>0
   $('rsInfo').textContent=(!Number.isInteger(level)||level<1||level>99?'Enter a whole level from 1 to 99. ':loadingRS?'Loading previous session… ':ready?'Previous close '+previousDate+' · ':'Prior session unavailable. Crossings disabled. ')+'RSI uses 14 simple daily changes. Volume multiples use 50 sessions.'
   let labels=['Symbol','RSI 14','Prior RSI','Change','Close','Day %','Volume ×','RS','Stage 2','63 bars %']
   if(isMomentum){
    ranked??=momentumRanks(d.rows)
    const preset=$('moPreset').selectedIndex,key=[1,2,3,5][$('moSort').selectedIndex]
    labels=['Symbol','Orbit / 100','1M %','3M %','Close','6M %','Below high %','RSI','Volume ×','Acceleration']
    list=rows.map(([s])=>{
     const r=daily[s]
     return [s,ranked.get(s)??null,r[7],r[8],r[1],r[22],rangePosition(r)?.[4]??null,r[10],r[5],Number.isFinite(r[7])&&Number.isFinite(r[8])?+(3*r[7]-r[8]).toFixed(2):null]
    }).filter(r=>[true,r[6]!=null&&r[6]<=5,r[8]>=2,r[7]>=60&&r[7]<=80,r[2]>0&&r[3]>0,r[9]>0&&r[2]>0][preset])
     .sort((a,b)=>(b[key]??-Infinity)-(a[key]??-Infinity)||a[0].localeCompare(b[0]))
    $('moCsv').disabled=!list.length
    $('moCsv').onclick=()=>wideCSV('orbit-momentum-'+d.date,labels,list)
   }
   if(isStrength){
    if(!mansfield.hasChildNodes())mansfield.textContent='Select a symbol below for its 52-week Mansfield RS chart.'
    if(!capInfo){
     capInfo={caps:{},note:'Loading market caps…'}
     api('/market-caps').catch(()=>({caps:{},note:'Market caps unavailable'})).then(data=>{
      capInfo=data
      if(box.isConnected&&$('rdScan').value==='Relative strength')draw()
     })
    }
    const groups=new Map()
    for(const [symbol,rating] of ratings){
     const industry=dir.members[symbol]?.[0]
     if(!industry)continue
     if(!groups.has(industry))groups.set(industry,[])
     groups.get(industry).push(rating)
    }
    const leaders=[...groups].filter(([,v])=>v.length>=3).map(([k,v])=>[k,avg(v),v.length]).sort((a,b)=>b[1]-a[1])
    $('strLeaders').replaceChildren()
    for(const [name,score,n] of leaders.slice(0,5)){
     const b=document.createElement('button')
     b.value=name;b.textContent=name+' · '+score.toFixed(1)+' ('+n+')'
     b.style.background='linear-gradient(90deg,#11806566 '+score+'%,transparent 0)'
     $('strLeaders').append(b)
    }
    $('strNote').textContent=ratings.size+' rated · '+(capInfo.note||'')
    labels=['Symbol','Orbit RS','Industry','Stage 2','Close','3M %','6M %','12M %','Cap ₹ cr']
    list=rows.map(([s])=>{
     const r=daily[s],cap=capInfo.caps?.[s]
     return [s,ratings.get(s),dir.members[s]?.[0],r[13],r[1],r[8],r[22],r[21],cap>0?cap/1e7:null]
    }).filter(r=>r[1]!=null&&(!$('strIndustry').value||r[2]===$('strIndustry').value)&&(!$('strStage').checked||r[3]==='Yes')&&(!(val('strCap')>0)||r[8]>=val('strCap'))).sort((a,b)=>b[1]-a[1]||b[5]-a[5])
    $('strExport').disabled=!list.length
    $('strExport').onclick=()=>wideCSV('orbit-strength-'+d.date,labels,list)
   }
   const dates=d.dates.filter(x=>x<=d.date).sort()
   loadCloses()
   $('rsExport').disabled=!list.length
   $('rsExport').onclick=()=>wideCSV('orbit-rsi-'+d.date,labels,list)
   const page=list.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(page))
   const table=$('rdRows').querySelector('table')
   const heading=document.createElement('th')
   heading.textContent='63-session trend'
   table.tHead.rows[0].insertBefore(heading,table.tHead.rows[0].cells[2])
   const cells=Array.from(table.querySelectorAll('tbody tr'),tr=>tr.insertCell(2))
   cells.forEach(cell=>cell.textContent='…')
   historyPromise.then(parts=>{
    if(!table.isConnected)return
    cells.forEach((cell,i)=>{
     const prices=recentCloses(parts,page[i][0],page[i][4])
     if(!prices){cell.textContent='—';cell.title='Incomplete NSE close history';return}
     cell.innerHTML=trendLine(prices)
     cell.title=dates.at(-64)+' to '+d.date+' · ₹'+prices[0]+' → ₹'+prices.at(-1)
    })
   })
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    const n=page[i][1]
    if(isStrength){
     const button=document.createElement('button')
     button.textContent=page[i][0]
     button.onclick=()=>{inspectStrength(page[i][0]);mansfield.scrollIntoView({block:'nearest'})}
     tr.cells[0].replaceChildren(button)
    }
    if(n!=null)tr.cells[1].style.background='linear-gradient(90deg,'+(n<30?'#e8963d66':n>70?'#15b29366':'#5881e366')+' '+n+'%,transparent 0)'
   })
   $('rdCount').textContent=list.length+' matches · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=list.length
   return
  }
  if(isHistory){
   const from=$('hFrom').value,to=$('hTo').value,q=$('rdQuery').value.trim().toUpperCase()
   const all=(d.stageEntries||[]).filter(r=>r[0].includes(q)&&r[1]>=from&&r[1]<=to)
   const resolved=all.filter(r=>r[7]!=null)
   const wins=resolved.filter(r=>r[7]>0).length
   $('hStats').innerHTML=!days.length?'Insufficient session history':from>to?'Choose an end date on or after the start date':pulseCards([['Entries',all.length],['Stocks',new Set(all.map(r=>r[0])).size],['T+21 observed',resolved.length],['Positive at T+21',resolved.length?(100*wins/resolved.length).toFixed(1)+'%':'—']])
   const list=all.filter(r=>[true,r[7]>0,r[7]<0,r[7]==null][$('hResult').selectedIndex]).sort((a,b)=>b[1].localeCompare(a[1])||a[0].localeCompare(b[0]))
   const labels=['Symbol','Entry','Entry close','Last seen','Move %','Best %','Worst %','T+21 %']
   $('hCSV').disabled=!list.length
   $('hCSV').onclick=()=>wideCSV('orbit-entries-'+from+'-'+to,labels,list)
   const page=list.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(page))
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    for(const j of [4,5,6,7])if(page[i]?.[j])tr.cells[j].classList.add(page[i][j]>0?'up':'down')
   })
   $('rdCount').textContent=list.length+' entries · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=list.length
   return
  }
  if(isStage){
   const all=rows.filter(r=>d.stageRuns?.[r[0]]).map(([s])=>{
    const [day,n,known,base,ret,best,worst]=d.stageRuns[s],r=daily[s]
    return [s,known?day:'Unknown',n,day,base,ret,best,worst,r[2],r[9],r[11],r[1]]
   })
   const recent=(r,n)=>r[1]!=='Unknown'&&r[2]<=n
   $('stageStats').innerHTML=d.stageRuns?pulseCards([['Stage 2',all.length],['Entered latest session',all.filter(r=>recent(r,1)).length],['New in 5 sessions',all.filter(r=>recent(r,5)).length],['Breakouts',all.filter(r=>r[10]==='Breakout').length]]):'Stage history unavailable'
   const sort=$('runSort').selectedIndex
   const list=all.filter(r=>[true,recent(r,1),recent(r,5),recent(r,20),r[1]==='Unknown'][$('runAge').selectedIndex]&&(!$('runBreak').checked||r[10]==='Breakout'))
    .sort((a,b)=>sort?b[sort===1?5:9]-a[sort===1?5:9]:(a[1]==='Unknown')-(b[1]==='Unknown')||b[3].localeCompare(a[3]))
   const labels=['Symbol','Entry','Sessions','First seen','Base close','Move %','Best %','Worst %','Day %','RS','Signal','Close']
   $('runExport').disabled=!list.length
   $('runExport').onclick=()=>wideCSV('orbit-stage-'+d.date,labels,list)
   const page=list.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(page))
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    if(page[i][1]==='Unknown')tr.cells[2].append('+')
    for(const k of [5,6,7,8])if(page[i][k]!=null)tr.cells[k].className=page[i][k]>=0?'up':'down'
   })
   $('rdCount').textContent=list.length+' matches · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=list.length
   return
  }
  if(isPenny){
   if(!peData&&!pePending){
    pePending=true
    Promise.all([api('/research?s=PE').catch(()=>null),api('/financial-reference').catch(()=>null)]).then(([p,ref])=>{
     reference=ref
     peData={date:p?.data?.date||'unavailable',map:radarMap(p?.data?.rows||[])}
    })
     .catch(()=>{peData={date:'unavailable',map:{}}}).finally(()=>{
      pePending=false
      if(box.isConnected&&$('rdScan').value==='Penny stocks'){offset=0;draw()}
     })
   }
   const limit=val('pnPrice'),min=val('pnShares'),strict=$('pnGood').checked
   const eligible=rows.map(([s])=>daily[s]).filter(r=>r[1]>0&&r[1]<limit&&Number.isFinite(r[23])&&r[23]>=Math.max(0,min))
   const stocks=eligible.filter(r=>reference?.rows?.[r[0]]?.[0]!=='fund')
   const list=stocks.map(r=>{
    const s=r[0],ref=reference?.rows?.[s]
    const original=a.rows[s]||[],base=peData?.map[s]?.[1],on=$('pnRef').checked
    const extra=on?reference?.earningsReview?.[s]:null
    const basis=on?reference?.basis?.[s]:null
    const merged=fillFinancials(original,base,on?ref:null)
    const {f,pe,used,missing,context,source}=applyEarnings(s,r[1],d.date,merged,basis,extra)
    return [s,r[1],r[2],r[23],pe,f[1],f[3],f[4],f[5],r[13],r[9],f[0],pennyQuality(pe,f),used.join(' '),missing.join(' '),...financialReview(missing,context),...fyContext(r[1],context),extra?.eps,extra?.period,extra?.quarter,source,extra?.checked]
   }).sort((a,b)=>b[3]-a[3])
   for(const row of list){
    const check=$('pnRef').checked?reference?.earningsReview?.[row[0]]?.check:null
    row.push(...(check||[null,null,null,null,null]))
   }
   const good=list.filter(r=>r[12]==='Pass'),review=$('pnReview')
   const selected=(strict?good:list).filter(r=>!review.selectedIndex||(review.selectedIndex===1?r[12]==='Incomplete':review.selectedIndex===5?!!r[18]:review.selectedIndex===6?r[30]==='N/A'&&r[4]==null:r[15]===review.value))
   $('pnReviewNote').textContent=list.filter(r=>r[15]==='Returned to profit').length+' returned to profit · '+list.filter(r=>r[18]).length+' need more data. Profit changes use annual net income in ₹ crore. EPS uses TradingView. Equity uses annual statements first, then TradingView. Clear Fundamentals only to inspect incomplete records.'
   $('pnStatus').textContent='NSE P/E · '+(pePending?'loading…':peData?.date||'unavailable')+' · '+eligible.length+' price and volume matches · '+good.length+' pass · '+list.filter(r=>r[12]==='Incomplete').length+' incomplete'
   $('pnSource').textContent=(eligible.length-stocks.length)+' funds excluded · '+list.filter(r=>r[13]||r[28]).length+' supplemented · TradingView '+(reference?.stale?'stale ':'')+(reference?.retrieved||'unavailable')+'. TTM P/E and latest FY ratios may differ in period or definition from primary data.'
   const labels=['Stock','Close','Day %','Avg shares','P/E','ROE %','Debt/equity','Sales %','Profit %','Stage 2','RS','Primary FY','Fundamentals','TradingView fields','Missing']
   labels.push('Annual outcome','Profit change ₹ cr','Ratio limits','Unresolved','Basis FY')
   labels.push('FY income ₹ cr','FY income source','FY sales ₹ cr','TV FY EPS','Close / FY EPS')
   labels.push('Screener.in EPS','EPS basis','Last reported quarter','Additional source fields','Source checked')
   labels.push('Stock Analysis PE','Listing','Reported net income','PE checked','PE source')
   if(review.selectedIndex===6)$('pnReviewNote').textContent='Stock Analysis reported no P/E and negative net income on the check date. Select a badge to inspect the source. Enable supplements and clear Fundamentals only to see all reviewed stocks.'
   if(review.selectedIndex===5){
    $('pnReviewNote').textContent='Annual context only. TradingView FY EPS can cover a different period from the primary filing. Annual ratios do not replace trailing P/E.'
   }
   $('pnExport').disabled=!selected.length||pePending
   $('pnExport').onclick=()=>wideCSV('orbit-penny-'+d.date,labels,selected)
   const page=selected.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(page))
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    tr.cells[12].style.cssText='color:white;background:'+({Pass:'#087564',Incomplete:'#815320',Fail:'#744058'})[page[i][12]]
    if(page[i][15])tr.cells[0].append(document.createElement('br'),document.createTextNode(page[i][15]))
    if(page[i][30]==='N/A'&&page[i][4]==null){
     const badge=document.createElement('a')
     badge.href='https://stockanalysis.com/quote/'+(page[i][31]==='BSE 500179'?'bom/500179':'nse/'+encodeURIComponent(page[i][0]))+'/statistics/'
     badge.target='_blank';badge.rel='noopener noreferrer'
     badge.textContent='N/A · '+page[i][31]
     badge.title='Stock Analysis · '+page[i][33]+' · Net income '+page[i][32]
     badge.style.cssText='display:inline-block;background:#64354a;color:#fff;padding:5px 8px;border-radius:6px;white-space:nowrap'
     tr.cells[4].replaceChildren(badge)
    }
    if(Number.isFinite(page[i][25])){
     const link=document.createElement('a')
     link.href='https://www.screener.in/company/'+encodeURIComponent(page[i][0])+'/'
     link.target='_blank';link.rel='noopener noreferrer'
     link.textContent=page[i][26]+' EPS ₹'+page[i][25]
     link.style.cssText='display:block;color:inherit;text-decoration:underline'
     tr.cells[0].append(link)
    }
    if(review.selectedIndex===5&&Number.isFinite(page[i][20])){
     const badge=document.createElement('div')
     badge.style.color=page[i][20]<0?'#ee7184':'#12b492'
     badge.textContent='FY '+money(page[i][20])+' cr'
     tr.cells[0].append(badge)
    }
   })
   $('rdCount').textContent=selected.length+' matches · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=selected.length
   return
  }
  if(isFall){
   $('fallStatus').textContent=''
   const base=rows.map(([s])=>daily[s]).filter(r=>r[4]>=val('fallShares')&&(!$('fallPrice').checked||r[1]>=20))
   $('fallBands').innerHTML=[5,10,15,20].map(n=>'<button style="flex:1;min-width:76px;padding:12px;color:white;background:'+(threshold===n?'#a33352':'#25354e')+'" aria-pressed="'+(threshold===n)+'" value="'+n+'">−'+n+'% · '+base.filter(r=>r[2]<=-n).length+'</button>').join('')
   const list=base.map(r=>[r[0],r[2],r[1],lowerClose(r,live[r[0]],d.date),r[4],r[5],rangePosition(r)?.[4]??null,r[13],dir.members[r[0]]?.[0],r[11]])
    .filter(r=>r[1]<=-threshold||($('fallBand').checked&&r[3]==='At limit')).sort((a,b)=>a[1]-b[1]||b[4]-a[4])
   const labels=['Symbol','Day %','Close','Lower band','Shares','Volume ×','Below high %','Stage 2','Industry','55-bar signal']
   $('fallCsv').disabled=!list.length
   $('fallCsv').onclick=()=>wideCSV('orbit-declines-'+d.date,labels,list)
   const page=list.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(page))
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    tr.cells[1].style.background='linear-gradient(90deg,#d8496955 '+Math.min(100,Math.abs(page[i][1])*5)+'%,transparent 0)'
    if(page[i][3]==='At limit')tr.cells[3].style.cssText='background:#923452;color:white'
   })
   $('rdCount').textContent=list.length+' matches · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=list.length
   return
  }
  if(isRange){
   const key=$('rangeEnd').selectedIndex?5:4
   const list=rows.map(r=>rangePosition(daily[r[0]])).filter(r=>r[key]<=Number($('rangeLimit').value)+1e-9).sort((a,b)=>a[key]-b[key]||b[7]-a[7])
   const labels=['Symbol','Close','High','Low','Below high %','Above low %','Position %','RS','Day %','Volume ×']
   $('rangeCsv').disabled=!list.length
   $('rangeCsv').onclick=()=>wideCSV('orbit-range-'+d.date,labels,list)
   const page=list.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(page))
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    if(page[i][6]!=null)tr.cells[6].style.background='linear-gradient(90deg,#16b49755 '+page[i][6]+'%,transparent 0)'
   })
   $('rdCount').textContent=list.length+' matches · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=list.length
   return
  }
  if(isDelivery){
   const set=universe[$('dlSet').selectedIndex],mode=$('dlMove').selectedIndex,sort=1+2*$('dlOrder').selectedIndex
   const results=rows.filter(r=>!set||set.has(r[0])).map(r=>deliveryRow(daily[r[0]]))
    .filter(r=>[true,r[3]>0&&r[4]>0,r[3]>0&&r[4]<0,r[5]>=1.5,r[5]>=2][mode])
    .sort((a,b)=>(b[sort]??-Infinity)-(a[sort]??-Infinity)||a[0].localeCompare(b[0]))
   const labels=['Symbol','Delivery %','20D avg %','Jump (pp)','Day %','Multiple ×','Close','Volume','RS']
   $('dlCsv').disabled=!results.length
   $('dlCsv').onclick=()=>wideCSV('orbit-delivery-'+d.date,labels,results)
   const page=results.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(page))
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    const r=page[i]
    tr.cells[1].style.background='linear-gradient(90deg,#16b49744 '+r[1]+'%,transparent 0)'
    if(r[3]!=null)tr.cells[3].textContent=(r[3]>0?'▲ ':r[3]<0?'▼ ':'')+Math.abs(r[3]).toFixed(2)
   })
   $('rdCount').textContent=results.length+' matches · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=results.length
   return
  }
  if(spikes){
   $('vDetails').textContent=legacy?'50-session ratios from the running server. Restart Orbit to enable 21 sessions and average volumes.':''
   $('vBands').innerHTML=[1,2,3,4].map(n=>'<button value="'+n+'" aria-pressed="'+(n===minimum)+'" style="flex:1;padding:12px;background:'+(n===minimum?'#117660':'#20354c')+';color:white">'+n+'×+ · '+rows.filter(r=>r[1]>=n).length+'</button>').join('')
   const hits=rows.filter(r=>r[1]>=minimum).sort((a,b)=>b[1]-a[1])
   batch.reset(hits.slice(offset,offset+20).map(r=>r[0]))
   const labels=['Symbol','Volume ×','Move','Day %','Close','Volume','Average '+period,'RS','Pattern','Delivery %']
   $('vExport').disabled=!hits.length
   $('vExport').onclick=()=>wideCSV('orbit-volume-'+period+'-'+d.date,labels,hits)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(hits.slice(offset,offset+100)))
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    const [symbol,ratio]=hits[offset+i],button=document.createElement('button')
    button.textContent=symbol;tr.cells[0].replaceChildren(button)
    tr.cells[1].style.background='linear-gradient(90deg,#16b49744 '+Math.min(100,ratio*20)+'%,transparent 0)'
    button.onclick=async()=>{
     const id=++request,message=$('vDetails')
     message.textContent='Loading '+symbol+'…'
     try{
      const bars=await api('/studio?frame=15&s='+encodeURIComponent(symbol))
      if(id!==request)return
      const result=volumeBar(bars.rows)
      message.textContent=symbol+' · '+(result?result.date+' IST · '+result.volume+' shares · '+result.ratio.toFixed(2)+'× prior 21 bars · '+result.move:'Insufficient completed bars')
     }catch{if(id===request)message.textContent='15-minute history unavailable'}
    }
   })
   $('rdCount').textContent=hits.length+' spikes · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=hits.length
   return
  }
  const quality=$('rdScan').value==='Breakout quality'
  $('qualityDesk').hidden=!quality
  if(quality){
   const items=rows.map(row=>({...breakoutDetails(daily[row[0]]),row}))
   const counts=['A','B','C'].map(b=>['Grade '+b,items.filter(x=>x.band===b).length])
   $('qualityTotals').innerHTML=pulseCards([...counts,['Confirmed',items.filter(x=>x.status==='Confirmed').length],['Near pivot',items.filter(x=>x.status==='Near pivot').length]])
   const chosen=items.filter(x=>(!$('qGrade').selectedIndex||x.band===$('qGrade').value)&&(!$('qStatus').selectedIndex||x.status===$('qStatus').value))
   const key=x=>[x.score,-Math.abs(x.distance),x.row[5],x.row[4]][$('qOrder').selectedIndex]
   chosen.sort((x,y)=>key(y)-key(x)||y.score-x.score||y.row[4]-x.row[4])
   const labels=['Symbol','Grade','Score','Status','Pivot','Distance %','Close','RS','Vol ×','Stage 2','Day %','Delivery %','20D avg','Candle','Bar high','Bar low','ROE %','Sales %','Profit %']
   const output=chosen.map(x=>[x.row[0],x.band,x.score,x.status,daily[x.row[0]][16],+x.distance.toFixed(2),x.row[2],x.row[4],x.row[5],x.row[8],x.row[3],x.row[6],x.row[7],...x.row.slice(9)])
   $('qCsv').disabled=!output.length
   $('qCsv').onclick=()=>wideCSV('orbit-breakouts-'+d.date,labels,output)
   const page=chosen.slice(offset,offset+100)
   $('rdRows').innerHTML=dataTable(labels,prettyRows(output.slice(offset,offset+100)))
   const detail=x=>{
    $('qDetail').innerHTML=x?'<div style="padding:14px;background:#112640;color:#edf6ff;border-radius:12px;margin:10px 0"><strong>'+safeText(x.row[0])+' · '+x.band+' · '+x.score+'/100</strong> '+(x.row[5]<1?' · Below average volume':'')+'<div class=row>'+Object.entries(x.parts).map(([k,v],i)=>'<label style="flex:1;min-width:105px">'+k+' '+(+v.toFixed(1))+'<progress style="display:block;width:100%;accent-color:#43d6bf" value="'+v+'" max="'+[30,25,20,15,10][i]+'"></progress></label>').join('')+'</div></div>':'No setups match these filters.'
   }
   detail(page[0])
   $('rdRows').querySelectorAll('tbody tr').forEach((tr,i)=>{
    const b=document.createElement('button')
    b.textContent=page[i].row[0];b.onclick=()=>detail(page[i])
    tr.cells[0].replaceChildren(b)
    tr.cells[1].style.cssText='font-weight:bold;color:white;background:'+({A:'#087564',B:'#375891',C:'#83511e'})[page[i].band]
   })
   $('rdCount').textContent=chosen.length+' matches · page '+(offset/100+1)
   $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=chosen.length
   return
  }
  rows.sort((a,b)=>(b[1]??-1)-(a[1]??-1)||b[4]-a[4])
  $('rdRows').innerHTML=dataTable(['Symbol','Quality','Price','Day %','RS','Vol ×','Delivery %','20D avg','Stage 2','Candle','Bar high','Bar low','ROE %','Sales %','Profit %'],prettyRows(rows.slice(offset,offset+100)))
  $('rdCount').textContent=rows.length+' matches · page '+(offset/100+1)
  $('rdPrev').disabled=!offset;$('rdNext').disabled=offset+100>=rows.length
 }
 box.oninput=()=>{offset=0;draw()}
 const shelf=document.createElement('details')
 shelf.innerHTML='<summary>Saved radar filters</summary><div class=row><input maxlength=50 aria-label="Filter name" placeholder="Name this setup"><button>Save new</button><select aria-label="Saved setup" style="max-width:100%"></select><button>Apply</button><button>Remove</button></div><small role=status>Saved in this browser. Applying a setup uses the latest loaded NSE data.</small>'
 box.prepend(shelf)
 shelf.oninput=e=>e.stopPropagation()
 const title=shelf.querySelector('input'),picker=shelf.querySelector('select'),notice=shelf.querySelector('small')
 const [add,apply,remove]=shelf.querySelectorAll('button')
 const key='orbit.radar.filters.v1'
 const controls=[...box.querySelectorAll('input[id],select[id]')]
 const capture=()=>Object.fromEntries(controls.filter(c=>!c.closest('[hidden]')).map(c=>[c.id,c.type==='checkbox'?c.checked:c.value]))
 let saved=[]
 function refreshShelf(index=0){
  picker.replaceChildren(...saved.map((entry,i)=>new Option(entry.name+' · '+entry.values.rdScan,i)))
  picker.selectedIndex=saved.length?index:-1
  apply.disabled=remove.disabled=picker.disabled=!saved.length
 }
 function persist(next,index,msg){
  try{
   localStorage.setItem(key,JSON.stringify(next))
   saved=next;refreshShelf(index);notice.textContent=msg
  }catch{notice.textContent='Storage unavailable. Changes were not saved.'}
 }
 try{
  const stored=JSON.parse(localStorage.getItem(key)||'[]')
  if(Array.isArray(stored))saved=stored.filter(v=>typeof v?.name==='string'&&Object.hasOwn(tests,v.values?.rdScan))
 }catch{notice.textContent='Could not read saved filters.'}
 refreshShelf()
 add.onclick=()=>{
  const name=title.value.trim()
  if(!name||saved.some(e=>e.name.toLowerCase()===name.toLowerCase())){
   notice.textContent='Enter a unique filter name.';return
  }
  persist([...saved,{name,values:capture(),minimum,threshold}],saved.length,'Saved '+name)
 }
 apply.onclick=()=>{
  const entry=saved[picker.selectedIndex]
  if(!entry)return
  for(const c of controls){
   if(!Object.hasOwn(entry.values,c.id))continue
   const value=entry.values[c.id]
   if(c.type==='checkbox')c.checked=value===true
   else if(c.tagName!=='SELECT'||[...c.options].some(o=>!o.disabled&&o.value===value))c.value=value
  }
  if(entry.values.rdScan==='Volume spikes'&&[1,2,3,4].includes(entry.minimum))minimum=entry.minimum
  if(entry.values.rdScan==='Breakdown'&&[5,10,15,20].includes(entry.threshold))threshold=entry.threshold
  offset=0;draw();notice.textContent='Applied '+entry.name+' · NSE '+d.date
 }
 remove.onclick=()=>{
  const i=picker.selectedIndex
  if(i>=0&&confirm('Remove saved filter “'+saved[i].name+'”?'))persist(saved.filter((_,j)=>j!==i),0,'Removed saved filter.')
 }
 $('rdPrev').onclick=()=>{offset-=100;draw()};$('rdNext').onclick=()=>{offset+=100;draw()};draw()
 }catch{if(box.isConnected)head.textContent='Daily data unavailable. Reopen this page to retry.'}
}
function applyEarnings(symbol,price,date,merged,basis,extra){
 const context=basis?.slice(),sources=[]
 const f=merged.f.slice()
 let pe=merged.pe
 const age=(Date.parse(extra?.checked)-Date.parse(date))/86400000
 if(extra?.period==='TTM'&&extra.eps>0&&extra.pe>0&&price>0&&Math.abs(age)<=7&&
    !Number.isFinite(pe)&&Math.abs(price/extra.eps-extra.pe)<0.015){
  pe=extra.pe;sources.push('Screener.in PE')
 }
 // FEL audited consolidated results, year ended March 2022, rows 1 and 11(a).
 // https://felindia.in/Announcements/2022/Outcome_Board_Meeting_Result_March_2022_14_Sep_2022.pdf
 if(symbol==='FEL'&&f[0]==='2022-03-31'&&context?.[3]===-28774300000&&context[10]===21933700000){
  context[2]??=-11217900000;context[4]??=14221400000
  f[4]??=100*(context[10]/context[4]-1)
  sources.push('FEL FY21 sales and owner loss')
 }
 const missing=merged.missing.filter(k=>!(k==='PE'&&Number.isFinite(pe)||k==='Sales'&&Number.isFinite(f[4])))
 return {...merged,f,pe,missing,context,source:sources.join(' · ')}
}
function fyContext(price,basis){
 const income=basis?.[3]??basis?.[9],eps=basis?.[8],sales=basis?.[10]
 return [Number.isFinite(income)?income/1e7:null,income==null?null:basis[3]!=null?'Yahoo Finance':'TradingView',Number.isFinite(sales)?sales/1e7:null,eps??null,eps>0&&price>0?price/eps:null]
}
function financialReview(missing,basis){
 const [eps,tvEquity,prior,current,sales,fy,book,oldBook]=basis||[]
 const equity=book??tvEquity
 const known=new Set(),notes=[]
 if(missing.includes('PE')&&Number.isFinite(eps)&&eps<=0){known.add('PE');notes.push('Nonpositive EPS')}
 if(Number.isFinite(equity)&&equity<=0&&missing.some(k=>['Debt','ROE'].includes(k))){
  known.add('Debt');known.add('ROE');notes.push('Nonpositive equity')
 }
 if(missing.includes('Sales')&&Number.isFinite(sales)&&sales<=0){known.add('Sales');notes.push('Nonpositive base sales')}
 if(missing.includes('ROE')&&!known.has('ROE')&&Number.isFinite(oldBook)&&oldBook<=0){known.add('ROE');notes.push('Nonpositive opening equity')}
 const valid=Number.isFinite(prior)&&Number.isFinite(current)
 let outcome=''
 if(valid&&prior<=0){
  if(missing.includes('Profit')){known.add('Profit');notes.push('Nonpositive base profit')}
  outcome=current>0?(prior<0?'Returned to profit':'Profit after break-even'):current===0?'Break-even':current>prior?'Loss narrowed':current<prior?'Loss widened':'Loss unchanged'
 }
 return [outcome,valid?(current-prior)/1e7:null,notes.join(' · '),missing.filter(k=>!known.has(k)).join(' '),fy]
}
function fillFinancials(original,pe,ref){
 const f=original.slice(),used=[],missing=[]
 const names=['PE','ROE','Debt','Sales','Profit']
 ;[-1,1,3,4,5].forEach((k,i)=>{
  if(Number.isFinite(k<0?pe:f[k]))return
  const v=ref?.[i+1]
  if(ref?.[0]!=='stock'||!Number.isFinite(v)){missing.push(names[i]);return}
  if(k<0)pe=v
  else f[k]=v
  used.push(names[i])
 })
 return {f,pe,used,missing}
}
function pennyQuality(pe,f){
 const [,roe,,debt,sales,profit]=f
 if(![pe,roe,debt,sales,profit].every(Number.isFinite))return 'Incomplete'
 return pe>0&&pe<=60&&roe>=8&&debt>=0&&debt<1&&sales>0&&profit>0?'Pass':'Fail'
}
function lowerClose(row,quote,date){
 if(!quote||quoteDate(quote[10])!==date||!Number.isFinite(quote[14])||quote[14]<=0||!Number.isFinite(row[1]))return null
 return Math.abs(row[1]-quote[14])<0.005?'At limit':'Away'
}
function mansfieldSeries(stock,index,asOf){
 const benchmark=new Map(index.filter(r=>Number.isFinite(r[4])&&r[4]>0).map(r=>[r[0],r[4]]))
 const weeks=new Map()
 for(const [date,,,,close] of stock){
  if(date>asOf||!benchmark.has(date)||!Number.isFinite(close)||close<=0)continue
  const week=Math.floor((Date.parse(date)/86400000+3)/7)
  if(Number.isFinite(week)&&(!weeks.has(week)||weeks.get(week)[0]<date))weeks.set(week,[date,close/benchmark.get(date)])
 }
 let previous,window=[],out=[]
 for(const [week,[date,ratio]] of [...weeks].sort((a,b)=>a[0]-b[0])){
  if(previous!==week-1){window=[];out=[]}
  previous=week
  window.push(ratio)
  if(window.length>52)window.shift()
  if(window.length===52){
   const mean=window.reduce((a,b)=>a+b,0)/52
   out.push([date,ratio,mean,100*(ratio/mean-1)])
  }
 }
 return out
}
function strengthRanks(rows){
 const ranked=rows.filter(r=>[8,22,21].every(i=>Number.isFinite(r[i]))).map(r=>[r[0],Math.round(100*(5*r[8]+3*r[22]+2*r[21]))]).sort((a,b)=>a[1]-b[1])
 const scores=new Map()
 for(let i=0,j;i<ranked.length;i=j){
  j=i+1
  while(j<ranked.length&&ranked[j][1]===ranked[i][1])j++
  const rank=ranked.length===1?50:Math.round(1+49*(i+j-1)/(ranked.length-1))
  for(let k=i;k<j;k++)scores.set(ranked[k][0],rank)
 }
 return scores
}
function momentumRanks(rows){
 const data=rows.filter(r=>[7,8,22,5].every(k=>Number.isFinite(r[k]))).map(r=>[r[0],r[7],r[8],r[22],r[5],3*r[7]-r[8]])
 const scores=new Map()
 if(data.length<2)return scores
 const ranks=[30,30,20,10,10].map((weight,i)=>{
  const sorted=data.map(r=>r[i+1]).sort((a,b)=>a-b),map=new Map()
  for(let start=0,end;start<sorted.length;start=end){
   end=start+1
   while(end<sorted.length&&sorted[end]===sorted[start])end++
   map.set(sorted[start],weight*(start+end-1)/(2*(sorted.length-1)))
  }
  return map
 })
 for(const r of data)scores.set(r[0],+ranks.reduce((v,m,i)=>v+m.get(r[i+1]),0).toFixed(1))
 return scores
}
function patternPlot(prices,level,large=false){
 const lo=Math.min(...prices,level),hi=Math.max(...prices,level)
 const y=v=>136-124*(v-lo)/(hi-lo||1)
 const points=prices.map((v,i)=>[8+460*i/(prices.length-1),y(v)].join(',')).join(' ')
 const color=prices.at(-1)>=level?'#13b995':'#e45a79'
 return '<svg role="img" aria-label="Closing prices and pattern boundary" viewBox="0 0 480 148" style="display:block;width:'+(large?'100%;max-width:680px':'108px')+';margin:auto"><line x1="8" x2="470" y1="'+y(level)+'" y2="'+y(level)+'" stroke="currentColor" opacity=".65" stroke-dasharray="10 7" stroke-width="'+(large?1:4)+'"/><polyline fill="none" stroke="'+color+'" stroke-linejoin="round" stroke-width="'+(large?2:6)+'" points="'+points+'"/><circle cx="468" cy="'+y(prices.at(-1))+'" r="5" fill="'+color+'"/></svg>'
}
function compareScans(before,after){
 const group=rows=>{
  const map=new Map()
  for(const r of rows){
   const k=r[0]+'|'+r[1]
   if(!map.has(k))map.set(k,[])
   map.get(k).push(r)
  }
  return map
 }
 const a=group(before),b=group(after),out=[]
 for(const key of new Set([...a.keys(),...b.keys()])){
  const old=a.get(key),now=b.get(key),[s,f]=key.split('|')
  const x=old?.[0],y=now?.[0]
  const move=x?.[3]>0&&y?.[3]>0?+(100*(y[3]/x[3]-1)).toFixed(2):null
  const add=(kind,name,from,to)=>out.push([s,f,kind,name,from,to,move,x?.[2]||'—',y?.[2]||'—'])
  if(!x||!y||x[5]==='Unavailable'||y[5]==='Unavailable'){
   add('Not comparable','—',x?.[5]||'Not scanned',y?.[5]||'Not scanned');continue
  }
  const names=new Set([...old,...now].filter(r=>r[6]!=null).map(r=>r[4]))
  if(!names.size)add('Unchanged','—','No match','No match')
  for(const name of names){
   const prev=old.find(r=>r[4]===name),next=now.find(r=>r[4]===name)
   add(!prev?'New':!next?'Ended':prev[5]!==next[5]?'Changed':'Unchanged',name,prev?.[5]||'—',next?.[5]||'—')
  }
 }
 return out
}
function patternBatch(anchor,daily,d,loadCloses){
 const pane=document.createElement('details')
 anchor.after(pane)
 pane.innerHTML='<summary>Multi-stock pattern scan</summary><p>Enter up to 20 NSE symbols separated by commas. Each scan checks four intraday intervals, daily, weekly and monthly history. Filters below apply to this list only.</p><div class=row><input aria-label="Batch symbols" placeholder="RELIANCE, INFY" style="flex:1;min-width:130px"><button>Run scan</button><button disabled>Stop scan</button><button disabled>Export scan</button></div><div class=row><select aria-label="Scan interval"><option>All intervals</option></select><select aria-label="Scan result"><option>All results</option><option>Patterns only</option><option>Break up</option><option>Break down</option><option>Forming</option><option>Unavailable</option></select><progress value="0" max="1" aria-label="Scan progress"></progress></div><p role=status></p><div style="overflow:auto;max-height:440px"></div>'
 pane.oninput=e=>e.stopPropagation()
 const input=pane.querySelector('input'),[run,stop,save]=pane.querySelectorAll('button'),[frame,state]=pane.querySelectorAll('select')
 const status=pane.querySelector('[role=status]'),meter=pane.querySelector('progress'),table=pane.lastElementChild
 const frames=['5 min','15 min','30 min','60 min','Daily','Weekly','Monthly']
 for(const f of frames)frame.add(new Option(f,f))
 const labels=['Stock','Interval','Last bar','Close','Pattern','Status','Boundary']
 const tools=document.createElement('div')
 tools.className='row'
 tools.innerHTML='<select aria-label="Load watchlist"><option value="">Load watchlist</option></select><label><input type=checkbox> Refresh intraday every 5 min</label><label><input type=checkbox> New signals only</label><small></small>'
 status.before(tools)
 const picker=tools.querySelector('select'),[auto,fresh]=tools.querySelectorAll('input'),clock=tools.querySelector('small')
 const lists=[['Stars',watch],...JSON.parse(localStorage.orbitLists||'[]')]
 const batches=[]
 for(const [name,stocks] of lists){
  const valid=[...new Set(stocks.filter(s=>Object.hasOwn(daily,s)))]
  for(let i=0;i<valid.length;i+=20){
   batches.push(valid.slice(i,i+20))
   picker.add(new Option(name+' · '+(i+1)+'–'+Math.min(i+20,valid.length),String(batches.length-1)))
  }
 }
 let timer,baseline=null,universe='',repeat=false
 const signalKey=r=>JSON.stringify([r[0],r[1],r[4],r[5]])
 const isNew=r=>r[6]!=null&&baseline?.has(r[0]+'|'+r[1])&&!baseline.has(signalKey(r))
 function schedule(){
  clearTimeout(timer);clock.textContent=''
  if(!auto.checked||run.disabled||!pane.isConnected)return
  clock.textContent='Next check in 5 min while open · Daily and weekly use the loaded snapshot'
  timer=setTimeout(()=>{
   if(!pane.isConnected||!auto.checked)return
   if(document.hidden||!pane.open){schedule();return}
   repeat=true;run.click();repeat=false
  },300000)
 }
 auto.onchange=schedule
 fresh.onchange=draw
 function resetList(){
  auto.checked=false;schedule();historyPick.value='';baseline=null;rows=[];phase='Ready';meter.value=0;draw()
 }
 picker.onchange=()=>{if(picker.value!==''){input.value=batches[+picker.value].join(', ');resetList()}}
 input.oninput=()=>{picker.value='';resetList()}
 let rows=[],job=0,controller,phase='Ready'
 const archive=document.createElement('div')
 archive.className='row'
 archive.innerHTML='<select aria-label="Saved scan history" style="max-width:100%"></select><small>Last 20 completed scans in this browser · IST</small>'
 status.before(archive)
 const historyPick=archive.firstElementChild,storageKey='orbit.pattern.scans.v1'
 const diff=document.createElement('details')
 diff.innerHTML='<summary>Compare saved scans</summary><div class=row><select aria-label="Earlier scan" style="max-width:100%"></select><select aria-label="Later scan" style="max-width:100%"></select><select aria-label="Change type"><option>Changes only</option><option>All rows</option><option>New</option><option>Changed</option><option>Ended</option><option>Unchanged</option><option>Not comparable</option></select><button disabled>Export comparison</button></div><p></p><div style="overflow:auto;max-height:360px"></div>'
 archive.after(diff)
 const [earlier,later,kind]=diff.querySelectorAll('select'),exportDiff=diff.querySelector('button')
 function showDiff(){
  const note=diff.querySelector('p'),output=diff.lastElementChild
  output.replaceChildren();exportDiff.disabled=true
  if(history.length<2){note.textContent='Complete two scans to compare their results.';return}
  if(+earlier.value<=+later.value){note.textContent='Choose an earlier scan before the later one.';return}
  const first=history[+earlier.value],last=history[+later.value]
  const all=compareScans(first.rows,last.rows)
  const list=all.filter(r=>kind.selectedIndex===0?['New','Changed','Ended'].includes(r[2]):kind.selectedIndex===1||r[2]===kind.value)
  note.textContent=['New','Changed','Ended','Unchanged','Not comparable'].map(k=>k+' '+all.filter(r=>r[2]===k).length).join(' · ')
  const titles=['Stock','Interval','Change','Pattern','Before','After','Close move %','Earlier bar','Later bar']
  if(!list.length){output.textContent='No rows in this view.';return}
  output.innerHTML=dataTable(titles,prettyRows(list))
  output.querySelectorAll('tbody tr').forEach((tr,i)=>{
   if(list[i][6])tr.cells[6].classList.add(list[i][6]>0?'up':'down')
  })
  exportDiff.disabled=false
  exportDiff.onclick=()=>wideCSV('orbit-comparison-'+first.time+'-'+last.time,titles,list)
 }
 diff.onchange=showDiff
 let history=[],exportDate=d.date
 try{history=JSON.parse(localStorage.getItem(storageKey)||'[]').filter(x=>Array.isArray(x.rows)&&typeof x.symbols==='string').slice(0,20)}catch{}
 function historyMenu(){
  const previous=[earlier,later].map(el=>el.selectedOptions[0]?.dataset.time)
  historyPick.replaceChildren(new Option('View saved scan…',''))
  history.forEach((x,i)=>historyPick.add(new Option(new Date(x.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' · '+x.symbols.split(',').slice(0,2).join(', ')+(x.symbols.split(',').length>2?'…':''),String(i))))
  for(const [i,el] of [earlier,later].entries()){
   el.replaceChildren()
   history.forEach((scan,j)=>{
    const opt=new Option((i?'To':'From')+' · '+historyPick.options[j+1].text,j)
    opt.dataset.time=scan.time
    el.add(opt)
   })
   const keep=history.findIndex(x=>String(x.time)===previous[i])
   el.selectedIndex=diff.open&&keep>=0&&previous[0]!==previous[1]?keep:Math.min(1-i,history.length-1)
  }
  showDiff()
 }
 historyMenu()
 function keys(data){
  const result=new Set()
  for(const r of data)if(r[5]!=='Unavailable'){
   result.add(r[0]+'|'+r[1]);result.add(signalKey(r))
  }
  return result
 }
 historyPick.onchange=()=>{
  if(!historyPick.value)return
  const i=Number(historyPick.value),entry=history[i]
  auto.checked=false;schedule();picker.value=''
  input.value=universe=entry.symbols
  rows=entry.rows;exportDate=entry.date
  const older=history.slice(i+1).find(x=>x.symbols===universe)
  baseline=older?keys(older.rows):null
  meter.max=universe.split(',').length;meter.value=meter.max
  frame.selectedIndex=state.selectedIndex=0;fresh.checked=false
  phase='Saved snapshot · '+entry.date;draw()
 }
 function draw(){
  const list=rows.filter(r=>(!fresh.checked||isNew(r))&&(!frame.selectedIndex||r[1]===frame.value)&&(!state.selectedIndex||(state.selectedIndex===1?r[6]!=null:r[5]===state.value)))
  status.textContent=phase+' · '+meter.value+'/'+meter.max+' stocks · '+list.length+' rows shown · '+rows.filter(r=>r[5]==='Unavailable').length+' unavailable'
  table.innerHTML=list.length?dataTable(labels,prettyRows(list)):''
  status.textContent+=baseline?' · '+rows.filter(isNew).length+' new vs previous scan':' · First scan sets the baseline'
  table.querySelectorAll('tbody tr').forEach((tr,i)=>{
   if(isNew(list[i])){tr.style.background='#12ae8022';tr.cells[4].prepend('NEW · ')}
   const result=list[i][5]
   if(result.startsWith('Break'))tr.cells[5].classList.add(result==='Break up'?'up':'down')
  })
  save.disabled=!list.length
  save.onclick=()=>wideCSV('orbit-multi-stock-'+exportDate,labels,list)
 }
 frame.onchange=state.onchange=draw
 function finish(message){
  if(message==='Complete'){
   history.unshift({rows,symbols:universe,date:d.date,time:Date.now()})
   history=history.slice(0,20)
   historyMenu()
   try{localStorage.setItem(storageKey,JSON.stringify(history))}catch{archive.lastElementChild.textContent='Storage unavailable · Session only'}
  }else auto.checked=false
  historyPick.disabled=false
  job++;controller?.abort();phase=message;run.disabled=input.disabled=picker.disabled=false;stop.disabled=true;draw();schedule()
 }
 stop.onclick=()=>finish('Stopped')
 run.onclick=async()=>{
  clearTimeout(timer);clock.textContent=''
  const symbols=[...new Set(input.value.toUpperCase().split(/[,\s]+/).filter(Boolean))]
  if(!symbols.length||symbols.length>20||symbols.some(s=>!Object.hasOwn(daily,s))){
   status.textContent='Enter 1–20 symbols from the NSE snapshot.';return
  }
  const id=++job,old=rows
  picker.disabled=true
  historyPick.disabled=true;historyPick.value='';exportDate=d.date
  const latest=history.find(x=>x.symbols===symbols.join(','))
  baseline=latest?keys(latest.rows):null
  universe=symbols.join(',')
  const intradayOnly=repeat&&baseline&&phase==='Complete'
  const active=()=>id===job&&pane.isConnected
  run.disabled=input.disabled=true;stop.disabled=false;rows=[];phase='Scanning'
  meter.max=symbols.length;meter.value=0;draw()
  const parts=await loadCloses()
  for(const s of symbols){
   if(!active())return
   async function fetchRows(interval){
    const ctl=controller=new AbortController(),timer=setTimeout(()=>ctl.abort(),60000)
    try{
     const res=await fetch('/studio?frame='+interval+'&s='+encodeURIComponent(s),{signal:ctl.signal,cache:'no-store'})
     if(res.ok)return (await res.json()).rows||[]
    }catch{}finally{clearTimeout(timer)}
    return []
   }
   const intraday=await fetchRows(5)
   if(!active())return
   const monthly=intradayOnly?[]:await fetchRows(0)
   if(!active())return
   for(const f of frames){
    if(intradayOnly&&!f.endsWith(' min')){
     rows.push(...old.filter(r=>r[0]===s&&r[1]===f));continue
    }
    const dailyFrame=f==='Daily'||f==='Weekly'
    const bars=dailyFrame?null:patternBars(f==='Monthly'?monthly:intraday,parseInt(f)||0)
    const prices=dailyFrame?(f==='Weekly'?d.weekly?.[s]:recentCloses(parts,s,daily[s][1])):bars.map(b=>b[1])
    if(!prices||prices.length<31){rows.push([s,f,'—',null,'—','Unavailable',null]);continue}
    const prefix=[s,f,dailyFrame?d.date:bars.at(-1)[0],+prices.at(-1).toFixed(2)]
    const matches=orbitPatterns(prices)
    if(!matches.length)rows.push([...prefix,'—','No match',null])
    for(const match of matches)rows.push([...prefix,...match])
   }
   meter.value++;draw()
   if(s!==symbols.at(-1))await new Promise(resolve=>setTimeout(resolve,1100))
  }
  if(active())finish('Complete')
 }
 return ()=>{auto.checked=false;clearTimeout(timer);clock.textContent='';if(run.disabled)finish('Stopped')}
}
function patternBars(rows,frame,now=Date.now()){
 const map=new Map()
 for(const [stamp,,,,close] of rows){
  if(!Number.isFinite(close)||close<=0)continue
  if(!frame){
   const month=stamp.slice(0,7)
   if(month<new Date(now+19800000).toISOString().slice(0,7))map.set(month,close)
   continue
  }
  const start=Date.parse(stamp.slice(0,10)+'T09:15:00+05:30')
  const minute=(Date.parse(stamp.replace(' ','T')+':00+05:30')-start)/60000
  if(!(minute>=0&&minute<375)||minute%5||start+(minute+5)*60000>now)continue
  const base=minute-minute%frame
  const key=start+base*60000
  if(!map.has(key))map.set(key,new Map())
  map.get(key).set(minute-base,close)
 }
 if(!frame)return [...map].slice(-64)
 const result=[]
 for(const [start,group] of map){
  const date=new Date(start+19800000).toISOString()
  const span=Math.min(frame,930-Number(date.slice(11,13))*60-Number(date.slice(14,16)))
  if(start+span*60000>now)continue
  if(group.size!==span/5){result.length=0;continue}
  result.push([date.slice(0,16).replace('T',' '),group.get(span-5)])
 }
 return result.slice(-64)
}
function orbitPatterns(prices){
 const out=[],p=prices.slice(0,-1),last=prices.at(-1)
 for(const sign of [1,-1]){
  const y=p.map(v=>sign*v),turns=[]
  for(let i=3;i<y.length-3;i++){
   if(y[i]<y[i-1]&&y[i]===Math.min(...y.slice(i-3,i+4)))turns.push(i)
  }
  const b=turns.pop()
  if(b==null||p.length-b>16)continue
  const [left,mid]=turns.slice(-2)
  if(mid-left>=6&&b-mid>=6&&Math.abs(p[left]/p[b]-1)<=.02){
   const first=Math.max(...y.slice(left+1,mid)),second=Math.max(...y.slice(mid+1,b))
   const neck=Math.max(first,second)
   const head=Math.min(y[left],y[b])-y[mid]>=.03*p[mid]
   const triple=Math.max(p[left],p[mid],p[b])/Math.min(p[left],p[mid],p[b])<=1.02
   if((head||triple)&&Math.abs(first-second)<=.03*p[mid]&&
      Math.min(first-y[left],second-y[b])>=.04*p[mid]&&
      Math.max(...y.slice(b))<=neck&&Math.min(...y.slice(b),sign*last)>=y[b]){
    const label=head?(sign>0?'Inverse head and shoulders':'Head and shoulders'):(sign>0?'Triple bottom':'Triple top')
    out.push([label,sign*last>neck?(sign>0?'Break up':'Break down'):'Forming',sign*neck])
   }
  }
  for(const a of turns.reverse()){
   if(b-a<8||b-a>42||Math.abs(p[b]/p[a]-1)>.02)continue
   const neck=Math.max(...y.slice(a+1,b))
   if(neck-Math.max(y[a],y[b])<.05*p[a]||Math.min(...y.slice(a),sign*last)<Math.min(y[a],y[b]))continue
   if(Math.max(...y.slice(b))>neck)continue
   out.push([sign>0?'Double bottom':'Double top',sign*last>neck?(sign>0?'Break up':'Break down'):'Forming',sign*neck])
   break
  }
 }
 const blocks=[0,10,20].map(i=>p.slice(-30).slice(i,i+10))
 const [a,b,c]=blocks.map(x=>Math.max(...x)),[l,m,n]=blocks.map(x=>Math.min(...x))
 const falling=a>b&&b>c&&a/c>1.02,rising=l<m&&m<n&&n/l>1.02
 const flat=(x,y,z)=>Math.max(x,y,z)/Math.min(x,y,z)<=1.01
 const name=falling&&rising?'Symmetrical triangle':falling&&flat(l,m,n)?'Descending triangle':rising&&flat(a,b,c)?'Ascending triangle':null
 if(name&&a-l>b-m&&b-m>c-n&&c>n&&c-n<.75*(a-l)){
  const hi=falling?c:Math.max(a,b,c),lo=rising?n:Math.min(l,m,n)
  out.push([name,last>hi?'Break up':last<lo?'Break down':'Forming',last>(hi+lo)/2?hi:lo])
 }
 function record(label,upper,lower){
  if(upper<=lower||lower<=0)return
  const level=last>(upper+lower)/2?upper:lower
  out.push([label,last>upper?'Break up':last<lower?'Break down':'Forming',+level.toFixed(4)])
 }
 const tail=p.slice(-20)
 const ranges=Array.from({length:4},(_,i)=>tail.slice(i*5,i*5+5))
 const highs=ranges.map(x=>Math.max(...x)),lows=ranges.map(x=>Math.min(...x))
 const widths=highs.map((v,i)=>v-lows[i])
 const slope=v=>v.slice(1).every((x,i)=>x>v[i])?1:v.slice(1).every((x,i)=>x<v[i])?-1:0
 const dir=slope(highs)
 if(dir===1&&slope(lows)===-1&&widths[0]>0&&widths[3]>1.5*widths[0]&&widths[3]>.05*p.at(-1)){
  record('Broadening formation',highs[3],lows[3])
 }
 if(Math.min(...widths)>.012*p.at(-1)){
  const fit=v=>v[3]+(v[3]-v[0])/5
  const stable=v=>Math.max(...v)/Math.min(...v)<=1.35
  if(dir&&dir===slope(lows)&&Math.abs(highs[3]/highs[0]-1)>.02){
   const shape=slope(widths)===-1&&widths[3]<.7*widths[0]?'wedge':stable(widths)?'channel':null
   if(shape)record((dir>0?'Rising ':'Falling ')+shape,fit(highs),fit(lows))
  }else if([highs,lows].every(v=>Math.max(...v)/Math.min(...v)<=1.01)&&Math.min(...widths)>.03*p.at(-1)){
   record('Rectangle',Math.max(...highs),Math.min(...lows))
  }
 }
 const pole=p.at(-11)-p.at(-21),side=Math.sign(pole)
 if(Math.abs(pole)>=.08*p.at(-21)){
  const pull=p.slice(-10).map(v=>side*(p.at(-11)-v))
  if(Math.min(...pull)>=0&&Math.max(...pull)<=.5*Math.abs(pole)&&
     highs[3]<highs[2]&&lows[3]>lows[2]&&widths[3]<.75*widths[2]){
   record(side>0?'Bull pennant':'Bear pennant',highs[3],lows[3])
  }
  if(Math.min(...pull)>=0&&Math.max(...pull)<=.5*Math.abs(pole)&&
     highs[3]*side<highs[2]*side&&lows[3]*side<lows[2]*side&&pull[9]>pull[0]){
   record(side>0?'Bull flag':'Bear flag',Math.max(...highs.slice(2)),Math.min(...lows.slice(2)))
  }
 }
 return out
}
function recentCloses(parts,symbol,close){
 if(parts?.length!==5)return null
 const chunks=parts.map(part=>part?.[symbol]?.[3])
 if(chunks.some(chunk=>chunk?.length!==15))return null
 const prices=chunks.reverse().flat().slice(-63).concat(close)
 return prices.every(v=>Number.isFinite(v)&&v>0)?prices:null
}
function rsiMatch(now,prior,level,mode){
 if(!Number.isFinite(now)||!Number.isInteger(level)||level<1||level>99)return false
 if(mode===0)return now<level
 if(mode===3)return now>level
 if(!Number.isFinite(prior))return false
 return mode===1?prior>=level&&now<level:mode===2&&prior<=level&&now>level
}
function rangePosition(r){
 const close=r[1],high=r[17],low=r[18]
 if(![close,high,low].every(Number.isFinite)||low<=0||close<low||close>high)return null
 return [r[0],close,high,low,100*(high-close)/high,100*(close-low)/low,high===low?null:100*(close-low)/(high-low),r[9],r[2],r[5]]
}
function deliveryRow(r){
 const base=Number.isFinite(r[15])?r[15]:null
 return [r[0],r[3],base,base==null?null:+(r[3]-base).toFixed(2),r[2],base>0?r[3]/base:null,r[1],r[4],r[9]]
}
function volumeBatch(host){
 const pane=document.createElement('details')
 pane.innerHTML='<summary>15-minute volume scanner</summary><p>Check up to 20 daily leaders on this page or enter symbols below. Each latest completed bar is compared with the preceding 21 bars. Check IST dates for stale quotes.</p><div class=row><input aria-label="Intraday symbols" placeholder="RELIANCE, INFY" style="min-width:0;flex:1"><select aria-label="Minimum intraday volume"><option value="0">All bars</option><option value="1">1×+</option><option value="2">2×+</option><option value="3">3×+</option><option value="4">4×+</option></select><button>Scan 15 min</button><button disabled>Stop</button><button disabled>CSV</button></div><p role=status></p><div></div>'
 host.append(pane)
 const input=pane.querySelector('input'),filter=pane.querySelector('select'),[run,stop,csv]=pane.querySelectorAll('button'),status=pane.querySelector('[role=status]'),out=pane.lastElementChild
 const labels=['Stock','Bar start IST','Vol ×','Move','Volume','Average 21 bars']
 let generation=0,leaders=[],data=[],failed=[],total=0
 const controls=document.createElement('div')
 controls.className='row'
 controls.innerHTML='<label><input type="checkbox"> Refresh every 5 min while visible</label><small></small><progress aria-label="Symbols checked" value="0" max="1"></progress>'
 status.before(controls)
 const auto=controls.querySelector('input'),clock=controls.querySelector('small'),meter=controls.querySelector('progress')
 let timer,controller
 function cancel(){
  clearTimeout(timer)
  controller?.abort()
  clock.textContent=''
 }
 function schedule(){
  clearTimeout(timer)
  if(!auto.checked||run.disabled||!host.isConnected)return
  clock.textContent='Next check '+new Date(Date.now()+300000).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'
  timer=setTimeout(()=>{
   if(!host.isConnected||!auto.checked)return
   if(document.hidden||!pane.open||host.hidden){schedule();return}
   run.click()
  },300000)
 }
 auto.onchange=()=>{if(auto.checked)schedule();else{clearTimeout(timer);clock.textContent=''}}
 pane.oninput=e=>e.stopPropagation()
 function show(state){
  meter.max=total||1;meter.value=data.length+failed.length
  const list=data.filter(r=>r[2]>=Number(filter.value)).sort((a,b)=>b[2]-a[2])
  out.innerHTML=list.length?dataTable(labels,prettyRows(list)):''
  csv.disabled=!list.length
  csv.onclick=()=>wideCSV('orbit-intraday-volume',labels,list)
  if(state)status.dataset.state=state
  status.textContent=(status.dataset.state||'Ready')+' · '+(data.length+failed.length)+' / '+total+' checked · '+list.length+' shown'+(failed.length?' · Unavailable '+failed.join(', '):'')
 }
 filter.onchange=()=>show()
 stop.onclick=()=>{generation++;auto.checked=false;cancel();run.disabled=false;stop.disabled=true;show('Stopped')}
 run.onclick=async()=>{
  cancel()
  const symbols=input.value.trim()?[...new Set(input.value.trim().toUpperCase().split(/[,\s]+/).filter(Boolean))]:leaders
  if(!symbols.length||symbols.length>20||symbols.some(s=>!/^[A-Z0-9&-]{1,25}$/.test(s))){
   auto.checked=false;status.textContent='Choose 1–20 NSE symbols.';return
  }
  const id=++generation
  total=symbols.length;data=[];failed=[];run.disabled=true;stop.disabled=false;show('Scanning')
  for(const symbol of symbols){
   if(id!==generation||!host.isConnected)return
   let bar
   const current=controller=new AbortController()
   const timeout=setTimeout(()=>current.abort(),60000)
   try{
    const response=await fetch('/studio?frame=15&s='+encodeURIComponent(symbol),{signal:current.signal,cache:'no-store'})
    if(response.ok)bar=volumeBar((await response.json()).rows)
   }catch{}finally{clearTimeout(timeout)}
   if(id!==generation||!host.isConnected)return
   if(bar)data.push([symbol,bar.date,bar.ratio,bar.move,bar.volume,bar.mean])
   else failed.push(symbol)
   show()
   if(symbol!==symbols.at(-1))await new Promise(resolve=>setTimeout(resolve,1100))
  }
  run.disabled=false;stop.disabled=true;show('Finished');schedule()
 }
 return {reset(symbols){
  cancel();auto.checked=false;generation++;leaders=symbols;run.disabled=false;stop.disabled=true
  total=symbols.length;data=[];failed=[];show('Ready')
 }}
}
function volumeBar(rows,now=Date.now()){
 const bars=rows.filter(r=>Date.parse(r[0].replace(' ','T')+':00+05:30')+900000<=now).slice(-22)
 if(bars.length!==22||bars.some(r=>!Number.isFinite(r[5])||r[5]<0))return null
 const [date,open,,,close,volume]=bars.pop(),mean=bars.reduce((s,r)=>s+r[5],0)/21
 return mean?{date,volume,mean,ratio:volume/mean,move:close>open?'Up':close<open?'Down':'Flat'}:null
}
function sectorDesk(box,dir,daily,live){
 box.innerHTML='<section><div class=row><select id=sectorIndex><option value=500>Nifty 500</option><option value=50>Nifty 50</option><option value=bank>Nifty Bank</option><option value=fo>F&O stocks</option></select><select id=sectorSort><option>Today</option><option>1 month</option><option>3 months</option><option>6 months</option><option>1 year</option></select></div><p>Equal-weight averages of available returns. Click a sector for constituents. Grey indicates unavailable prices. NSE daily history is unadjusted.</p><select id=mapSize aria-label="Tile size"><option value=cap>Market cap</option><option value=equal>Equal area</option></select><p id=mapStatus></p><p id=mapInfo></p><div id=marketMap style="position:relative"></div><div id=sectorTable></div></section><section id=sectorDetail></section>'
 function draw(){
  const groups=new Map(),k=$('sectorIndex').value,period=$('sectorSort').selectedIndex
  for(const s of k==='fo'?dir.fo:Object.keys(dir.members).filter(s=>dir.members[s].slice(1).includes(k))){
   const group=dir.members[s]?.[0]||'Other',r=daily[s]||[],l=live[s]||[]
   if(!groups.has(group))groups.set(group,[])
   groups.get(group).push([s,l[2],r[7],r[8],r[22],r[21],r[13],r[9],r[18],r[17],l[1]])
  }
  const summary=[...groups].map(([name,a])=>[name,a.length,...[1,2,3,4,5].map(i=>{const v=a.map(r=>r[i]).filter(Number.isFinite);return v.length?+avg(v).toFixed(2):null})]).sort((a,b)=>(b[period+2]??-Infinity)-(a[period+2]??-Infinity))
  $('sectorTable').innerHTML=dataTable(['Industry','Count','Day %','1M %','3M %','6M %','1Y %'],prettyRows(summary))
  function detail(name){
   const a=groups.get(name)
   if(!a)return
   $('sectorDetail').innerHTML='<h2>'+safeText(name)+'</h2><div class=tiles>'+a.map(r=>{let v=r[1+period];return '<button style="background:'+(v==null?'#75829b':v>=0?'#007c64':'#b13657')+';color:white">'+safeText(r[0])+'<br>'+money(v)+'%</button>'}).join('')+'</div>'+dataTable(['Symbol','Day %','1M %','3M %','6M %','1Y %','Stage 2','RS','252 low','252 high','LTP'],prettyRows(a))
  }
  $('sectorTable').onclick=e=>{const r=e.target.closest('tbody tr');if(r)detail(r.cells[0].textContent)}
  drawMarketMap(groups,period,caps,detail)
  detail(summary[0]?.[0])
 }
 let caps
 const map=$('marketMap')
 box.onchange=draw;draw()
 api('/market-caps').catch(()=>({caps:{},note:'Market caps unavailable. Choose equal area.'})).then(d=>{if(map.isConnected){caps=d;draw()}})
}
function gapState(r){
 const [,price,,open,high,low]=r,prior=r[12]
 if(![price,open,high,low,prior].every(v=>Number.isFinite(v)&&v>0)||high<Math.max(price,open)||low>Math.min(price,open))return [null,null,null]
 const range=high>low?Math.round(100*(price-low)/(high-low)):null
 if(open===prior)return ['Flat',range,null]
 const up=open>prior,filled=up?low<=prior:high>=prior
 return [filled?'Filled':'Open',range,!filled&&(up?price>open:price<open)?(up?'Up':'Down'):null]
}
function dayDesk(box,dir,live){
 box.innerHTML='<section id=dayPanel><div id=dayMetrics></div><div class=row><input id=daySearch placeholder="F&O symbol"><select id=dayFilter><option>All</option><option>Above VWAP</option><option>Below VWAP</option><option>Gap ≥ 1%</option><option>Gap ≤ −1%</option><option>Lower circuit</option><option>Gap filled</option><option>Unfilled gap</option><option>Gap and go up</option><option>Gap and go down</option><option>Upper circuit</option><option>Above prior high</option><option>Below prior low</option><option>Relative volume 2x+</option><option>RSI 70+</option><option>RSI 30 or less</option></select><button id=dayCsv>Export CSV</button><button id=dayRefresh>Refresh</button></div><p id=dayDates></p><details><summary>How to read the scan</summary><p>Click a row for the opening range and volume. VWAP uses the broker average price. RVOL compares cumulative volume with 15 full sessions. RSI uses 14 simple price changes. Trend lines include the current price. Range % measures price from daily low to high. Gap and go requires an unfilled gap and continuation beyond the open. Check individual IST timestamps.</p></details><div id=dayDetail></div><div id=dayRows></div></section>'
 let ticket=0,sort=5,direction=-1
 const head=['Stock','Price','Day %','Gap %','VWAP','Volume','High','Low','Lower band','Upper band','IST','Gap state','Range %','Gap and go','Industry','Prior high','Prior low','RVOL','RSI 14','Prior range']
 let base={rows:{}},session='',loading=false
 async function baseline(){
  const date=dir.fo.map(s=>quoteDate(live[s]?.[10])).sort().at(-1)
  if(!date||loading||date===session)return
  loading=true
  try{
   const data=await api('/day-baseline?date='+date)
   if(!box.isConnected)return
   base=data;session=date;draw()
  }catch{if(box.isConnected)$('dayDates').textContent='Prior sessions unavailable'}
  finally{loading=false}
 }
 function draw(){
  const rows=dir.fo.map(s=>{
   const r=live[s]||[]
   return [s,r[1],r[2],r[12]&&r[3]?+(100*(r[3]/r[12]-1)).toFixed(2):null,r[13]||null,r[6],r[4],r[5],r[14],r[15],r[10],...gapState(r),dir.members[s]?.[0],...intradayLevels(r,quoteDate(r[10])===session?base.rows[s]:null)]
  })
  const metrics=[['F&O universe',0,rows.length],['Above prior high',11,rows.filter(r=>r[19]==='Above').length],['Below prior low',12,rows.filter(r=>r[19]==='Below').length],['RVOL 2x+',13,rows.filter(r=>r[17]>=2).length]]
  const valid=rows.filter(r=>r[19]).length
  $('dayMetrics').innerHTML=metrics.map(([label,id,n])=>'<button data-scan="'+id+'" aria-pressed="'+($('dayFilter').selectedIndex===id)+'"><span>'+label+'</span><b>'+(id&&!valid?'—':n)+'</b></button>').join('')
  $('dayMetrics').onclick=e=>{const b=e.target.closest('button');if(b){$('dayFilter').selectedIndex=+b.dataset.scan;$('daySearch').value='';draw()}}
  $('dayDates').textContent=base.date?'Quote session '+session+' | NSE reference '+base.date+' | '+valid+' matched':'Loading prior sessions...'
  const filtered=rows.filter(r=>r[0].includes($('daySearch').value.toUpperCase())&&[true,r[4]&&r[1]>r[4],r[4]&&r[1]<r[4],r[3]>=1,r[3]<=-1,r[8]>0&&r[1]===r[8],r[11]==='Filled',r[11]==='Open',r[13]==='Up',r[13]==='Down',r[9]>0&&r[1]===r[9],r[19]==='Above',r[19]==='Below',r[17]>=2,r[18]>=70,r[18]!=null&&r[18]<=30][$('dayFilter').selectedIndex])
  filtered.sort((a,b)=>{
   const x=a[sort],y=b[sort]
   if(x==null||y==null)return Number(x==null)-Number(y==null)
   return direction*(typeof x==='number'?x-y:String(x).localeCompare(String(y)))
  })
  $('dayRows').innerHTML='<p>'+filtered.length+' matches</p>'+dataTable(head.map((v,i)=>v+(i===sort?(direction>0?' &#9650;':' &#9660;'):'')),prettyRows(filtered))
  const table=$('dayRows').querySelector('table')
  const label=document.createElement('th')
  label.textContent='Trend';table.tHead.rows[0].insertBefore(label,table.tHead.rows[0].cells[3])
  table.querySelectorAll('tbody tr').forEach((tr,i)=>{
   const r=filtered[i],cell=tr.insertCell(3)
   if(r[19])cell.innerHTML=trendLine(base.rows[r[0]][3].concat(r[1]))
   if(Number.isFinite(r[2]))tr.cells[2].className=r[2]>=0?'up':'down'
  })
  const order=[0,1,2,3,18,19,20,16,17,4,5,6,7,8,9,10,11,12,13,14,15]
  for(const tr of table.rows){
   const cells=Array.from(tr.cells)
   for(const i of order)tr.append(cells[i])
  }
  $('dayRows').querySelectorAll('th').forEach((th,j)=>{const col=order[j];if(col===3)return;const i=col>3?col-1:col;th.onclick=()=>{direction=sort===i?-direction:-1;sort=i;draw()}})
  $('dayCsv').onclick=()=>wideCSV('orbit-intraday',head,filtered)
 }
 $('dayRows').onclick=async e=>{
  const s=e.target.closest('tbody tr')?.cells[0].textContent
  if(!s)return
  const id=++ticket,el=$('dayDetail')
  el.textContent='Loading '+s+'…'
  try{
   const {rows}=await api('/studio?frame=15&s='+encodeURIComponent(s))
   if(id!==ticket||!el.isConnected)return
   const first=rows.find(r=>r[0]===rows.at(-1)[0].slice(0,10)+' 09:15')
   if(!first)throw Error()
   const recent=rows.slice(-21,-1),v=recent.length===20&&recent.every(r=>r[5]!=null)?avg(recent.map(r=>r[5])):0,last=rows.at(-1)
   el.innerHTML='<h3>'+safeText(s)+' · '+last[0]+' IST · latest bar may be partial</h3>'+pulseCards([['Opening high',money(first[2])],['Opening low',money(first[3])],['Latest / prior 20 volume',v&&last[5]!=null?money(last[5]/v)+'×':'—'],['Range',last[4]>first[2]?'Above':last[4]<first[3]?'Below':'Inside']])
  }catch{if(id===ticket)el.textContent='Opening bars unavailable for '+s}
 }
 $('daySearch').oninput=$('dayFilter').onchange=draw
 const refresh=$('dayRefresh')
 async function refreshQuotes(){
  if(!box.isConnected||refresh.disabled)return
  refresh.disabled=true
  try{
   const m=await api('/market')
   if(box.isConnected){
    live=radarMap(m.rows);baseline()
    const head=$('rdHead')
    if(head)head.textContent='Intraday | Snapshot assembled '+pulseTime(m.updated)+' | Check individual feed times'
    draw();refresh.textContent='Refresh'
   }
  }catch{refresh.textContent='Stale - retry'}
  finally{refresh.disabled=false}
 }
 refresh.onclick=refreshQuotes
 const timer=setInterval(()=>{if(!box.isConnected)clearInterval(timer);else if(!document.hidden)refreshQuotes()},30000)
 draw();baseline()
}
async function compareFive(){
 $('body').innerHTML='<section><div class=row><input style="width:380px;max-width:100%" id=five value="RELIANCE,INFY,TCS,HDFCBANK,SBIN"><button id=compareRun>Compare five</button><button id=seasonRun>Seasonality scan</button><select id=seasonMonth></select></div><p id=compareMsg></p><div id=compareData></div></section>'
 const el=$('compareData'),msg=$('compareMsg'),month=$('seasonMonth')
 for(const m of 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '))month.add(new Option(m))
 month.selectedIndex=new Date().getMonth()
 let version=0
 async function run(season=false){
  const id=++version,syms=[...new Set($('five').value.toUpperCase().split(/[, ]+/).filter(Boolean))],n=month.selectedIndex
  el.innerHTML=''
  if(!syms.length||syms.length>(season?25:5)||syms.some(s=>!/^[A-Z0-9&-]{1,25}$/.test(s)))return msg.textContent='Enter up to '+(season?25:5)+' comma-separated symbols.'
  msg.textContent='Loading…'
  try{
   if(season){
    const rows=[],now=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'}).slice(0,7)
    for(const s of syms){
     if(id!==version||!el.isConnected)return
     msg.textContent='Checking '+s
     try{
      const d=await api('/studio?s='+encodeURIComponent(s))
      const vals=Object.entries(d.seasons).filter(([yr,a])=>a[n]!=null&&yr+'-'+String(n+1).padStart(2,'0')<now).map(([,a])=>a[n])
      rows.push(vals.length?[s,vals.length,+(100*vals.filter(x=>x>0).length/vals.length).toFixed(1),+avg(vals).toFixed(2),+Math.min(...vals).toFixed(2),+Math.max(...vals).toFixed(2)]:[s,0])
     }catch{rows.push([s,'Unavailable'])}
    }
    if(id!==version)return
    msg.textContent=month.options[n].text+' · Yahoo Finance · complete months only, up to 10 years'
    el.innerHTML=dataTable(['Stock','Years','Positive %','Mean %','Worst %','Best %'],rows.sort((a,b)=>(b[2]??-1)-(a[2]??-1)));return
   }
   const [d,a,p]=await Promise.all([api('/desk?s=equity'),api('/annual'),Promise.race([api('/research?s=PE').catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),6000))])])
   if(id!==version||!el.isConnected)return
   const r=radarMap(d.rows),pe=radarMap(p?.data?.rows||[])
   const values=syms.map(s=>[...[1,2,7,8,21,9,13,3,15].map(i=>r[s]?.[i]),pe[s]?.[1],...(a.rows[s]||[])])
   msg.textContent='NSE archive '+d.date+' · P/E '+(p?.data?.date||'unavailable')+' · Missing data shown as —'
   el.innerHTML=dataTable(['Metric',...syms],prettyRows(['Close','Day %','1M %','3M %','1Y %','RS','Stage 2','Delivery %','20D delivery','P/E','Year end','ROE %','ROCE %','Debt/equity','Sales growth %','Profit growth %'].map((k,i)=>[k,...values.map(v=>v[i])])))
   peerChart(el,syms)
  }catch{msg.textContent='Data unavailable'}
 }
 $('compareRun').onclick=()=>run();$('seasonRun').onclick=()=>run(true);run()
}
function listDesk(box,daily,live){
 const lists=JSON.parse(localStorage.orbitLists||'[]')
 lists.unshift(['Stars',watch])
 box.innerHTML='<section><div class=row><select id=wlPick></select><input id=wlName placeholder="List name"><button id=wlCreate>New list</button><input id=wlSym placeholder="Symbol"><button id=wlAdd>Add stock</button><button id=wlCompare>Compare first five</button></div><p id=wlStatus></p><div id=wlRows></div></section>'
 const prefs=JSON.parse(localStorage.orbitEventTypes||'[true,true,true,true,true,true]')
 box.insertAdjacentHTML('beforeend','<section><h2>Daily watchlist alerts</h2><p>Checks all lists against the latest NSE close when Orbit is open, then every 15 minutes. Results appear above the page.</p><div id=eventPrefs class=row>'+dailyEvents.map((k,i)=>'<label><input type=checkbox '+(prefs[i]?'checked':'')+'>'+k+'</label>').join('')+'</div></section>')
 $('eventPrefs').onchange=()=>{localStorage.orbitEventTypes=JSON.stringify([...$('eventPrefs').querySelectorAll('input')].map(e=>e.checked));checkDailyLists()}
 const pick=$('wlPick')
 function menu(){pick.replaceChildren(...lists.map(([name],i)=>new Option(name,i)))}
 function draw(){
  const list=lists[pick.selectedIndex][1]
  const rows=list.map(s=>{
   const r=daily[s]||[],m=live[s]||[]
   return [s,m[1],m[2],m[6],r[13],r[9],r[8],r[11],r[5],m[10]]
  })
  $('wlStatus').textContent=list.length+' stocks · '+rows.filter(r=>r[7]==='Breakout'||r[8]>=2).length+' daily breakouts or volume spikes. Click a stock row to remove it.'
  $('wlRows').innerHTML=dataTable(['Symbol','Price','Day %','Volume','Stage 2','RS','3M %','Range','Vol ×','IST'],prettyRows(rows))
 }
 function save(){
  watch=lists[0][1];localStorage.orbit=JSON.stringify(watch)
  localStorage.orbitLists=JSON.stringify(lists.slice(1));draw();checkDailyLists()
 }
 $('wlCreate').onclick=()=>{const name=$('wlName').value.trim();if(name&&!lists.some(r=>r[0]===name)){lists.push([name,[]]);menu();pick.selectedIndex=lists.length-1;save()}}
 $('wlAdd').onclick=()=>{const s=$('wlSym').value.trim().toUpperCase(),a=lists[pick.selectedIndex][1];if(!daily[s]&&!live[s])return $('wlStatus').textContent='Unknown symbol';if(!a.includes(s))a.push(s);save()}
 $('wlRows').onclick=e=>{const row=e.target.closest('tbody tr');if(row&&confirm('Remove '+row.cells[0].textContent+' from this list?')){lists[pick.selectedIndex][1].splice(row.sectionRowIndex,1);save()}}
 $('wlCompare').onclick=()=>{const symbols=lists[pick.selectedIndex][1].slice(0,5);if(symbols.length){go(8);$('five').value=symbols.join(',');$('compareRun').click()}}
 pick.onchange=draw;menu();draw()
 const timer=setInterval(()=>{if(!box.isConnected)return clearInterval(timer);live=radarMap(universe);draw()},30000)
}
function notesDesk(head,box){
 const notes=JSON.parse(localStorage.orbitNotes||'[]')
 head.textContent='Trade journal · saved in this browser'
 box.innerHTML='<section><div class=row><input id=noteSymbol placeholder="Symbol"><select id=noteMode><option>Paper</option><option>Real</option></select><input id=noteDate type=date><input id=noteSetup placeholder="Setup">'+field('notePnl','Net P&L ₹')+'</div><p><input id=noteWhy style="width:45%" placeholder="Entry reason"> <input id=noteLesson style="width:45%" placeholder="Lesson"></p><button id=noteAdd>Record closed trade</button><p id=noteMsg></p><div id=noteRows></div></section>'
 $('noteDate').value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'})
 function draw(){
  const groups=new Map()
  for(const n of notes){const key=n[1]+' / '+n[3];if(!groups.has(key))groups.set(key,[]);groups.get(key).push(n[4])}
  $('noteRows').innerHTML=dataTable(['Setup','Trades','Wins','Net ₹'],[...groups].map(([k,v])=>[k,v.length,v.filter(x=>x>0).length,money(v.reduce((a,b)=>a+b,0))]))+dataTable(['Date','Type','Symbol','Setup','Net ₹','Reason','Lesson'],notes)
 }
 $('noteAdd').onclick=()=>{
  const r=['noteDate','noteMode','noteSymbol','noteSetup','notePnl','noteWhy','noteLesson'].map(id=>$(id).value.trim())
  if(!r.slice(0,5).every(Boolean))return $('noteMsg').textContent='Enter date, symbol, setup and result.'
  r[4]=Number(r[4]);notes.unshift(r);localStorage.orbitNotes=JSON.stringify(notes);draw();$('noteMsg').textContent='Saved';$('notePnl').value=''
 }
 draw()
}
function projectPlan(p,monthly,rate,yrs,step,goal,inflation,mode){
 if(![p,monthly,rate,yrs,step,goal,inflation].every(Number.isFinite)||!Number.isInteger(yrs)||yrs<1||yrs>60||rate<=-1||rate>1||step<0||step>1||inflation<0||inflation>1||Math.min(p,monthly,goal)<0)return
 if(mode==='Monthly SIP')p=0
 if(mode==='Lump sum')monthly=0
 const years=[]
 let principal=p,units=0
 for(let i=1;i<=yrs;i++){
  const factor=(1+step)**(i-1)
  for(let j=0;j<12;j++){principal*=1+rate;units=units*(1+rate)+factor}
  years.push({i,principal,units,factor})
 }
 const needed=Math.max(0,(goal-principal)/units)
 if(mode==='Reach a goal')monthly=needed
 let cash=p
 const rows=years.map(({i,principal,units,factor})=>{
  cash+=12*monthly*factor
  const total=principal+monthly*units
  return [i,monthly*factor,cash,principal,total,total-cash,total/(1+inflation)**i]
 })
 if(rows.every(row=>row.every(Number.isFinite)))return {rows,needed,p}
}
function goalPlan(){
 const modes=['Combined','Monthly SIP','Reach a goal','Lump sum']
 $('body').insertAdjacentHTML('beforeend','<section><div class=row><h2>Goal planner</h2><select id=gpMode aria-label="Plan type">'+modes.map(m=>'<option>'+m+'</option>').join('')+'</select><button id=gpExport>Export years</button></div><div class=row>'+field('gpPrincipal','Lump sum ₹',100000)+field('gpGoal','Target at maturity ₹',2500000)+field('gpStep','Annual SIP increase %',5)+field('gpInflation','Annual inflation %',0)+'</div><p>Uses the rate and years above. Month-end payments, monthly compounding and annual SIP increases. Illustrative amounts before taxes and fees. Returns can vary.</p><div id=gpResult></div></section>')
 function draw(){
  const mode=$('gpMode').value
  $('gpPrincipal').disabled=mode==='Monthly SIP'
  $('gpStep').disabled=mode==='Lump sum'
  $('gpGoal').disabled=mode==='Lump sum'
  const plan=projectPlan(val('gpPrincipal'),val('amt'),val('rate')/1200,val('yrs'),val('gpStep')/100,val('gpGoal'),val('gpInflation')/100,mode)
  $('gpExport').disabled=!plan
  if(!plan)return $('gpResult').textContent='Check amounts and rate. Choose 1–60 years and 0–100% increases and inflation.'
  const {rows,needed,p}=plan,last=rows.at(-1)
  const head=['Year','Monthly ₹','Invested ₹','Lump sum value ₹','Projected ₹','Gain ₹','Today’s ₹']
  $('gpExport').onclick=()=>wideCSV('orbit-plan',head,rows.map(row=>row.map(x=>+x.toFixed(2))))
  const peak=Math.max(1,...rows.flatMap(r=>[r[2],r[4]]),p)
  const line=(k,color)=>'<polyline stroke="'+color+'" stroke-width="3" fill="none" points="8,'+(166-152*p/peak)+' '+rows.map(r=>(8+604*r[0]/rows.length)+','+(166-152*r[k]/peak)).join(' ')+'"/>'
  $('gpResult').innerHTML=(mode==='Lump sum'?'': '<p>Starting monthly SIP needed for target <b>₹'+money(needed)+'</b></p>')+
   pulseCards([['Invested','₹'+money(last[2])],['Projected','₹'+money(last[4])],['Gain','₹'+money(last[5])],['Value / invested',last[2]?(last[4]/last[2]).toFixed(2)+'×':'—'],['Today’s value','₹'+money(last[6])]])+
   '<div style="background:#102237;color:#daeafb;border-radius:14px;padding:14px;margin:12px 0"><span style="color:#5ce5c1">● Projected</span>　<span style="color:#ffcb71">● Invested</span><svg role="img" aria-label="Growth by year, values in table below" viewBox="0 0 620 174" style="display:block;width:100%;max-height:245px"><path d="M8 14H612M8 90H612M8 166H612" stroke="#34516c"/>'+line(2,'#ffcb71')+line(4,'#5ce5c1')+'</svg><div style="display:flex;justify-content:space-between"><span>Start</span><span>Year '+rows.length+'</span></div></div>'+dataTable(head,rows.map(r=>[r[0],...r.slice(1).map(money)]))
 }
 for(const id of ['gpMode','gpPrincipal','gpGoal','gpStep','gpInflation','amt','rate','yrs'])$(id).addEventListener('input',draw)
 draw()
}
function oiHistory(s,c){
 const k='oi.'+s+'.'+c.expiry,day=c.rows[0][5]?.split(' ')[0]
 const old=JSON.parse(localStorage.getItem(k)||'[]').filter(r=>r.day===day)
 const now={day,stamp:c.rows[0][5],values:Object.fromEntries(c.rows.map(([strike,type,,,oi])=>[strike+type,oi]))}
 if(old.at(-1)?.stamp!==now.stamp)old.push(now)
 try{localStorage.setItem(k,JSON.stringify(old.slice(-60)))}catch{}
 const strikes=[...new Set(c.rows.map(r=>r[0]))]
 const payout=k=>c.rows.reduce((total,[strike,type,,,oi])=>total+(oi||0)*Math.max(0,(k-strike)*(type==='CE'?1:-1)),0)
 const pain=strikes.reduce((a,b)=>payout(a)<=payout(b)?a:b)
 const rows=strikes.map(strike=>[strike,...['CE','PE'].map(t=>{let a=old[0].values[strike+t],b=now.values[strike+t];return a==null||b==null||old.length<2?null:b-a})])
 $('chain').insertAdjacentHTML('afterbegin','<section><div class=row><b>Max pain · '+(c.rows.some(r=>r[4]>0)?money(pain):'—')+'</b><button id=oiReload>Refresh quotes</button></div><details><summary>OI change across '+old.length+' local snapshots</summary><p>Displayed contracts only. Compare first retained quote '+safeText(old[0].stamp)+' with '+safeText(now.stamp)+'. Reload to collect another sample. Reloading clears strategy legs.</p>'+dataTable(['Strike','Call Δ OI','Put Δ OI'],prettyRows(rows))+'</details></section>')
 $('oiReload').onclick=()=>{if(!legs.length||confirm('Reload and clear current strategy legs?'))options(s,c.expiry)}
}
function orbitMenu(){
 const el=document.createElement('select')
 el.setAttribute('aria-label','All Orbit tools')
 el.style.maxWidth='190px'
 el.add(new Option('All Orbit tools',''))
 pages.forEach((n,i)=>el.add(new Option(n,i)))
 el.onchange=()=>{if(el.value!=='')go(+el.value);el.selectedIndex=0}
 $('q').before(el)
}
if(typeof document!=='undefined')orbitMenu()
function listEvents(rows,symbols,events){
 const selected=new Set(symbols)
 return rows.filter(r=>selected.has(r[0])).flatMap(r=>{
  const matches=[r[11]==='Breakout',r[11]==='Breakdown',r[5]>=2,r[1]>=r[17]&&r[17]>0,r[1]<=r[18]&&r[18]>0,r[10]!=null&&r[10]<=30]
  return matches.flatMap((hit,i)=>hit&&events[i]?[r[0]+' '+dailyEvents[i]]:[])
 })
}
const dailyEvents=['Breakout','Breakdown','Volume ≥ 2×','252-bar high','252-bar low','RSI ≤ 30']
async function checkDailyLists(){
 const banner=$('dailyBanner')
 if(!banner)return
 const names=[...watch,...JSON.parse(localStorage.orbitLists||'[]').flatMap(x=>x[1])]
 if(!names.length){banner.hidden=true;return}
 const events=JSON.parse(localStorage.orbitEventTypes||'[true,true,true,true,true,true]')
 try{
  const d=await api('/desk?s=equity')
  const hits=listEvents(d.rows,names,events)
  banner.hidden=!hits.length
  banner.textContent=d.date+' · '+hits.length+' watchlist signals · '+hits.join(' • ')
 }catch{banner.hidden=false;banner.textContent='Watchlist close check unavailable'}
}
function initAlerts(){
 const banner=document.createElement('div')
 banner.id='dailyBanner';banner.hidden=true;banner.setAttribute('role','status')
 banner.style.cssText='padding:12px;background:#daf5ec;color:#115f50;max-height:110px;overflow:auto'
 $('alarm').after(banner)
 checkDailyLists()
 setInterval(checkDailyLists,900000)
}
if(typeof document!=='undefined')initAlerts()
if(typeof module!=='undefined')module.exports={grade,listEvents,orbitPatterns,patternBars,compareScans}
function quoteDate(stamp){
 const m=/^(\d{2})-([A-Za-z]{3})-(\d{4})/.exec(stamp)
 if(!m)return ''
 const month='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[2].toLowerCase())+1
 return month?m[3]+'-'+String(month).padStart(2,'0')+'-'+m[1]:''
}
function intradayLevels(r,base){
 if(!base||!(r[1]>0)||!(r[12]>0)||Math.abs(r[12]-base[4])>0.011)return [null,null,null,null,null]
 const [hi,lo,vol,closes]=base,values=closes.slice(-14).concat(r[1])
 let gains=0,moves=0
 for(let i=1;i<values.length;i++){
  const delta=values[i]-values[i-1]
  gains+=Math.max(delta,0);moves+=Math.abs(delta)
 }
 return [hi,lo,vol>0&&Number.isFinite(r[6])?+(r[6]/vol).toFixed(3):null,
  values.length===15&&moves?+(100*gains/moves).toFixed(1):null,r[1]>hi?'Above':r[1]<lo?'Below':'Inside']
}
function trendLine(series){
 const min=Math.min(...series),max=Math.max(...series)
 const points=series.map((v,i)=>[2+i*86/(series.length-1),25-22*(v-min)/(max-min||1)].join(',')).join(' ')
 return '<svg width="90" height="28" viewBox="0 0 90 28" aria-label="Recent daily closes" role="img"><polyline fill="none" stroke="'+(series.at(-1)>=series[0]?'#0ba985':'#da5272')+'" stroke-linejoin="round" stroke-width="2" points="'+points+'"/></svg>'
}
function alignedReturns(series,months){
 const maps=series.map(d=>new Map(d.rows.filter(r=>Number.isFinite(r[4])&&r[4]>0).map(r=>[r[0],r[4]])))
 if(!maps.length)return []
 const dates=[...maps[0].keys()].filter(date=>maps.every(m=>m.has(date))).sort()
 if(dates.length<2)return []
 const end=new Date(dates.at(-1)+'T00:00:00Z'),n=end.getUTCDate()
 end.setUTCDate(1);end.setUTCMonth(end.getUTCMonth()-months)
 end.setUTCDate(Math.min(n,new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate()))
 const target=end.toISOString().slice(0,10)
 const first=dates.findLastIndex(d=>d<=target)
 if(first<0||end-Date.parse(dates[first])>7*86400000)return []
 return dates.slice(first).map(d=>[d,...maps.map(m=>+(100*(m.get(d)/m.get(dates[first])-1)).toFixed(3))])
}
function peerRisk(series,rows){
 if(rows.length<2)return []
 const closes=series.map(d=>new Map(d.rows.filter(r=>Number.isFinite(r[4])&&r[4]>0).map(r=>[r[0],r[4]])))
 const changes=closes.map(m=>rows.slice(1).map(([date],i)=>m.get(date)/m.get(rows[i][0])-1))
 return series.map(({name},j)=>{
  let peak=0,worst=0,current=0,wins=0
  for(const [date] of rows){
   const price=closes[j].get(date)
   peak=Math.max(peak,price)
   current=100*(price/peak-1)
   worst=Math.min(worst,current)
  }
  const n=changes[j].length
  const compare=j>0&&series[0].name==='NIFTY50'
  if(compare)changes[j].forEach((v,i)=>{if(v>changes[0][i]+1e-12)wins++})
  return [name,worst.toFixed(2)+'%',current.toFixed(2)+'%',compare?wins+' / '+n:'—',compare?(100*wins/n).toFixed(1)+'%':'—']
 })
}
async function peerChart(host,syms){
 const view=document.createElement('div')
 view.className='peerChart'
 host.prepend(view)
 view.innerHTML='<div class=row><h2>Performance vs Nifty 50</h2><select aria-label="Comparison period">'+[1,3,6,12,36,60].map(m=>'<option value="'+m+'" '+(m===12?'selected':'')+'>'+(m<12?m+'M':m/12+'Y')+'</option>').join('')+'</select><button disabled>Export daily %</button></div><div class=peerChoices></div><p class=peerNote>Loading daily history…</p><div class=peerGraph></div><div class=peerLegend></div><div class=peerSummary></div>'
 const find=s=>view.querySelector(s),period=find('select'),csv=find('button'),note=find('.peerNote'),graph=find('.peerGraph'),legend=find('.peerLegend')
 const names=[...new Set(['NIFTY50',...syms])]
 directoryData().then(dir=>{
  if(!view.isConnected)return
  const sector=dir.members[syms[0]]?.[0]
  if(!sector)return
  const peers=Object.keys(dir.members).filter(k=>dir.members[k][0]===sector&&!syms.includes(k)).sort().slice(0,6)
  if(!peers.length)return
  const box=find('.peerChoices')
  box.textContent=syms[0]+' · '+sector+' · '+(syms.length===5?'Replace last stock':'Add peer')
  for(const peer of peers){
   const b=document.createElement('button')
   b.textContent=peer;b.onclick=()=>{$('five').value=[...syms.slice(0,4),peer].join(',');$('compareRun').click()}
   box.append(b)
  }
 })
 const results=await Promise.all(names.map(async name=>{
  try{
   const data=await api('/studio?s='+encodeURIComponent(name))
   if(data.rows.length>1)return {name,rows:data.rows}
  }catch{}
 }))
 if(!view.isConnected)return
 const series=results.filter(Boolean),missing=names.filter((_,i)=>!results[i])
 const colors=['#f6cc70','#51eac2','#95baff','#ff8f9b','#d2a3ff','#67d4fa']
 const periods=[1,3,6,12,36,60]
 find('.peerSummary').innerHTML=dataTable(['Price return','1M %','3M %','6M %','1Y %','3Y %','5Y %'],series.map(d=>[d.name,...periods.map(m=>alignedReturns([d],m).at(-1)?.[1]??'—')]))
 const risk=document.createElement('div')
 legend.after(risk)
 function draw(){
  risk.replaceChildren()
  const rows=alignedReturns(series,+period.value)
  csv.disabled=!rows.length
  graph.replaceChildren();legend.replaceChildren()
  const unavailable=missing.length?' Unavailable: '+missing.join(', '):''
  if(!rows.length){note.textContent='Insufficient shared history. Choose a shorter period.'+unavailable;return}
  const benchmark=series[0].name==='NIFTY50'
  risk.innerHTML='<h3>Drawdowns · '+period.selectedOptions[0].text+'</h3>'+
   dataTable(['Symbol','Max drawdown','From peak','Beat Nifty','Win rate'],peerRisk(series,rows))+
   '<p class="peerNote">Peaks use closing prices within this period. Wins count returns above Nifty between consecutive shared dates. Ties count as zero wins.</p>'
  note.textContent=rows[0][0]+' to '+rows.at(-1)[0]+' · '+rows.length+' shared sessions · Yahoo Finance closes, excluding dividends. Table periods use each stock’s latest available date.'+unavailable
  const vals=rows.flatMap(r=>r.slice(1)),lo=Math.min(...vals),hi=Math.max(...vals)
  const x=i=>74+805*i/(rows.length-1),y=v=>22+220*(hi-v)/(hi-lo||1)
  const labels=Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4)
  const grid=[...new Set([...labels,0])].map(v=>'<path d="M74 '+y(v)+' H879" stroke="'+(v===0?'#93a9c4':'#25435d')+'"/><text x="67" text-anchor="end" y="'+(4+y(v))+'">'+v.toFixed(1)+'%</text>').join('')
  graph.innerHTML='<svg viewBox="0 0 900 280" role="img" aria-label="Cumulative price returns"><g fill="#c9d9ec" font-size="13">'+grid+'<text x="74" y="266">'+rows[0][0]+'</text><text x="879" text-anchor="end" y="266">'+rows.at(-1)[0]+'</text></g>'+series.map((d,j)=>'<polyline fill="none" stroke-width="2" stroke="'+colors[j]+'" points="'+rows.map((r,i)=>x(i)+','+y(r[j+1])).join(' ')+'"/>').join('')+'<line y1="12" y2="243" stroke="#f4f8ff" stroke-dasharray="4 4"/></svg>'
  const svg=graph.querySelector('svg'),cursor=svg.querySelector('line')
  function inspect(i){
   cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i))
   const r=rows[i]
   legend.replaceChildren()
   const tag=document.createElement('b');tag.textContent=r[0];legend.append(tag)
   series.forEach((d,j)=>{
    const item=document.createElement('span')
    item.style.borderColor=colors[j]
    item.textContent=d.name+' '+r[j+1].toFixed(2)+'%'+(benchmark&&j?' · '+(r[j+1]-r[1]).toFixed(2)+' pp':'')
    legend.append(item)
   })
  }
  svg.onpointermove=e=>{
   const rect=svg.getBoundingClientRect(),v=((e.clientX-rect.left)*900/rect.width-74)/805
   inspect(Math.round(Math.max(0,Math.min(1,v))*(rows.length-1)))
  }
  svg.onpointerleave=()=>inspect(rows.length-1)
  inspect(rows.length-1)
  csv.onclick=()=>wideCSV('orbit-relative-performance',['Date',...series.map(d=>d.name)],rows)
 }
 period.onchange=draw;draw()
}
