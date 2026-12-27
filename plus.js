function pairedSession(date,expiry,scope,weekday){
 return (scope==='all'||(scope==='expiry'?date===expiry:date!==expiry))&&
  (weekday===''||new Date(date+'T00:00:00Z').getUTCDay()===Number(weekday))
}
function pairedDay(call,put,start,end,side,fees,stop,target,report=()=>{},slip=0,lock=0,floor=0,path=[]){
 if(!call.rows?.length||!put.rows?.length){
  report('No session bars',[!call.rows?.length?'CE':'',!put.rows?.length?'PE':''].filter(Boolean).join(' + '),start)
  return
 }
 if(!call.lot||call.lot!==put.lot){report('Lot mismatch','CE + PE',start);return}
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
 const legs=[call,put].map(d=>new Map(d.rows.map(r=>[minutes(r[0].slice(-5)),r[4]])))
 let entry,armed=false
 for(let t=minutes(start);t<=minutes(end);t++){
  const premium=legs[0].get(t)+legs[1].get(t)
  if(!Number.isFinite(premium)){
   const missing=legs.flatMap((leg,i)=>Number.isFinite(leg.get(t))?[]:[i?'PE':'CE'])
   report('Missing minute',missing.join(' + '),String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0'))
   return
  }
  if(entry===undefined){entry=premium;continue}
  const pnl=Math.round(((premium-entry)*side*call.lot-fees-4*slip*call.lot)*100)/100
  if(lock>0&&pnl>=lock)armed=true
  const reason=armed&&pnl<=floor?'Profit lock':stop&&pnl<=-stop?'Stop':target&&pnl>=target?'Target':t===minutes(end)?'Time':''
  path.push([String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0'),pnl,armed,reason])
  if(reason)return [money(entry),money(premium),Math.floor(t/60)+':'+String(t%60).padStart(2,'0'),reason,pnl]
 }
}
function pairPath(out,paths,floor){
 if(!paths.size)return
 const pane=document.createElement('section')
 pane.innerHTML='<div class=row><h3>Minute P&amp;L</h3><select aria-label="Inspect trading session"></select><button>Export minutes</button></div><div class=equityPlot></div><input type=range aria-label="Inspect minute" min=0 style="width:100%"><strong></strong><p></p>'
 out.append(pane)
 const pick=pane.querySelector('select'),slider=pane.querySelector('input')
 for(const date of paths.keys())pick.add(new Option(date,date))
 pick.onchange=()=>{
  const data=paths.get(pick.value),values=data.map(r=>r[1]),first=data.findIndex(r=>r[2])
  const lo=Math.min(0,...values),hi=Math.max(0,...values)
  const x=i=>12+576*i/Math.max(1,data.length-1),y=v=>158-140*(v-lo)/(hi-lo||1)
  const line=(v,i,color)=>'<line x1="'+x(i)+'" x2="588" y1="'+y(v)+'" y2="'+y(v)+'" stroke="'+color+'" stroke-dasharray="5 4"/>'
  pane.querySelector('.equityPlot').innerHTML='<svg viewBox="0 0 600 175" style="width:100%" role="img" aria-label="Net profit by minute">'+line(0,0,'#899ab0')+(first<0?'':line(floor,first,'#e8a03e'))+'<polyline stroke="#19ae9a" stroke-width="2" fill="none" points="'+values.map((v,i)=>x(i)+','+y(v)).join(' ')+'"/><circle r="5" fill="#e8a03e"/></svg>'
  slider.max=String(data.length-1)
  slider.value=slider.max
  slider.oninput=()=>{
   const i=+slider.value,[time,pnl,on,reason]=data[i],dot=pane.querySelector('circle')
   dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(pnl))
   pane.querySelector('strong').textContent=time+' IST · ₹'+money(pnl)+(on?' · Lock active':'')+(reason?' · '+reason:'')
  }
  slider.oninput()
  pane.querySelector('p').textContent='Peak ₹'+money(Math.max(...values))+' · Low ₹'+money(Math.min(...values))+(first<0?'':' · Lock activated at '+data[first][0]+' IST · Amber line ₹'+money(floor))
  pane.querySelector('button').onclick=()=>wideCSV('orbit-pnl-'+pick.value,['Date','IST','Net INR','Lock active','Exit'],data.map(r=>[pick.value,...r]))
 }
 pick.onchange()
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
   const gaps=rows.filter(r=>r[3]<375),head=['Session','Strike','Side','Minutes','First','Last','NSE volume','Minute volume sum','Day open','Day high','Day low','Day close','End OI','OI change','NSE trades','Min idle minutes','Max extra traded minutes']
   panel.innerHTML='<h3>'+safeText(s+' · '+expiry)+'</h3>'+pulseCards([['Traded sessions by contract',rows.length],['375 bars',rows.length-gaps.length],['1–374 bars',gaps.filter(r=>r[3]).length],['No bars',gaps.filter(r=>!r[3]).length]])+
   '<p>Daily OHLC and OI come from NSE. Each traded minute needs at least one execution. Bounds assume a 375-minute session and one or more trades per recorded bar. The maximum is an estimate, not a count of missing trades. Volume totals can differ. Short records may include minutes without trades. No local NSE session file (including weekends) · '+safeText(unreadable.join(', ')||'none')+'</p>'
   if(!rows.length)return
   panel.insertAdjacentHTML('beforeend',`<h3>One-minute straddle / strangle · paper test</h3>
   <div class=row><select id=aside><option value=-1>Short</option><option value=1>Long</option></select>
   CE <select id=ace></select> PE <select id=ape></select>
   <input type=time id=aentry value=09:30> to <input type=time id=aexit value=15:15>
   ${field('acost','Fees ₹',0)+field('astop','Stop ₹',0)+field('atarget','Target ₹',0)}
   </div><div class=row>
   <select id=pairScope aria-label="Session type"><option value=all>All sessions</option><option value=expiry>Expiry only</option><option value=other>Exclude expiry</option></select>
   <select id=pairWeek aria-label="Trading weekday"><option value="">All weekdays</option><option value=1>Monday</option><option value=2>Tuesday</option><option value=3>Wednesday</option><option value=4>Thursday</option><option value=5>Friday</option></select>
   <label>Slippage per fill (points) <input id=pairSlip type=number min=0 step=0.05 value=0 style="width:85px"></label>
   </div><div class=row><label>Activate lock at ₹ <input type=number min=0 id=pairLock value=0 style="width:95px"></label><label>Exit below or at ₹ <input type=number min=0 id=pairFloor value=0 style="width:95px"></label>
   <button id=atest>Run test</button></div>
   <p>Zero activation disables profit lock. Once active, the pair exits at the first minute close at or below the floor. Actual profit can be lower.</p>
   <small>Four fills per pair. Stops and targets use net P&amp;L after round-trip fees and slippage. Enter your own costs. Zero assumes no cost.</small>
   <details><summary>Supplement missing test minutes · licensed CSV</summary>
   <p>Use Minute replay library format. Existing broker bars take priority. CSV prices checked against daily NSE range. Verify lot size independently for absent sessions. Applies to this test panel only. Rechecking the archive clears the import.</p>
   <input type=file multiple accept=".csv" id=suppCsv><button id=suppClear>Clear CSV</button><p id=suppInfo></p></details><p>One lot each at minute closes IST. Fees per round trip. Zero disables exits. Skips sessions with gaps before exit. No slippage or margin model.</p><div id=atestout></div>
   <div class=row><select id=afilter><option>All</option><option>Zero bars</option><option>Short records</option><option>375 bars</option><option>Under 375 trades</option><option>Volume mismatch</option></select>
   <button id=acsv>Export under 375 · CSV</button><button id=adaily>Export all · CSV</button> <select id=arAction><option>Minute replay</option><option>5 min OI</option><option>1 min OI</option></select> Select a row</div><div id=contractView></div><div id=alist></div>`)
   for(const kind of ['CE','PE']){
    const sel=$('a'+kind.toLowerCase())
    for(const k of new Set(rows.filter(r=>r[2]===kind).map(r=>r[1]).sort((a,b)=>a-b)))sel.add(new Option(k,k))
    if(sel.length)sel.value=rows.filter(r=>r[2]===kind).sort((a,b)=>b[6]-a[6])[0][1]
   }
   $('adaily').onclick=$('acsv').onclick=e=>{
    const all=e.target.id==='adaily'
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([[head,...(all?rows:gaps)].map(r=>r.join(',')).join('\n')],{type:'text/csv'}))
    a.download=s+'-'+expiry+(all?'-daily.csv':'-review.csv');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
   }
   const filter=$('afilter')
   filter.add(new Option('Partial · below execution limit'))
   filter.add(new Option('Partial · at execution limit'))
   const map=document.createElement('section')
   $('alist').before(map)
   map.innerHTML='<div class=row><h3>Strike coverage</h3><input placeholder="Find strike" aria-label="Find strike" inputmode="decimal" style="width:115px"><select aria-label="Option side"><option>Both</option><option>CE</option><option>PE</option></select><button>Export selection</button></div><p role=status></p><div style="max-height:310px;overflow:auto"></div><p>Recorded minutes per session · Teal = 375, amber = short, red = absent. Select a cell to open the chosen replay or OI view. Dashes are outside the selection.</p>'
   const search=map.querySelector('input'),side=map.querySelector('select')
   $('afilter').onchange=()=>{
    const selected=$('coverageCards')?.dataset.day
    const shown=archiveSelection(rows,selected,search.value.trim(),side.value,filter.selectedIndex)
    map.querySelector('button').onclick=()=>wideCSV('orbit-selected-sessions',head,shown)
    map.querySelector('button').disabled=!shown.length
    map.querySelector('p').textContent=shown.length+' contract sessions · '+shown.filter(r=>r[3]>0&&r[3]<375).length+' short · '+shown.filter(r=>r[3]===0).length+' absent'
    const grid=map.querySelector('div:last-of-type')
    grid.innerHTML=archiveGrid(shown)
    grid.onclick=e=>{
     const cell=e.target.closest('button[data-index]')
     if(cell)$('alist').querySelectorAll('tbody tr')[+cell.dataset.index]?.click()
    }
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
   search.oninput=side.onchange=filter.onchange
   $('afilter').onchange()
   let imported=new Map()
   multiPanel(panel,s,expiry,rows,()=>imported)
   recoveryPanel(panel,rows)
   practiceDesk(panel,s,expiry,rows,()=>imported)
   const match=$('useLibrary'),msg=$('libMatch')
   match.onclick=async(event)=>{
    const ticks=event?.target?.id==='tickApply'
    match.disabled=true
    let added=0,rejected=0
    const next=new Map()
    try{
     const items=ticks?readMinuteBundle(await fetch('/tick-supplement').then(r=>{if(!r.ok)throw Error();return r.text()})):await libraryDays(s,expiry)
     for(const item of items){
      if(!panel.isConnected||!match.isConnected)return
      const ref=rows.find(r=>r[0]===item.date&&r[1]===item.strike&&r[2]===item.type)
      if(!ref||!ref[3]||ref[3]===375)continue
      msg.textContent='Checking '+item.date+' '+item.strike+' '+item.type
      try{
       const broker=await api('/minute-day?'+new URLSearchParams({s,expiry,date:item.date,strike:item.strike,kind:item.type}))
       const candidate=verifiedSupplement(item,ref,broker)
       if(candidate){next.set(item.id,candidate);added+=candidate.rows.length}
      }catch{rejected++}
     }
     if(added){imported=next;info.textContent=(ticks?'Kaggle tick supplement':'Saved library')+' active for both tests';importField.value=''}
     msg.textContent=items.length+(ticks?' tick sessions | ':' library sessions | ')+added+' additional test minutes | '+rejected+' rejected. Broker archive unchanged.'
    }catch{msg.textContent='Unable to read the saved library.'}
    finally{match.disabled=false}
   }
   const importField=$('suppCsv'),info=$('suppInfo')
   $('suppClear').onclick=()=>{imported=new Map();info.textContent='Broker only';msg.textContent='';importField.value=''}
   importField.onchange=async()=>{
    const next=new Map(),files=[...importField.files]
    imported=new Map()
    try{
     if(files.reduce((n,f)=>n+f.size,0)>25*1024*1024)throw Error('Limit 25 MB per selection')
     for(const file of files){
      for(const item of readMinuteBundle(await file.text())){
       if(item.symbol!==s||item.expiry!==expiry)continue
       const ref=rows.find(r=>r[0]===item.date&&r[1]===item.strike&&r[2]===item.type)
       if(!ref)continue
       if(next.has(item.id))throw Error('Duplicate session across files')
       supplementDay({},item,ref)
       next.set(item.id,item)
      }
     }
     imported=next;info.textContent=next.size+' matching CSV sessions available to the paired test.'
    }catch(err){info.textContent=err.message+' · using broker only'}
   }
   $('atest').onclick=async e=>{
    const source=imported
    const out=$('atestout'),strikes=[$('ace').value,$('ape').value],start=$('aentry').value,end=$('aexit').value
    const params=['aside','acost','astop','atarget'].map(id=>Number($(id).value))
    const slip=$('pairSlip').valueAsNumber,scope=$('pairScope').value,weekday=$('pairWeek').value
    if(!Number.isFinite(slip)||slip<0)return out.textContent='Enter a non-negative slippage value.'
    const dates=[...new Set(rows.map(r=>r[0]))].filter(date=>pairedSession(date,expiry,scope,weekday)).sort()
    if(!dates.length)return out.textContent='No archived sessions match these filters.'
    const daily=[],costs=[],paths=new Map()
    const lock=$('pairLock').valueAsNumber,floor=$('pairFloor').valueAsNumber
    if(![lock,floor].every(v=>Number.isFinite(v)&&v>=0)||(lock?floor>=lock:floor!==0))return out.textContent='Use a non-negative floor below activation, or set both values to zero.'
    if(!start||!end||start>=end||strikes.includes('')||params.slice(1).some(n=>n<0||!Number.isFinite(n)))return out.textContent='Check strikes, times and costs.'
    e.target.disabled=true
    let results=[],total=0,skip=0
    const skipped=[]
    for(const date of dates){
     if(!out.isConnected)return
     out.textContent='Checking '+date
     try{
      const legs=await Promise.all(['CE','PE'].map(async(kind,i)=>{
       const strike=strikes[i]
       const ref=rows.find(r=>r[0]===date&&r[1]===+strike&&r[2]===kind)
       if(!ref)return {}
       const item=source.get([s,expiry,strike,kind,date].join('|'))
       const broker=ref[3]?await api('/minute-day?'+new URLSearchParams({s,expiry,strike,kind,date})):{}
       if(ref[3]&&!broker.rows)throw Error('Broker data unavailable')
       return supplementDay(broker,item,ref)
      }))
      const path=[]
      const result=pairedDay(...legs,start,end,...params,(reason,leg,time)=>skipped.push([date,leg,time,reason]),slip,lock,floor,path)
      if(!result){skip++;continue}
      paths.set(date,path)
      daily.push([date,1,result[4]])
      costs.push(4*slip*legs[0].lot+params[1])
      total+=result[4];results.push([date,...result.slice(0,4),money(result[4]),legs.reduce((n,l)=>n+(l.added||0),0)])
     }catch(err){
      skip++
      const known=['Broker data unavailable','Lot mismatch','Session mismatch','CSV outside NSE daily range','Execution count exceeded','Volume exceeds NSE total']
      skipped.push([date,'—','—',known.includes(err.message)?err.message:'Data request or validation failed'])
     }
    }
    out.innerHTML=pulseCards([['Net ₹',results.length?money(total):'—'],['Tested',results.length],['Skipped',skip]])+dataTable(['Date','Entry','Exit','IST','Reason','Net ₹','CSV bars added to day'],results)
    const summary=document.createElement('div')
    summary.innerHTML=pulseCards([['Win rate',daily.length?(100*daily.filter(r=>r[2]>0).length/daily.length).toFixed(1)+'%':'—'],['Total costs ₹',money(costs.reduce((a,b)=>a+b,0))],['Test coverage',daily.length+' / '+dates.length]])
    const config=document.createElement('p')
    config.textContent=(params[0]<0?'Short':'Long')+' · '+strikes[0]+' CE + '+strikes[1]+' PE · '+start+'–'+end+' IST · ₹'+params[1]+' fees per pair · '+slip+' points per fill'
    if(lock)config.textContent+=' · Activate ₹'+lock+' · Floor ₹'+floor
    summary.prepend(config)
    out.prepend(summary)
    pairPath(out,paths,floor)
    const performance=document.createElement('div')
    out.append(performance)
    performancePanel(performance,daily,expiry)
    const review=document.createElement('section')
    const columns=['Session','CE strike','PE strike','Status','Leg','IST','Reason','Net INR']
    const audit=[...results.map(r=>[r[0],...strikes,'Tested','CE + PE',r[3],r[4],r[5]]),...skipped.map(([date,leg,time,reason])=>[date,...strikes,'Skipped',leg,time,reason,''])].sort((a,b)=>a[0].localeCompare(b[0]))
    review.innerHTML='<div class=row><h3>Backtest review</h3><select aria-label="Backtest status"><option>All sessions</option><option>Skipped</option><option>Tested</option></select><button>Export review CSV</button></div><p>Skipped sessions are excluded from net P&amp;L. The first missing minute is shown in IST. Gaps may reflect no trades.</p><div style="overflow:auto;max-height:320px"></div>'
    out.append(review)
    const choice=review.querySelector('select'),download=review.querySelector('button')
    choice.onchange=()=>{
     const list=audit.filter(r=>!choice.selectedIndex||r[3]===choice.value)
     review.lastElementChild.innerHTML=list.length?dataTable(columns,list):'No matching sessions.'
     download.disabled=!list.length
     download.onclick=()=>wideCSV('orbit-backtest-'+s+'-'+expiry,columns,list)
    }
    choice.onchange()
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
 studyPanel()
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
function studyPanel(){
 $('ruleRows').insertAdjacentHTML('beforebegin',`<section><h3>Signal history · NSE equity</h3>
 <div class=row><select id=studyMode><option value=rule>Backtest rule above</option><option value=entry>Stage 2 entries</option><option value=candle>Stage 2 + candle</option><option value=up>RSI crosses up</option><option value=down>RSI crosses down</option></select>
 ${field('studyThreshold','RSI level',30)} ${field('studyN','Sessions (1–60)',21)}
 Hold <select id=studyHold><option>1</option><option selected>5</option><option>10</option><option>21</option></select> sessions
 ${field('studyCost','Round trip bps',20)}<button id=studyRun>Run study</button></div>
 <p>Use the date above for the final signal day within the last 65 cached sessions. Later prices are used only for outcomes. Technical rules only. Entry at next open, exit at holding period close. Signals can overlap. Unadjusted prices. High and low are reference levels, not simulated orders.</p>
 <div id=studyOut></div></section>`)
 $('studyRun').onclick=async e=>{
  const out=$('studyOut'),btn=e.target
  const d={rule:$('rules').value,mode:$('studyMode').value,end:$('ruleDay').value,sessions:val('studyN'),hold:val('studyHold'),threshold:val('studyThreshold'),cost:val('studyCost')}
  btn.disabled=true
  out.textContent='Computing signals from cached daily closes. First run can take several minutes…'
  try{
   if(d.mode==='rule')parseOrbitRule(d.rule,true)
   const r=await fetch('/study',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})
   if(!r.ok)throw Error('Check the rule, session range, costs and date.')
   const a=await r.json()
   out.innerHTML='<h3>'+safeText(d.mode==='rule'?d.rule:({up:'RSI up '+d.threshold,down:'RSI down '+d.threshold,entry:'Stage 2 entries',candle:'Stage 2 + candle'})[d.mode])+' · '+d.hold+' sessions · '+d.cost+' bps</h3>'+pulseCards([['Signals',a.signals],['Completed',a.completed],['Missing / pending',a.skipped],['Mean net %',a.mean],['Win %',a.win]])+
   '<details><summary>Daily results</summary>'+dataTable(['Signal date','Hits','Completed','Mean net %'],a.days)+'</details><p>Latest '+a.rows.length+' signals · returns are per observation, not portfolio returns.</p>'+
   dataTable(['Signal date','Symbol','Close','Candle','Stage 2','RS','Prior RSI','RSI','High','Low','Entry','Exit','Net %'],a.rows)
  }catch(err){out.textContent=err.message}
  finally{btn.disabled=false}
 }
}
function weightedPair(a,b){
 function values(rows){
  let date='',sum=0,vol=0
  const m=new Map()
  for(const [ts,,h,l,c,v] of rows){
   if(ts.slice(0,10)!==date){date=ts.slice(0,10);sum=vol=0}
   if([h,l,c,v].every(Number.isFinite)&&v>0){sum+=v*(h+l+c)/3;vol+=v}
   if(vol)m.set(ts,sum/vol)
  }
  return m
 }
 const left=values(a),right=values(b)
 return combinedBars(a,b).map(([t,c])=>[t,c,left.has(t)&&right.has(t)?left.get(t)+right.get(t):null])
}
function premiumPlot(a,b){
 const data=weightedPair(a,b),dates=[...new Set(data.map(r=>r[0].slice(0,10)))].reverse()
 if(!dates.length)return '<p>No paired closes.</p>'
 return dates.map((d,i)=>{
  const rows=data.filter(r=>r[0].startsWith(d))
  const values=rows.flatMap(r=>r.slice(1)).filter(Number.isFinite),min=Math.min(...values),max=Math.max(...values)
  function line(k,color){
   let last=-2
   const path=rows.map(([ts,...r])=>{
    if(r[k]==null)return ''
    const t=Number(ts.slice(11,13))*60+Number(ts.slice(14,16))-555
    const cmd=t===last+5?'L':'M'
    last=t
    return cmd+(t*1.8)+' '+(155-140*(r[k]-min)/(max-min||1))
   }).join(' ')
   return '<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="2"/>'
  }
  return '<details '+(!i?'open':'')+'><summary>'+safeText(d)+' · '+rows.length+' pairs · ₹'+money(rows.at(-1)[1])+'</summary><p><b style="color:#00a57c">Premium</b> / <b style="color:#d68719">VWAP estimate</b> · sum of each leg’s volume-weighted typical bar price, reset daily. Gaps left blank.</p><svg viewBox="0 0 740 180">'+line(0,'#00a57c')+line(1,'#d68719')+'<g fill="currentColor" font-size="12"><text x="677" y="18">'+money(max)+'</text><text x="677" y="155">'+money(min)+'</text><text x="0" y="174">09:15</text><text x="630" y="174">15:25</text></g></svg>'+dataTable(['IST','Combined','Est. VWAP'],rows.map(([t,c,v])=>[t.slice(-5),money(c),money(v)]))+'</details>'
 }).join('')
}
function minuteWindows(rows){
 const observed=new Set(rows.map(r=>r[0].slice(-5)))
 const stamp=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
 const gaps=[]
 let start=null
 for(let t=555;t<=930;t++){
  if(t<930&&!observed.has(stamp(t))){
   if(start===null)start=t
  }else if(start!==null){
   gaps.push([stamp(start),stamp(t-1),t-start])
   start=null
  }
 }
 return gaps
}
function replayCandles(rows){
 const min=Math.min(...rows.map(r=>r[3])),max=Math.max(...rows.map(r=>r[2]))
 const y=p=>12+156*(max-p)/(max-min||1)
 let svg='<svg viewBox="0 0 840 200" role="img" aria-label="Minute candles, IST. Missing minutes blank.">'
 for(const [ts,o,h,l,c] of rows){
  const t=ts.slice(-5),x=4+2*(Number(t.slice(0,2))*60+Number(t.slice(3))-555)
  const color=c>=o?'#00a57c':'#e64b66'
  svg+='<g stroke="'+color+'"><title>'+safeText(t+' O '+o+' H '+h+' L '+l+' C '+c)+'</title><path d="M'+x+' '+y(h)+'V'+y(l)+'"/><path stroke-width="1.75" stroke-linecap="round" d="M'+x+' '+y(o)+'V'+y(c)+'"/></g>'
 }
 return svg+'<g fill="currentColor" font-size="13"><text x="760" y="16">'+money(max)+'</text><text x="760" y="168">'+money(min)+'</text><text x="3" y="191">09:15</text><text x="350" y="191">12:15</text><text x="710" y="191">15:29</text></g></svg>'
}
function supplementDay(broker,item,reference){
 if(!item)return broker
 if(broker.lot&&broker.lot!==item.lot)throw Error('Lot mismatch')
 if(item.date!==reference[0]||item.strike!==reference[1]||item.type!==reference[2])throw Error('Session mismatch')
 const byTime=new Map((broker.rows||[]).map(x=>[x[0],x]))
 let added=0
 for(const bar of item.rows){
  if(byTime.has(bar[0]))continue
  if(bar[2]>reference[9]+0.011||bar[3]<reference[10]-0.011)throw Error('CSV outside NSE daily range')
  byTime.set(bar[0],bar);added++
 }
 const merged=[...byTime.values()].sort((a,b)=>a[0].localeCompare(b[0]))
 if(added&&Number.isFinite(reference[14])&&merged.length>reference[14])throw Error('Execution count exceeded')
 if(added&&Number.isFinite(reference[6])&&merged.reduce((n,r)=>n+Number(r[5]),0)>reference[6])throw Error('Volume exceeds NSE total')
 return {lot:item.lot,rows:merged,added}
}

function pickContract(leg,quotes){
 const choices=quotes.filter(q=>q[1]===leg.kind)
 let target=leg.value,col=0
 if(leg.mode==='Premium')col=2
 if(leg.mode==='ATM offset'){
  const puts=new Map(quotes.filter(q=>q[1]==='PE').map(q=>[q[0],q[2]]))
  const pairs=quotes.filter(q=>q[1]==='CE'&&puts.has(q[0]))
  const diff=q=>Math.abs(q[2]-puts.get(q[0]))
  pairs.sort((a,b)=>diff(a)-diff(b)||a[0]-b[0])
  if(!pairs.length)throw Error('No matching ATM pair')
  target+=pairs[0][0]
 }
 choices.sort((a,b)=>Math.abs(a[col]-target)-Math.abs(b[col]-target)||a[0]-b[0])
 if(!choices.length||(col===0&&choices[0][0]!==target))throw Error('Missing entry quote for '+leg.kind)
 return choices[0][0]
}

function simulateLeg(leg,data,start,end,fee,slipBps=0){
 if(!Number.isFinite(slipBps)||slipBps<0||slipBps>=10000)throw Error('Invalid slippage')
 const prices=new Map(data.rows.map(r=>[r[0].slice(-5),r[4]]))
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
 const trades=[],size=data.lot*leg.lots*leg.side
 if(!Number.isFinite(size)||!size)throw Error('Invalid lot size')
 let entry,opened
 for(let m=minutes(start);m<=minutes(end);m++){
  const t=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
  const price=prices.get(t)
  if(!(price>0))throw Error(leg.kind+' '+leg.strike+' gap at '+t)
  if(entry===undefined){entry=price;opened=t;continue}
  const gross=(price-entry)*size
  const reason=leg.stop&&gross<=-leg.stop?'Stop':leg.target&&gross>=leg.target?'Target':t===end?'Time':''
  if(!reason)continue
  const slippage=Math.round((entry+price)*Math.abs(size)*slipBps/100)/100
  trades.push([leg.kind,leg.strike,size,opened,entry,t,price,reason,fee,slippage,Math.round((gross-fee-slippage)*100)/100])
  if(trades.length>leg.retries||m+1>=minutes(end))break
  entry=undefined
 }
 return trades
}

function multiPanel(panel,s,expiry,rows,imported){
 const section=document.createElement('section')
 panel.prepend(section)
 section.innerHTML=`<h2>Multi-leg options · minute backtest</h2>
 <p id=retryProgress></p>
 <p>Uses the session times and supplemental CSV below. ATM is the strike with the smallest call–put price difference at entry. Offset in strike points. Premium selects the closest available entry close. A missing minute during a position skips the entire day.</p>
 <div class=row id=tradeDays></div><div id=legRows></div>
 <div class=row><button id=moreLeg>Add leg</button><label>Round-trip charges ₹ per leg <input type=number min=0 id=legFee value=0></label><label>Slippage per side (bps) <input type=number min=0 max=9999 id=legSlip value=0></label><button id=runLegs>Test strategy</button></div>
 <p>Stop and target use gross rupees per leg. Zero disables them. Re-entry uses the next minute close at the same strike. Slippage is charged against entry and exit premium on every round trip. 10 bps = 0.1% per side. Trigger prices use observed closes. No margin model. Paper simulation only.</p><div id=multiOut></div>`
 const progress=$('retryProgress')
 async function refresh(){
  if(!progress.isConnected)return
  try{
   const d=await api('/retry-status')
   if(!d.total)return
   progress.textContent='NIFTY 22 Dec 2026 retry · '+d.status+' · '+d.checked+'/'+d.total+' checked · '+d.added+' bars added · '+d.errors+' errors · '+d.updated
   if(d.status==='Running'&&progress.isConnected)setTimeout(refresh,30000)
  }catch{progress.textContent='Retry status unavailable'}
 }
 refresh()
 const days=$('tradeDays'),list=$('legRows'),run=$('runLegs'),out=$('multiOut')
 for(const day of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])days.insertAdjacentHTML('beforeend','<label><input type=checkbox checked>'+day+'</label>')
 function add(kind){
  if(list.children.length>=4)return
  const row=document.createElement('div')
  row.className='row'
  row.innerHTML=`<select aria-label="Direction"><option value="-1">Sell</option><option value="1">Buy</option></select><select aria-label="Option"><option>CE</option><option>PE</option></select>
  <select aria-label="Selection"><option>ATM offset</option><option>Premium</option><option>Strike</option></select>
  ${['Value','Lots','Stop ₹','Target ₹','Re-entries'].map((label,i)=>'<label>'+label+' <input style="width:75px" type=number value='+Number(i===1)+'></label>').join('')}<button>Remove</button>`
  row.querySelectorAll('select')[1].value=kind
  row.querySelector('button').onclick=()=>row.remove()
  list.append(row)
 }
 add('CE');add('PE')
 $('moreLeg').onclick=()=>add('CE')
 run.onclick=async()=>{
  const source=imported(),start=$('aentry').value,end=$('aexit').value,fee=+$('legFee').value,slip=+$('legSlip').value
  const legs=Array.from(list.children,row=>{
   const [side,kind,mode,value,lots,stop,target,retries]=Array.from(row.querySelectorAll('select,input'),x=>x.value)
   return {side:+side,kind,mode,value:+value,lots:+lots,stop:+stop,target:+target,retries:+retries}
  })
  const active=Array.from(days.querySelectorAll('input'),x=>x.checked)
  if(!Number.isFinite(slip)||slip<0||slip>=10000||!legs.length||!active.some(Boolean)||!start||!end||start<'09:15'||start>=end||end>'15:29'||fee<0||!Number.isFinite(fee)||legs.some(l=>!Number.isSafeInteger(l.lots)||l.lots<1||!Number.isInteger(l.retries)||l.retries<0||l.retries>20||l.stop<0||l.target<0||!Number.isFinite(l.value)||l.mode!=='ATM offset'&&l.value<=0))return out.textContent='Check times, weekdays, leg values and charges. Use 0–20 re-entries.'
  run.disabled=true
  const trades=[],skips=[],daily=[]
  for(const date of [...new Set(rows.map(r=>r[0]))].sort()){
   if(!out.isConnected)return
   if(!active[new Date(date+'T00:00:00Z').getUTCDay()])continue
   out.textContent='Testing '+date
   try{
    const quotes=await api('/entry-quotes?'+new URLSearchParams({s,expiry,date,clock:start}))
    for(const item of source.values()){
     if(item.date!==date||quotes.some(q=>q[0]===item.strike&&q[1]===item.type))continue
     const bar=item.rows.find(r=>r[0].slice(-5)===start)
     if(bar)quotes.push([item.strike,item.type,bar[4]])
    }
    const day=[]
    for(const [index,leg] of legs.entries()){
     const kind=leg.kind,strike=pickContract(leg,quotes)
     const ref=rows.find(r=>r[0]===date&&r[1]===strike&&r[2]===kind)
     if(!ref)throw Error('Missing NSE reference')
     const item=source.get([s,expiry,strike,kind,date].join('|'))
     const broker=ref[3]?await api('/minute-day?'+new URLSearchParams({s,expiry,strike,kind,date})):{}
     const data=supplementDay(broker,item,ref)
     for(const trade of simulateLeg({...leg,strike},data,start,end,fee,slip))day.push([date,index+1,...trade])
    }
    trades.push(...day)
    daily.push([date,day.length,Math.round(day.reduce((a,t)=>a+t.at(-1),0)*100)/100])
   }catch(e){skips.push([date,e.message||'Data unavailable'])}
  }
  run.disabled=false
  const nets=daily.map(r=>r[2]),head=['Day','Leg','Type','Strike','Signed qty','In IST','Entry','Out IST','Exit','Reason','Charges','Slippage','Net ₹']
  out.innerHTML=pulseCards([['Net ₹',nets.length?money(nets.reduce((a,b)=>a+b,0)):'—'],['Winning days',nets.length?(100*nets.filter(v=>v>0).length/nets.length).toFixed(1)+'%':'—'],['Worst day ₹',nets.length?money(Math.min(...nets)):'—'],['Skipped',skips.length]])+dataTable(['Day','Trades','Net ₹'],daily)+(skips.length?dataTable(['Skipped day','Reason'],skips):'')+'<button>Export trades</button>'+dataTable(head,trades)
  out.querySelector('button').onclick=()=>wideCSV('orbit-trades',head,trades)
  performancePanel(out,daily,expiry)
  if(trades.length){
   const cost=trades.reduce((a,r)=>a+r[10],0),impact=trades.reduce((a,r)=>a+r[11],0)
   const detail=document.createElement('p')
   detail.textContent='Trading costs | Charges INR '+money(cost)+' | Slippage INR '+money(impact)+' at '+slip+' bps per side | Total INR '+money(cost+impact)
   out.prepend(detail)
  }
 }
}

function archiveSelection(rows,day,strike,side,mode){
 return rows.filter(r=>{
  if((day&&r[0]!==day)||!String(r[1]).includes(strike)||(side!=='Both'&&side!==r[2]))return false
  const short=r[3]>0&&r[3]<375
  return [true,!r[3],short,r[3]===375,r[14]!=null&&r[14]<375,r[7]!=null&&r[6]!==r[7],short&&r[16]>0,short&&r[16]===0][mode]
 })
}
function archiveGrid(rows){
 if(!rows.length)return '<p>No matching contracts. Clear the strike or change the filter.</p>'
 const days=[...new Set(rows.map(r=>r[0]))].sort(),groups=new Map()
 rows.forEach(([day,strike,kind,n],i)=>{
  const key=strike+' '+kind
  if(!groups.has(key))groups.set(key,new Map())
  const color=n===375?'#104d47':n?'#634419':'#732d42'
  groups.get(key).set(day,'<button data-index="'+i+'" aria-label="'+safeText(key+' '+day+' '+n+' minutes')+'" style="min-width:64px;width:100%;background:'+color+';color:white;border:0;border-radius:5px;padding:6px">'+Number(n)+'</button>')
 })
 const headings=days.map(d=>'<th style="position:sticky;top:0;background:#142436;color:white">'+safeText(d)+'</th>').join('')
 return '<table><thead><tr><th>Strike</th>'+headings+'</tr></thead><tbody>'+[...groups].sort(([a],[b])=>parseFloat(a)-parseFloat(b)||a.localeCompare(b)).map(([key,cells])=>'<tr><th scope=row style="position:sticky;left:0;background:#142436;color:white">'+safeText(key)+'</th>'+days.map(d=>'<td>'+(cells.get(d)||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
function sessionSummary(rows){
 const groups=new Map()
 for(const r of rows){
  const a=groups.get(r[0])||[r[0],0,0,0,0,0,0]
  a[1]++;a[2]+=r[3];a[3]+=Number(r[3]===375);a[4]+=Number(r[3]>0&&r[3]<375)
  a[5]+=Number(!r[3]);a[6]+=Number(r[3]<375&&r[16]===0)
  groups.set(r[0],a)
 }
 return [...groups.values()]
}
function gapBounds(rows){
 const short=rows.filter(r=>r[3]>0&&r[3]<375)
 const known=short.filter(r=>Number.isInteger(r[14])&&r[14]>=r[3])
 const capped=known.filter(r=>r[14]===r[3]).length
 return [short.length,capped,known.length-capped,short.length-known.length,
  known.reduce((n,r)=>n+Math.max(0,375-r[14]),0),
  known.reduce((n,r)=>n+Math.min(375,r[14])-r[3],0)]
}
function recoveryQueue(rows,day,side,mode){
 const groups=new Map(),items=[]
 for(const r of rows){
  if(day&&day!==r[0]||side&&side!==r[2]||!(r[3]>0&&r[3]<375&&Number.isInteger(r[14])&&r[14]>r[3]))continue
  const delta=Number.isFinite(r[6])&&Number.isFinite(r[7])?r[7]-r[6]:null
  const type=delta===null?'Unknown':delta>0?'Above NSE':delta<0?'Below NSE':'Equal'
  if(mode&&mode!==type)continue
  const bound=Math.min(375,r[14])-r[3]
  items.push([r[0],r[1],r[2],r[3],r[6],r[7],delta,type,bound])
  const key=r[1]+'|'+r[2]
  if(!groups.has(key))groups.set(key,[r[1],r[2],[],0,0])
  const g=groups.get(key)
  g[2].push(r[0]);g[3]+=bound;g[4]+=Number(delta>0)
 }
 const contracts=[...groups.values()].sort((a,b)=>b[2].length-a[2].length||b[3]-a[3]||a[0]-b[0]).map(([strike,right,days,max,above],i)=>[1+Math.floor(i/10),strike,right,days.length,days.sort().join(' | '),max,above])
 return {items,contracts}
}
function reviewMinutes(el,rows){
 const pane=document.createElement('details')
 pane.innerHTML='<summary>Review partial minutes</summary><p>Short sessions below the execution limit. A volume mismatch alone cannot identify missing candles. Check above-NSE totals before adding trades. Batches group up to ten contracts for review.</p><div class=row><select aria-label="Volume comparison"><option value="">All volumes</option><option>Above NSE</option><option>Below NSE</option><option>Equal</option><option>Unknown</option></select><select aria-label="Review side"><option value="">CE + PE</option><option>CE</option><option>PE</option></select><select aria-label="Review layout"><option>By session</option><option>By contract</option></select><button>Export review</button></div><div class=row></div><div style="max-height:330px;overflow:auto"></div>'
 el.after(pane)
 const [volume,side,layout]=pane.querySelectorAll('select'),save=pane.querySelector('button'),table=pane.lastElementChild
 const symbol=$('asym').value.trim().toUpperCase(),expiry=$('aexp').value
 let day=''
 function draw(){
  const {items,contracts}=recoveryQueue(rows,day,side.value,volume.value)
  pane.firstElementChild.textContent='Review partial minutes · '+items.length+' sessions · '+contracts.length+' contracts'
  table.previousElementSibling.innerHTML=pulseCards([['Below NSE',items.filter(x=>x[6]<0).length],['Above NSE',items.filter(x=>x[6]>0).length],['Review batches',Math.ceil(contracts.length/10)]])
  const grouped=layout.selectedIndex===1
  const labels=grouped?['Batch','Strike','Side','Sessions','Dates','Max extra minutes','Above NSE']:['Session','Strike','Side','Bars','NSE volume','Saved volume','Difference','Volume check','Max extra minutes']
  const list=grouped?contracts:items
  table.innerHTML=list.length?dataTable(labels,list):'No matching sessions.'
  if(!grouped)table.querySelectorAll('tbody tr').forEach((tr,i)=>{if(items[i][6]>0)tr.cells[7].classList.add('down')})
  save.disabled=!list.length
  save.onclick=()=>wideCSV('orbit-review-'+symbol+'-'+expiry,['Symbol','Expiry',...labels],list.map(r=>[symbol,expiry,...r]))
 }
 pane.onchange=draw
 return selected=>{day=selected;draw()}
}
function recoveryPanel(panel,rows){
 const el=document.createElement('section')
 panel.prepend(el)
 el.innerHTML='<div class=row><h2>Session coverage</h2><button id=allDates>All days</button><button id=coverageCsv>Export summary</button></div><p>Select a date to filter the archive table. Teal shows recorded minutes. Unobserved time includes periods without trades.</p><div id=coverageCards></div><div class=row><button id=useLibrary>Match saved CSV library</button><span id=libMatch role=status></span></div>'
 if($('asym').value.trim().toUpperCase()==='NIFTY'&&$('aexp').value==='2026-12-22'){
  const progress=document.createElement('div')
  progress.className='downloadDesk'
  archiveAudit(el)
  el.append(progress)
  async function checkTicks(){
   if(!progress.isConnected)return
   try{
    const d=await api('/tick-progress')
    if(!d.rows)return
    const j=d.oi
    progress.innerHTML='<h3>Archive downloads</h3>'+(j?'<div class=oiJob><b>24 Dec OI · '+safeText(j.status)+'</b><span>'+j.checked+' / '+j.total+' checked · '+j.saved+' saved</span><progress value="'+j.checked+'" max="'+j.total+'"></progress><small>'+safeText(j.updated)+' IST</small></div>':'')+
    '<h3>Independent tick check · '+d.added+' supplemental minutes</h3><div class=tickDays>'+d.rows.map(r=>'<div><b>'+r[0].slice(8)+' Dec</b><span>'+r[6]+'%</span><progress value="'+r[6]+'" max="100"></progress><small>'+safeText(r[1])+'</small></div>').join('')+'</div>'+
    '<p>Approximate file progress from download checkpoints. Matched trades last checked '+new Date(d.updated*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST. Sampled trades may miss activity. Broker files stay unchanged.</p>'+
    '<button id=tickApply '+(d.added?'':'disabled')+'>Use checked minutes in paper tests</button><details><summary>Coverage by date · Kaggle / vaibhav9401</summary>'+dataTable(['Date','File','Latest matched IST','Matched partial contracts','Gap hits','Accepted'],d.rows.map(r=>r.slice(0,6)))+'</details>'
    $('tickApply').onclick=e=>$('useLibrary').onclick(e)
   }catch{progress.textContent='Tick comparison unavailable'}
   if(progress.isConnected)setTimeout(checkTicks,90000)
  }
  checkTicks()
 }
 const summary=sessionSummary(rows)
 const bounds=document.createElement('div')
 $('coverageCards').after(bounds)
 const updateReview=reviewMinutes(bounds,rows)
 function showBounds(day){
  updateReview(day)
  const values=gapBounds(rows.filter(r=>!day||r[0]===day))
  const labels=['Short sessions','At trade limit','Review possible','Unknown / conflict','Min idle minutes','Max extra minutes']
  bounds.innerHTML='<h3>Recovery bounds · '+safeText(day||'All dates')+'</h3>'+pulseCards(labels.map((k,i)=>[k,values[i].toLocaleString('en-IN')]))+
   '<p>Assumes each recorded bar represents at least one trade. Multiple trades may share a minute. The upper bound does not prove that any candles are missing. Unknown or conflicting counts are excluded from both bounds.</p>'
 }
 showBounds('')
 const cards=$('coverageCards')
 $('coverageCsv').onclick=()=>wideCSV('orbit-coverage',['Date','Contracts','Minutes','Complete','Partial','Absent','Short at execution limit'],summary)
 const choose=day=>{
  cards.dataset.day=day
  showBounds(day)
  for(const b of cards.children)b.setAttribute('aria-pressed',String(b.dataset.date===day))
  $('afilter').onchange()
 }
 $('allDates').onclick=()=>choose('')
 for(const [date,total,minutes,full,partial,absent,limited] of summary){
  const b=document.createElement('button'),pct=100*minutes/(375*total)
  b.dataset.date=date
  b.innerHTML='<strong>'+safeText(date)+'</strong><b>'+pct.toFixed(1)+'%</b><span class=coverageBar><i style="width:'+pct+'%"></i></span><span>'+full+' full · '+partial+' partial · '+absent+' absent</span><small>'+limited+' short at execution limit</small>'
  b.onclick=()=>choose(cards.dataset.day===date?'':date)
  cards.append(b)
 }
}
function libraryDays(symbol,expiry){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('orbitLicensedMinutes',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('days',{keyPath:'id'})
  open.onerror=()=>reject(Error('Library unavailable'))
  open.onsuccess=()=>{
   const db=open.result,prefix=symbol+'|'+expiry+'|'
   const read=db.transaction('days').objectStore('days').getAll(IDBKeyRange.bound(prefix,prefix+'\uffff'))
   read.onsuccess=()=>resolve(read.result)
   read.onerror=()=>reject(Error('Read failed'))
   db.close()
  }
 })
}
function verifiedSupplement(item,ref,broker){
 if(!broker.rows||broker.rows.length!==ref[3]||item.lot!==broker.lot)throw Error('Unmatched broker session')
 const seen=new Set(broker.rows.map(r=>r[0]))
 const fresh=validMinutes(item.rows,item.date).filter(r=>!seen.has(r[0])&&r[5]>0)
 if(!fresh.length)return null
 if(ref[16]==null||fresh.length>ref[16])throw Error('Execution count exceeded')
 const candidate={...item,rows:fresh}
 supplementDay(broker,candidate,ref)
 return candidate
}

function performanceStats(days,expiry){
 const round=n=>Math.round(n*100)/100
 let sum=0,peak=0,drawdown=0,positive=0,negative=0,win=0,loss=0,best=0,worst=0
 const curve=[],groups=new Map()
 for(const [date,count,pnl] of days){
  sum=round(sum+pnl);peak=Math.max(peak,sum)
  const dip=round(peak-sum)
  drawdown=Math.max(drawdown,dip)
  curve.push([date,count,pnl,sum,dip])
  positive+=Math.max(0,pnl);negative+=Math.max(0,-pnl)
  win=pnl>0?win+1:0;loss=pnl<0?loss+1:0
  best=Math.max(best,win);worst=Math.max(worst,loss)
  const weekday=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(date+'T00:00:00Z').getUTCDay()]
  for(const [category,key] of [['Month',date.slice(0,7)],['Weekday',weekday],['Expiry',date===expiry?'Expiry day':'Other days']]){
   const row=groups.get(key)||[category,key,0,0,0,0]
   row[2]++;row[3]+=count;row[4]+=Number(pnl>0);row[5]=round(row[5]+pnl)
   groups.set(key,row)
  }
 }
 return {curve,drawdown,best,worst,factor:negative?round(positive/negative):null,groups:[...groups.values()]}
}
function performancePanel(out,daily,expiry){
 if(!daily.length)return
 const report=performanceStats(daily,expiry)
 const panel=document.createElement('section')
 panel.className='performance'
 const head=['Group','Period','Days','Trades','Winning days','Net ₹']
 const pathHead=['Session','Trades','Net ₹','Running ₹','Drawdown ₹']
 panel.innerHTML='<div class=row><h2>Strategy performance</h2><button class=push>Export daily results</button></div>'+
 pulseCards([['Profit factor',report.factor??'—'],['Max drawdown ₹',money(report.drawdown)],['Longest winning run',report.best],['Longest losing run',report.worst]])+
 '<div class=row><select aria-label="Chart metric"><option>Running P&amp;L</option><option>Drawdown</option></select><span>₹ · end of each tested session</span></div><div class=equityPlot></div><p>Profit factor uses positive and negative daily net results. No losing days gives an undefined ratio. Skipped days are excluded. Flat days break streaks.</p>'+
 '<div class=row><h3>Performance by period</h3><button class=push>Export breakdown</button></div>'+dataTable(head,report.groups)+
 '<details><summary>Daily drawdown ledger</summary>'+dataTable(pathHead,report.curve)+'</details>'
 out.prepend(panel)
 const [csv,group]=panel.querySelectorAll('button')
 csv.onclick=()=>wideCSV('orbit-equity',pathHead,report.curve)
 group.onclick=()=>wideCSV('orbit-breakdown',head,report.groups)
 const select=panel.querySelector('select')
 function plot(){
  const risk=select.selectedIndex===1
  const values=[0,...report.curve.map(r=>risk?-r[4]:r[3])]
  const lo=Math.min(...values),hi=Math.max(...values),range=hi-lo||1
  const x=i=>85+610*i/(values.length-1),y=v=>24+150*(hi-v)/range
  const points=values.map((v,i)=>x(i)+','+y(v)).join(' ')
  const color=risk?'#ff997e':'#51e4bf'
  const labels=[...new Set([0,lo,hi])].map(v=>'<text x="75" y="'+(y(v)+4)+'" text-anchor="end">'+money(v)+'</text>').join('')
  const markers=values.map((v,i)=>'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="4" fill="'+color+'"><title>'+(i?report.curve[i-1][0]:'Start')+' · ₹'+money(v)+'</title></circle>').join('')
  panel.querySelector('.equityPlot').innerHTML='<svg role="img" aria-label="Daily strategy results" viewBox="0 0 730 210"><g fill="#dce8ff" font-size="13">'+labels+'<text x="85" y="199">Start</text><text x="695" y="199" text-anchor="end">'+daily.at(-1)[0]+'</text></g><path d="M85 '+y(0)+' H695" stroke="#7090ac" stroke-dasharray="5 4"/><polygon points="85,'+y(0)+' '+points+' 695,'+y(0)+'" fill="'+color+'" opacity=".12"/><polyline points="'+points+'" fill="none" stroke="'+color+'" stroke-width="3"/>'+markers+'</svg>'
 }
 select.onchange=plot;plot()
}

function replayClock(i){
 const n=555+i
 return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
}
function paperMinute(book,i){
 for(const leg of book){
  const row=leg.bars.get(replayClock(i))
  if(leg.pending){
   const action=leg.pending
   leg.pending=''
   if(!row||!(row[1]>0)){leg.status=leg.entry==null?'Flat · entry cancelled':'Open · exit cancelled';continue}
   if(action==='Enter'){
    leg.entry=row[1];leg.opened=replayClock(i);leg.status='Open'
   }else if(leg.entry!=null){
    const pnl=(row[1]-leg.entry)*leg.units-leg.fee
    leg.net+=pnl
    leg.trades.push([leg.label,leg.units,leg.opened,leg.entry,replayClock(i),row[1],leg.fee,+pnl.toFixed(2)])
    leg.entry=null;leg.status='Closed'
   }
  }
 }
}
function replayMark(leg,i){
 const close=leg.bars.get(replayClock(i))?.[4]
 return leg.entry==null?0:close==null?null:(close-leg.entry)*leg.units-leg.fee
}
function practiceDesk(panel,s,expiry,rows,source){
 const section=document.createElement('details')
 section.className='practiceDesk'
 section.innerHTML=`<summary>Multi-leg replay · paper trading</summary>
 <p>Choose up to four fixed strikes. Each action fills at the next minute open or cancels if that minute is absent. The last bar marks open positions without closing them. Loading a new session resets the ledger.</p>
 <div class=row><label>Session <select id=prDay></select></label><label>Start IST <input id=prTime type=time value=09:30 min=09:15 max=15:28></label><label>Round trip per leg ₹ <input type=number min=0 value=0 id=prCost></label></div>
 <div id=prSetup></div><div class=row><button id=prAdd>Add leg</button><button id=prLoad>Load replay</button></div><p id=prMessage role=status></p><div id=prScreen></div>`
 panel.prepend(section)
 const day=$('prDay'),setup=$('prSetup'),screen=$('prScreen'),message=$('prMessage'),load=$('prLoad')
 for(const date of new Set(rows.map(r=>r[0])))day.add(new Option(date,date))
 day.value=day.options[day.length-1].value
 function add(type){
  if(setup.children.length>=4)return
  const line=document.createElement('div')
  line.className='row'
  line.innerHTML='<select aria-label="Side"><option value="-1">Sell</option><option value="1">Buy</option></select><select aria-label="Type"><option>CE</option><option>PE</option></select><select aria-label="Strike"></select><label>Lots <input type=number min=1 max=1000 value=1></label><button>Remove</button>'
  const [,kind,strike]=line.querySelectorAll('select')
  kind.value=type
  kind.onchange=()=>{
   const choices=rows.filter(r=>r[0]===day.value&&r[2]===kind.value&&r[3]).sort((a,b)=>a[1]-b[1])
   strike.replaceChildren(...choices.map(r=>new Option(r[1],r[1])))
   if(choices.length)strike.selectedIndex=Math.floor(choices.length/2)
  }
  kind.onchange()
  line.querySelector('button').onclick=()=>line.remove()
  setup.append(line)
 }
 function defaults(){setup.replaceChildren();add('CE');add('PE')}
 defaults();day.onchange=defaults
 $('prAdd').onclick=()=>add('CE')
 let timer
 function pause(){clearInterval(timer);timer=null;const b=screen.querySelector('#prPlay');if(b)b.textContent='Play'}
 section.ontoggle=()=>{if(!section.open)pause()}
 load.onclick=async()=>{
  pause()
  const date=day.value,start=$('prTime').value,fee=+$('prCost').value,library=source()
  const specs=Array.from(setup.children,line=>Array.from(line.querySelectorAll('select,input'),x=>x.value))
  if(!specs.length||!start||start<'09:15'||start>'15:28'||!Number.isFinite(fee)||fee<0)return message.textContent='Check the session time, fees and legs.'
  load.disabled=true;screen.inert=true
  message.textContent='Loading archived prices…'
  try{
   const book=await Promise.all(specs.map(async([side,kind,strike,lots],idx)=>{
    if(!strike||!Number.isInteger(+lots)||+lots<1||+lots>1000)throw Error('Choose a strike and 1–1000 lots.')
    const ref=rows.find(r=>r[0]===date&&r[1]===+strike&&r[2]===kind)
    const raw=await api('/minute-day?'+new URLSearchParams({s,expiry,date,strike,kind}))
    if(!raw.rows||!(raw.lot>0))throw Error('No saved prices for '+strike+kind)
    const data=supplementDay(raw,library.get([s,expiry,strike,kind,date].join('|')),ref)
    return {label:(idx+1)+' · '+strike+' '+kind,units:+side*data.lot*lots,bars:new Map(data.rows.map(r=>[r[0].slice(-5),r])),entry:null,net:0,trades:[],fee,status:'Ready',added:data.added||0}
   }))
   if(!section.isConnected)return
   message.textContent=s+' · '+expiry+' expiry · '+date+' · '+book.reduce((a,l)=>a+l.added,0)+' supplemental leg minutes'
   let i=+start.slice(0,2)*60 + +start.slice(3)-555
   screen.innerHTML='<div class="row prControls"><strong id=prClock></strong><button id=prPlay>Play</button><button id=prNext>Next minute</button><select id=prSpeed aria-label="Replay speed"><option value=1000>1×</option><option value=250>4×</option><option value=100>10×</option></select><button id=prEnter>Enter flat legs</button><button id=prExit>Exit open legs</button></div><progress id=prProgress max=375></progress><div id=prLegs></div><div id=prStats></div><button id=prSave>Export closed trades</button><div id=prLedger></div>'
   const head=['Leg','Units','In IST','Entry','Out IST','Exit','Fees','Net ₹']
   const ledger=()=>book.flatMap(l=>l.trades).sort((a,b)=>a[4].localeCompare(b[4]))
   function queue(action){pause();for(const l of book)if(!l.pending&&(l.entry==null)===(action==='Enter'))l.pending=action;draw()}
   function draw(){
    const t=replayClock(i),last=i===374
    $('prClock').textContent=t+' IST';$('prProgress').value=i+1
    const marks=book.map(l=>replayMark(l,i))
    $('prLegs').replaceChildren(...book.map((l,n)=>{
     const card=document.createElement('article')
     card.innerHTML='<b>'+safeText(l.label)+'</b><p>'+l.units+' units · '+(l.pending?'Queued '+l.pending:l.status)+'</p><strong>'+money(l.bars.get(t)?.[4])+'</strong><p>Entry '+money(l.entry)+' · Open P&L '+money(marks[n])+'</p><button>'+(l.pending?'Cancel':l.entry==null?'Enter':'Exit')+'</button>'
     const action=card.querySelector('button')
     action.disabled=last
     action.onclick=()=>{pause();l.pending=l.pending?'':l.entry==null?'Enter':'Exit';draw()}
     return card
    }))
    $('prStats').innerHTML=pulseCards([['Realised ₹',money(book.reduce((a,l)=>a+l.net,0))],['Open P&L ₹',marks.includes(null)?'Unavailable':money(marks.reduce((a,v)=>a+v,0))],['Closed trades',ledger().length]])
    $('prLedger').innerHTML=dataTable(head,ledger())
    $('prSave').disabled=!ledger().length
    for(const id of ['prPlay','prNext','prEnter','prExit'])$(id).disabled=last
    if(last)pause()
   }
   function next(){if(!screen.isConnected||i>=374)return pause();paperMinute(book,++i);draw()}
   $('prPlay').onclick=()=>{if(timer)return pause();$('prPlay').textContent='Pause';timer=setInterval(next,+$('prSpeed').value)}
   $('prNext').onclick=()=>{pause();next()}
   $('prSpeed').onchange=pause
   $('prEnter').onclick=()=>queue('Enter')
   $('prExit').onclick=()=>queue('Exit')
   $('prSave').onclick=()=>wideCSV('orbit-practice-'+date,head,ledger())
   draw()
  }catch(e){message.textContent=e.message||'Replay unavailable'}
  finally{load.disabled=false;screen.inert=false}
 }
}

function archiveAudit(el){
 const audit=document.createElement('details')
 audit.innerHTML='<summary>24 Dec 2026 · Contract-level OI audit</summary><div class=row><input placeholder="Symbol" aria-label="OI symbol"><select aria-label="OI status"><option>Traded without samples</option><option>Full</option><option>Partial</option><option>No trades or samples</option><option>Pending</option><option>All</option></select><button>Export filtered CSV</button></div><p></p><div class=auditRows></div>'
 el.append(audit)
 const input=audit.querySelector('input'),filter=audit.querySelector('select'),status=audit.querySelector('p'),target=audit.querySelector('.auditRows')
 audit.ontoggle=async()=>{
  if(!audit.open)return
  status.textContent='Checking the latest completed audit…'
  try{
   const d=await api('/oi-audit')
   function draw(){
    const chosen=d.rows.filter(r=>(filter.value==='All'||r.at(-1)===filter.value)&&r[0].includes(input.value.toUpperCase().trim()))
    status.textContent=chosen.length+' matches · first 100 shown · audited '+new Date(d.updated*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST. Closing OI is a separate NSE observation. Reopen to refresh.'
    target.innerHTML=dataTable(d.head,chosen.slice(0,100))
    audit.querySelector('button').onclick=()=>wideCSV('orbit-contracts',d.head,chosen)
   }
   input.oninput=filter.onchange=draw
   draw()
  }catch{status.textContent='No completed contract audit available.'}
 }
}
