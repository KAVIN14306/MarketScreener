function pairedDay(call,put,start,end,side,fees,stop,target){
 if(!call.lot||call.lot!==put.lot||!call.rows||!put.rows)return
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
 const legs=[call,put].map(d=>new Map(d.rows.map(r=>[minutes(r[0].slice(-5)),r[4]])))
 let entry
 for(let t=minutes(start);t<=minutes(end);t++){
  const premium=legs[0].get(t)+legs[1].get(t)
  if(!Number.isFinite(premium))return
  if(entry===undefined){entry=premium;continue}
  const pnl=(premium-entry)*side*call.lot-fees
  const reason=stop&&pnl<=-stop?'Stop':target&&pnl>=target?'Target':t===minutes(end)?'Time':''
  if(reason)return [money(entry),money(premium),Math.floor(t/60)+':'+String(t%60).padStart(2,'0'),reason,pnl]
 }
}
function archiveLab(){
 $('body').innerHTML=`<section><h3>Expired options · local archive</h3><div class=row>
 <input id=asym value=NIFTY size=10> Expiry <input id=aexp type=date value=2026-12-22>
 From <input id=afrom type=date value=2026-12-16> To <input id=ato type=date value=2026-12-22>
 <button id=audit>Check archive</button><button onclick="desk(30)">Manage downloads</button></div></section><section id=counts></section>`
 const panel=$('counts')
 $('audit').onclick=async()=>{
  const s=$('asym').value.trim().toUpperCase(),expiry=$('aexp').value
  panel.textContent='Checking NSE traded contracts…'
  $('audit').disabled=true
  try{
   const {rows,unreadable}=await api('/coverage?'+new URLSearchParams({s,expiry,start:$('afrom').value,end:$('ato').value}))
   if(!panel.isConnected)return
   const gaps=rows.filter(r=>r[3]<375),head=['Session','Strike','Side','Minutes','First','Last','NSE volume','Minute volume sum','Day open','Day high','Day low','Day close','End OI','OI change']
   panel.innerHTML='<h3>'+safeText(s+' · '+expiry)+'</h3>'+pulseCards([['Traded sessions by contract',rows.length],['375 bars',rows.length-gaps.length],['1–374 bars',gaps.filter(r=>r[3]).length],['No bars',gaps.filter(r=>!r[3]).length]])+
   '<p>Daily OHLC and OI come from NSE, even when broker minutes are absent. Volume totals can differ. Short records may include minutes without trades. No local NSE session file (including weekends) · '+safeText(unreadable.join(', ')||'none')+'</p>'
   if(!rows.length)return
   panel.insertAdjacentHTML('beforeend',`<h3>One-minute straddle / strangle · paper test</h3>
   <div class=row><select id=aside><option value=-1>Short</option><option value=1>Long</option></select>
   CE <select id=ace></select> PE <select id=ape></select>
   <input type=time id=aentry value=09:30> to <input type=time id=aexit value=15:15>
   ${field('acost','Fees ₹',0)+field('astop','Stop ₹',0)+field('atarget','Target ₹',0)}
   <button id=atest>Run test</button></div><p>One lot each at minute closes IST. Fees per round trip. Zero disables exits. Skips sessions with gaps before exit. No slippage or margin model.</p><div id=atestout></div>
   <div class=row><select id=afilter><option>All</option><option>Zero bars</option><option>Short records</option><option>375 bars</option></select>
   <button id=acsv>Export under 375 · CSV</button><button id=adaily>Export all · CSV</button> <select id=arAction><option>Minute replay</option><option>5 min OI</option><option>1 min OI</option></select> Select a row</div><div id=contractView></div><div id=alist></div>`)
   for(const kind of ['CE','PE']){
    const sel=$('a'+kind.toLowerCase())
    for(const k of new Set(rows.filter(r=>r[2]===kind&&r[3]).map(r=>r[1]).sort((a,b)=>a-b)))sel.add(new Option(k,k))
    if(sel.length)sel.value=rows.filter(r=>r[2]===kind&&r[3]).sort((a,b)=>b[6]-a[6])[0][1]
   }
   $('adaily').onclick=$('acsv').onclick=e=>{
    const all=e.target.id==='adaily'
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([[head,...(all?rows:gaps)].map(r=>r.join(',')).join('\n')],{type:'text/csv'}))
    a.download=s+'-'+expiry+(all?'-daily.csv':'-review.csv');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
   }
   $('afilter').onchange=()=>{
    const shown=rows.filter(r=>[true,!r[3],r[3]>0&&r[3]<375,r[3]===375][$('afilter').selectedIndex])
    $('alist').innerHTML=dataTable(head,shown)
    $('alist').querySelectorAll('tbody tr').forEach((tr,i)=>{
     const [date,strike,kind,n]=shown[i]
     tr.style.cursor='pointer'
     tr.onclick=async()=>{
      const mode=$('arAction').selectedIndex,view=$('contractView')
      if(!mode){
       if(!n)return view.textContent='No cached price minutes. Choose OI or try the archive download.'
       return desk(30,{symbol:s,expiry,strike,kind,date})
      }
      const frame=mode===1?5:1,box=document.createElement('div')
      view.replaceChildren(box)
      box.textContent='Loading Angel One OI…'
      try{
       const a=await api('/contract-oi?'+new URLSearchParams({s,expiry,date,strike,kind,frame}))
       box.innerHTML='<h3>'+safeText([s,expiry,strike,kind,'·',date,frame+' min OI'].join(' '))+'</h3><p>Angel One · '+a.length+' observations. Changes compare adjacent available samples.</p>'+(a.length>1?chart(a.map(r=>r[1]),true):'')+dataTable(['IST','Open interest','Change'],a.map(([t,v],i)=>[t,num(v),i?num(v-a[i-1][1]):null]))
      }catch{box.textContent='No verified OI samples available for this session.'}
     }
    })
   }
   $('afilter').onchange()
   $('atest').onclick=async e=>{
    const out=$('atestout'),strikes=[$('ace').value,$('ape').value],start=$('aentry').value,end=$('aexit').value
    const params=['aside','acost','astop','atarget'].map(id=>Number($(id).value))
    if(!start||!end||start>=end||strikes.includes('')||params.slice(1).some(n=>n<0||!Number.isFinite(n)))return out.textContent='Check strikes, times and costs.'
    e.target.disabled=true
    let results=[],total=0,skip=0
    for(const date of new Set(rows.map(r=>r[0]))){
     if(!out.isConnected)return
     out.textContent='Checking '+date
     try{
      const legs=await Promise.all(['CE','PE'].map((kind,i)=>{
       const strike=strikes[i]
       if(!rows.some(r=>r[0]===date&&r[1]===+strike&&r[2]===kind&&r[3]))return {}
       return api('/minute-day?'+new URLSearchParams({s,expiry,strike,kind,date}))
      }))
      const result=pairedDay(...legs,start,end,...params)
      if(!result){skip++;continue}
      total+=result[4];results.push([date,...result.slice(0,4),money(result[4])])
     }catch{skip++}
    }
    out.innerHTML=pulseCards([['Net ₹',results.length?money(total):'—'],['Tested',results.length],['Skipped',skip]])+dataTable(['Date','Entry','Exit','IST','Reason','Net ₹'],results)
    e.target.disabled=false
   }
  }catch{panel.textContent='Check the expired contract and date range (up to 93 days).'}
  finally{if(panel.isConnected)$('audit').disabled=false}
 }
 $('audit').click()
}
async function marketHistory(){
 $('body').innerHTML=`<section><h3>NIFTY 50 · trend history</h3><div class=row>
 <select id=trendPeriod><option>63</option><option>252</option><option>756</option><option>1260</option></select> sessions
 <select id=trendState><option>All</option><option>Uptrend</option><option>Mixed</option><option>Downtrend</option></select></div>
 <p>Uptrend when close &gt; SMA 50 &gt; SMA 200. Downtrend uses the reverse. Daily data via Yahoo Finance.</p><div id=trendRows>Loading history…</div></section>
 <section><h3>NSE derivatives · participant positioning</h3><div class=row>
 <input type=date id=flowDate><select id=flowType><option value=oi>Open interest</option><option value=volume>Volume</option></select><button id=flowFetch>Load report</button></div>
 <p>Contracts · net is long minus short within each category.</p><div id=flowRows>Loading…</div></section>`
 stagePanel()
 oiPanel()
 const panel=$('trendRows'),flow=$('flowRows')
 $('flowFetch').onclick=async e=>{
  const date=$('flowDate').value
  e.target.disabled=true
  flow.textContent='Retrieving NSE report…'
  try{
   const d=await api('/participants?s='+date)
   if(!flow.isConnected)return
   const paint=()=>flow.innerHTML='<h3>'+safeText(d.date)+'</h3>'+dataTable(['Participant','Instrument','Long','Short','Net'],d[$('flowType').value].map(r=>[...r.slice(0,2),...r.slice(2).map(num)]))
   $('flowType').onchange=paint;paint()
  }catch{flow.textContent='Report unavailable. Choose another trading day.'}
  finally{e.target.disabled=false}
 }
 $('flowDate').onchange=()=>{$('flowType').onchange=null;flow.textContent='Load the selected date.'}
 api('/desk?s=equity').then(d=>{
  if(flow.isConnected&&!$('flowDate').value){$('flowDate').value=d.date;$('flowFetch').click()}
 }).catch(()=>flow.textContent='Select a trading date.')
 try{
  const d=await api('/regimes')
  if(!panel.isConnected)return
  const render=()=>{
   const rows=d.slice(-val('trendPeriod')),state=$('trendState').value
   const matches=rows.filter(r=>state==='All'||r[4]===state)
   panel.innerHTML=pulseCards(['Uptrend','Mixed','Downtrend'].map(s=>[s,rows.filter(r=>r[4]===s).length]))+chart(rows.map(r=>r[1]),true)+dataTable(['Day','NIFTY','50 SMA','200 SMA','Trend','India VIX','21D %'],matches.reverse().map(r=>r.map(x=>typeof x==='number'?money(x):x)))
  }
  $('trendPeriod').onchange=$('trendState').onchange=render;render()
 }catch{panel.textContent='History unavailable.'}
}
function parseOrbitRule(text,historical){
 const fields={price:1,change:2,delivery:3,volume:4,rv:5,week:6,month:7,quarter:8,rs:9,rsi:10,roe:-1,roce:-2,debt:-3,revenue:-4,profit:-5}
 return text.toLowerCase().trim().split(/\s+and\s+/).map(term=>{
  if(term==='stage 2')return r=>r[13]==='Yes'
  if(['breakout','breakdown'].includes(term))return r=>String(r[11]).toLowerCase()===term
  const m=term.match(/^([a-z]+)\s*(above|below|>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)$/)
  if(!m||!Object.hasOwn(fields,m[1]))throw Error('Unknown condition · '+term)
  const i=fields[m[1]],op=m[2],limit=Number(m[3])
  if(i<0&&historical)throw Error('Annual metrics are available only for the latest scan.')
  return (r,f)=>{
   const n=i<0?f?.[-i]:r[i]
   return Number.isFinite(n)&&({above:n>limit,below:n<limit,'>':n>limit,'<':n<limit,'>=':n>=limit,'<=':n<=limit,'=':n===limit})[op]
  }
 })
}
function ruleScanner(){
 $('body').innerHTML=`<section><h3>Build a screen</h3><p>Join conditions with AND. Use above, below, &gt;=, &lt;= or =.</p>
 <div class=row><input style="flex:1;min-width:260px" id=rules><input type=date id=ruleDay title="Leave empty for latest"><button id=runRules>Scan</button><button id=saveRules>Save locally</button></div>
 <p>Price, change %, delivery %, volume, RV (relative volume), week, month, quarter (%), RS, RSI, breakout, breakdown, stage 2. Latest only · ROE, ROCE, debt (D/E), revenue and profit growth. Missing values excluded for requested metrics.</p>
 <div class=row id=examples></div></section><section id=ruleRows></section>`
 scheduledPanel()
 const out=$('ruleRows'),input=$('rules')
 input.value=localStorage.orbitRule||'RS above 70 and RSI >= 55 and RV above 1'
 for(const example of ['stage 2 and breakout','ROE >= 15 and debt below 1','delivery above 60 and RV above 2']){
  const b=document.createElement('button');b.textContent=example;b.onclick=()=>{input.value=example;$('runRules').click()};$('examples').append(b)
 }
 $('saveRules').onclick=e=>{localStorage.orbitRule=input.value;e.target.textContent='Saved'}
 $('runRules').onclick=async e=>{
  const date=$('ruleDay').value,rule=input.value
  let tests
  try{tests=parseOrbitRule(rule,date)}catch(err){out.textContent=err.message;return}
  e.target.disabled=true;out.textContent='Checking NSE sessions…'
  try{
   const [d,f]=await Promise.all([api('/desk?s=equity'+(date?':'+date:'')),/\b(roe|roce|debt|profit|revenue)\b/i.test(rule)?api('/annual'):{rows:{}}])
   const matches=d.rows.filter(r=>tests.every(t=>t(r,f.rows[r[0]]))).sort((a,b)=>b[9]-a[9])
   out.innerHTML='<h3>'+safeText(d.date+' · '+matches.length+' / '+d.rows.length+' · '+rule)+'</h3>'+dataTable(['Symbol','Close','Change %','Delivery %','Volume','RV','Week %','Month %','Quarter %','RS','RSI','Range','Stage 2','FY','ROE','ROCE','D/E','Revenue %','Profit %'],matches.map(r=>[...r.slice(0,12),r[13],...(f.rows[r[0]]||Array(6).fill(null))].map(v=>typeof v==='number'?money(v):v)))
  }catch{out.textContent='Session unavailable. Clear the date to use the latest close.'}
  finally{e.target.disabled=false}
 }
 $('runRules').click()
}
function orbitStages(rows,benchmark){
 const prefix=[0],ratios=[],events=[]
 let prev
 rows.forEach(([date,,,,close],i)=>{
  prefix.push(prefix[i]+close)
  const mean=(n,lag=0)=>(prefix[i+1-lag]-prefix[i+1-lag-n])/n
  const b=benchmark.get(date)
  if(b)ratios.push(close/b)
  if(i<221)return
  const stage=close>mean(50)&&mean(50)>mean(150)&&mean(150)>mean(200)&&mean(200)>mean(200,22)
  if(prev!==undefined&&prev!==stage){
   const rs=b&&ratios.length>=252?100*(ratios.at(-1)*252/ratios.slice(-252).reduce((a,v)=>a+v,0)-1):null
   const returns=[5,21,63,126,252].map(n=>rows[i+n]?100*(rows[i+n][4]/close-1):null)
   events.push([date,stage?'Entered':'Exited',close,rs,...returns])
  }
  prev=stage
 })
 return events.reverse()
}
function stagePanel(){
 $('body').insertAdjacentHTML('afterbegin',`<section><div class=row><h3>Stage 2 transitions</h3>
 <input id=stageTicker value=RELIANCE aria-label="NSE symbol"><button id=stageRun>Analyse stock</button></div>
 <p>Close above 50, 150 and 200 day averages in descending order, with the 200 day average rising over 22 sessions. RS compares the stock / NIFTY ratio to its 252 common session mean. Forward returns use later closes and exclude costs.</p><div id=stageOutput></div></section>`)
 const out=$('stageOutput')
 $('stageRun').onclick=async e=>{
  const s=$('stageTicker').value.trim().toUpperCase()
  e.target.disabled=true;out.textContent='Loading daily history…'
  try{
   const [a,b]=await Promise.all([s,'NIFTY50'].map(k=>api('/studio?s='+encodeURIComponent(k))))
   const rows=orbitStages(a.rows,new Map(b.rows.map(r=>[r[0],r[4]])))
   out.innerHTML='<h3>'+safeText(s)+' · '+rows.length+' transitions</h3>'+dataTable(['Date','Stage 2','Close','RS %','5D %','21D %','63D %','126D %','252D %'],rows.map(r=>r.map(x=>typeof x==='number'?money(x):x)))
  }catch{out.textContent='Daily series unavailable.'}
  finally{e.target.disabled=false}
 }
}
function sectorTrail(data,benchmark){
 const ref=new Map(benchmark.map(r=>[r[0],r[1]]))
 const aligned=data.filter(r=>ref.get(r[0])>0&&r[1]>0)
 const ratio=aligned.map(r=>r[1]/ref.get(r[0]))
 const trail=[]
 for(let i=63;i<ratio.length;i++){
  const fast=100*(ratio[i]/ratio[i-21]-1),slow=100*(ratio[i]/ratio[i-63]-1)
  const state=slow>=0?(fast>=0?'Leading':'Weakening'):(fast>=0?'Improving':'Lagging')
  trail.push([aligned[i][0],state,+fast.toFixed(2),+slow.toFixed(2)])
 }
 return trail.reverse()
}
function scheduledPanel(){
 $('ruleRows').insertAdjacentHTML('beforebegin',`<section id=scanSchedule><h3>Background scans · latest close</h3>
 <p>Uses the rule above on published daily data while Orbit runs. First run sets the baseline. Changes appear here, including changes from updated fundamentals. No orders or external messages.</p>
 <div class=row><select id=scanEvery><option>15</option><option>30</option><option>60</option><option>240</option></select> minutes
 <input id=scanScope placeholder="Symbols, comma separated · blank for all" style="width:300px">
 <button id=scanAdd>Schedule rule</button><button id=scanCheck>Refresh</button></div>
 <p id=scanErr></p><div id=scanJobs></div></section>`)
 const host=$('scanJobs'),err=$('scanErr')
 let busy=false
 async function refresh(body){
  if(busy||!host.isConnected)return
  busy=true
  try{
   let data
   if(body){
    const res=await fetch('/scans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok)throw Error()
    data=await res.json()
    err.textContent=''
   }else data=await api('/scans')
   if(!host.isConnected)return
   const opened=new Set([...host.querySelectorAll('details[open]')].map(x=>x.id))
   host.innerHTML=''
   for(const [id,j] of Object.entries(data)){
    const el=document.createElement('div')
    el.innerHTML='<h3>'+safeText(j.rule)+'</h3><p>'+safeText(j.symbols.join(', ')||'NSE equities')+' · '+j.minutes+' min · '+(j.active?'Active':'Paused')+' · '+(j.error?'Data unavailable, last results retained':j.last?'Last run '+pulseTime(j.last):'Waiting')+'</p>'
    for(const [action,label] of [['toggle',j.active?'Pause':'Resume'],['now','Run & enable'],['remove','Delete']]){
     const b=document.createElement('button');b.textContent=label
     b.onclick=()=>{if(action!=='remove'||confirm('Delete this schedule and its history?'))refresh({id,action})}
     el.append(b)
    }
    const detail=document.createElement('details')
    detail.id='runs'+id;detail.open=opened.has(detail.id)
    detail.innerHTML='<summary>'+safeText(j.date||'Pending')+' · '+(j.matches||[]).length+' matches · view changes</summary><p>'+safeText(j.matches?.join(', '))+'</p>'+dataTable(['Checked','Close','Entered','Exited'],j.events.map(x=>[pulseTime(x.ts),x.date,x.entered.join(', '),x.exited.join(', ')]))
    el.append(detail);host.append(el)
   }
   if(!host.children.length)host.textContent='No scheduled rules.'
  }catch{err.textContent='Check server, rule and symbols. Maximum 12 schedules and 200 symbols each.'}
  finally{busy=false}
 }
 $('scanAdd').onclick=()=>{
  if($('ruleDay').value){err.textContent='Clear the historical date to schedule latest-close scans.';return}
  refresh({action:'create',minutes:val('scanEvery'),rule:$('rules').value,symbols:$('scanScope').value.toUpperCase().split(/[,\s]+/).filter(Boolean)})
 }
 $('scanCheck').onclick=()=>refresh()
 refresh()
 const timer=setInterval(()=>{if(!host.isConnected)clearInterval(timer);else refresh()},15000)
}
function oiPanel(){
 $('body').insertAdjacentHTML('afterbegin',`<section><h3>Continuous options OI · NSE daily close</h3>
 <div class=row><input id=oiSymbol value=NIFTY aria-label="Underlying"><select id=oiExpiry><option value="">All expiries</option><option value=front>Nearest expiry</option></select>
 <button id=oiLoad>Load history</button><select id=oiMetric><option value=2>Call OI</option><option value=3>Put OI</option><option value=6>Put / call</option></select></div>
 <p>All strikes. Nearest expiry rolls without adjustment. Changes are exchange-reported for that day's contracts. No intraday samples or forward filling.</p><div id=oiOutput></div></section>`)
 const out=$('oiOutput'),sel=$('oiExpiry'),input=$('oiSymbol')
 let previous=''
 async function load(){
  const s=input.value.trim().toUpperCase(),expiry=s===previous?sel.value:''
  out.textContent='Reading exchange reports…'
  const btn=$('oiLoad')
  btn.disabled=sel.disabled=true
  try{
   const d=await api('/oi-history?'+new URLSearchParams({s,expiry}))
   if(!out.isConnected)return
   previous=s
   sel.length=2
   for(const date of d.expiries)sel.add(new Option(date,date))
   sel.value=expiry
   const draw=()=>{
    const rows=d.rows,metric=val('oiMetric'),values=rows.map(r=>r[metric])
    if(!rows.length){out.textContent='No archived sessions for this selection.';return}
    out.innerHTML=pulseCards([['Symbol',s],['Reports',rows.length],['Latest',rows.at(-1)[0]],['Latest PCR',rows.at(-1)[6]]])+
    '<p>Weekdays without underlying reports inside the archive, including holidays · '+safeText(d.gaps.join(', ')||'none')+'</p>'+
    (values.length>1&&values.every(Number.isFinite)?'<div style="max-width:780px">'+chart(values,true)+'</div>':'')+
    dataTable(['Date','Expiry','Call OI','Put OI','Call change','Put change','PCR'],rows.slice().reverse().map(r=>r.map(x=>typeof x==='number'?num(x):x)))
   }
   $('oiMetric').onchange=draw;draw()
  }catch{out.textContent='OI history unavailable.'}
  finally{btn.disabled=sel.disabled=false}
 }
 sel.onchange=$('oiLoad').onclick=load
 load()
}
