function chainPairs(d){
 return d.rows.map(r=>[r[0],r[1],r[2],r[3],r[4],r[6],r[7],r[8],r[9],r[1]>0&&r[6]!=null?+(r[6]/r[1]).toFixed(3):null,r[5],r[10]])
}
function strikePage(){
 $('body').innerHTML=`<section class=hero><h2>All strikes · options OI</h2>
 <div class=row><input id=skSym list=skList value=NIFTY placeholder="NFO underlying"><datalist id=skList></datalist>
 <select id=skExp aria-label=Expiry></select><select id=skDay aria-label=Date></select><select id=skTime aria-label=Snapshot></select>
 <select id=skBase><option value=settlement>NSE closing chain</option><option value=close selected>Prior NSE close</option><option value=first>First sample</option><option value=previous>Previous sample</option></select>
 <button id=skLoad>Refresh</button><button id=skCapture>Queue snapshot</button></div>
 <div id=skJob></div><details><summary id=skCoverage>Saved chain coverage</summary><div id=skAvailable></div></details><p id=skStatus></p><div id=skStats></div></section>
 <section><p>Choose NSE closing chain for exchange OI, or compare saved Angel One snapshots against a baseline. Angel One quotes arrive in batches. Missing quotes and unavailable changes are left blank. PCR and max pain require all listed contracts.</p>
 <div class=row><input id=skFind placeholder="Filter strike"><select id=skSort><option>Strike</option><option>Largest call OI</option><option>Largest put OI</option><option>Call OI increase</option><option>Put OI increase</option></select>
 <button id=skCSV>Export CSV</button></div><div id=skDetail></div><p id=skCount></p><div id=skTable></div></section>`
 const sym=$('skSym'),exp=$('skExp'),day=$('skDay'),time=$('skTime'),status=$('skStatus'),table=$('skTable'),detail=$('skDetail')
 const head=['Strike','CE OI','CE Δ','CE ₹','CE IST','PE OI','PE Δ','PE ₹','PE IST','PCR','CE baseline','PE baseline']
 let menu,d,shown=[],seq=0,selected=null,active=''
 const symbol=()=>sym.value.trim().toUpperCase()
 const job=$('skJob')
 async function progress(){
  try{
   const q=await api('/oi5-progress')
   if(!q.day)return
   const wasOpen=job.querySelector('details')?.open
   job.innerHTML='<p>Historical OI · '+safeText(q.day)+' · '+safeText(q.status)+' · '+q.checked+' / '+q.total+' contracts checked · '+q.saved+' with data · '+q.symbols.length+' / '+q.target+' symbols with at least one series · '+safeText(q.updated)+' IST</p><progress style="width:100%" value="'+q.checked+'" max="'+q.total+'"></progress>'
   if(q.coverage){
    const box=document.createElement('details')
    box.open=!!wasOpen
    const header=['Symbol','Expiry','Listed','With samples','Observations','75 samples','CE series','PE series']
    const rows=q.coverage.map(r=>[...r,r[3]-r[6]])
    box.innerHTML='<summary>'+num(q.bars)+' saved five-minute observations · coverage by underlying</summary><p>One available series is enough to count a symbol. A 75-sample series spans the regular session. Click a symbol for its closing chain.</p>'+dataTable(header,rows)
    const b=document.createElement('button')
    b.textContent='Export historical coverage'
    b.onclick=()=>wideCSV('Orbit-5min-'+q.day,header,rows)
    box.append(b)
    box.onclick=e=>{
     const tr=e.target.closest('tbody tr')
     if(!tr||!menu)return
     const [s,expiry]=rows[tr.sectionRowIndex]
     sym.value=s;fill(exp,menu.book[s]||[expiry],expiry);$('skBase').value='settlement'
     fill(day,[q.day],q.day,'Latest day');time.value='';selected=null;load()
    }
    job.append(box)
   }
   if(q.status==='Running'){
    const btn=document.createElement('button');btn.textContent='Stop historical download'
    btn.onclick=async()=>{
     if(!confirm('Stop the current historical OI download and retain saved observations?'))return
     const r=await fetch('/oi5-stop',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:q.day})})
     btn.textContent=r.ok?'Stop requested':'Stop failed'
    }
    job.append(btn)
   }
  }catch{job.textContent='Progress unavailable.'}
 }
 progress()
 const watchJob=setInterval(()=>{if(!job.isConnected)clearInterval(watchJob);else progress()},30000)
 function fill(el,items,value,first){
  el.length=0
  if(first)el.add(new Option(first,''))
  for(const k of items)el.add(new Option(k,k))
  if(items.includes(value))el.value=value
 }
 function inspect(k){
  selected=k
  if(d.source){
   const pair=d.pairs.filter(x=>x[1]===k)
   const box=document.createElement('div')
   detail.innerHTML='<h3>'+safeText(active)+' · '+k+'</h3>'+(pair.length?dataTable(['Sample IST','Strike','CE OI','PE OI','CE IST','PE IST'],pair):'No intraday pair recorded at this strike.')
   detail.append(box)
   const date=d.date
   api('/oi5-series?'+new URLSearchParams({date,s:symbol(),expiry:exp.value,strike:k})).then(x=>{
    const call=new Map(x.CE||[]),put=new Map(x.PE||[])
    const history=[...new Set([...call.keys(),...put.keys()])].sort().map(t=>[t,call.get(t),put.get(t)])
    if(history.length)plotStrike(box,history,active+'-'+k)
    else box.textContent='No five-minute series saved for this strike.'
   }).catch(()=>box.textContent='Historical sample lookup unavailable.')
   return
  }
  const series=d.trace.map((a,i)=>{
   const leg=t=>a.find(r=>r[0]===k&&r[1]===t)?.[2]??null
   return [d.times[i],leg('CE'),leg('PE')]
  })
  const size=Math.max(1,...series.flatMap(r=>r.slice(1)))
  const bar=(v,color)=>'<span style="display:inline-block;background:'+color+';height:8px;width:'+100*v/size+'%"></span>'
  detail.innerHTML='<h3>'+safeText(active)+' · '+k+' · '+series.length+' samples</h3><div style="max-height:210px;overflow:auto">'+series.map(([t,c,p])=>'<div style="display:grid;grid-template-columns:80px 1fr 1fr;gap:10px"><small>'+safeText(t)+'</small><div>'+bar(c,'#df6079')+'</div><div>'+bar(p,'#10a688')+'</div></div>').join('')+'</div>'+dataTable(['IST','Call OI','Put OI'],series.reverse())
 }
 function render(){
  if(!d?.rows)return
  const order=[0,1,5,2,6][$('skSort').selectedIndex],term=$('skFind').value.trim()
  shown=chainPairs(d).filter(r=>String(r[0]).includes(term))
  if(order)shown.sort((a,b)=>(b[order]??-Infinity)-(a[order]??-Infinity))
  $('skCount').textContent=shown.length+' strikes · select a row to inspect its timeline'
  table.innerHTML=dataTable(head,shown.map(r=>r.map(x=>typeof x==='number'?num(x):x)))
  const scale=Math.max(1,...shown.flatMap(r=>[r[1],r[5]]))
  table.querySelectorAll('tbody tr').forEach((tr,i)=>{
   tr.style.cursor='pointer'
   for(const j of [1,5]){
    const width=100*shown[i][j]/scale
    tr.cells[j].style.background='linear-gradient(90deg,'+(j===1?'#e25f792b':'#19b39c30')+' '+width+'%,transparent '+width+'%)'
   }
  })
  if(selected!=null)inspect(selected)
 }
 async function load(reset=false){
  const id=++seq,s=symbol(),expiry=exp.value
  d=null;shown=[];table.innerHTML=detail.innerHTML=$('skStats').innerHTML=$('skCount').textContent=''
  if(!expiry){status.textContent='Choose an NFO underlying from the list.';return}
  if(reset){selected=null;day.value='';time.value=''}
  status.textContent='Checking saved quotes…'
  try{
   const data=await api('/strike-history?'+new URLSearchParams({s,expiry,date:day.value,sample:time.value,base:$('skBase').value}))
   if(!table.isConnected||id!==seq)return
   d=data;active=s+' '+expiry
   fill(day,d.days,day.value,'Latest day');fill(time,d.times.slice().reverse(),time.value,'Latest time')
   time.hidden=!!d.source
   if(d.source){
    active+=' · NSE close'
    status.textContent=active+' · NSE closing report '+d.date+' · changes from NSE daily file. No intraday times assigned to closing values.'
    if(!d.rows){status.textContent+=' No matching contracts for this expiry.';return}
    $('skStats').innerHTML=pulseCards([['Contracts',d.total],['Call OI',num(d.calls)],['Put OI',num(d.puts)],['PCR',d.pcr],['Max pain',d.maxPain]])+
     (d.pairs.length?'<details open><summary>Angel One intraday samples · nearest strike only</summary>'+dataTable(['Sample IST','Strike','CE OI','PE OI','CE IST','PE IST'],d.pairs)+'</details>':'')
    render();return
   }
   const state=d.state.status+' '+(d.state.current||[]).join(' ')+' · '+d.queue.length+' queued'
   if(!d.rows){status.textContent=active+' · '+d.listed+' listed contracts · no saved snapshots · '+state;return}
   status.textContent=active+' · '+d.start+' to '+d.end.slice(11)+' IST · baseline '+(d.baseline||'unavailable')+' · '+state
   $('skStats').innerHTML=pulseCards([['Quoted / listed',d.received+' / '+d.total],['Call OI observed',num(d.calls)],['Put OI observed',num(d.puts)],['PCR',d.pcr],['Max pain',d.maxPain],['Samples',d.times.length]])
   render()
  }catch{if(id===seq)status.textContent='Chain unavailable.'}
 }
 function choose(){
  fill(exp,menu.book[symbol()]||[],'')
  $('skBase').value=menu.coverage[symbol()]?.[exp.value]?'close':'settlement'
  load(true)
 }
 sym.onchange=choose;exp.onchange=()=>load(true)
 day.onchange=()=>{time.value='';load()}
 $('skBase').onchange=()=>load(true)
 time.onchange=$('skLoad').onclick=()=>load()
 $('skFind').oninput=$('skSort').onchange=render
 table.onclick=e=>{const tr=e.target.closest('tbody tr');if(tr)inspect(shown[tr.sectionRowIndex][0])}
 $('skCSV').onclick=()=>{if(shown.length)wideCSV('Orbit-'+active+'-'+d.date+'-'+(d.source?'close':'intraday'),head,shown)}
 $('skCapture').onclick=async()=>{
  try{
   const r=await fetch('/strike-request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({s:symbol(),expiry:exp.value})})
   if(!r.ok)throw Error()
   status.textContent='Requested for market hours while Orbit is running. Refresh to check the saved sample.'
  }catch{status.textContent='Queue unavailable. Check the expiry and symbol.'}
 }
 api('/strike-list').then(x=>{
  if(!table.isConnected)return
  menu=x
  const available=(x.inventory||[]).map((row,i)=>[...row,...(x.closing[i]||[])])
  const heads=['Symbol','Front expiry','Last date','Quotes','Listed','Status','NSE contracts','Close CE OI','Close PE OI','Close PCR']
  let filtered=[]
  $('skCoverage').textContent=available.filter(r=>r[2]).length+' / '+available.length+' intraday chains · '+available.filter(r=>r[6]).length+' NSE closing chains · '+(x.report||'')
  $('skAvailable').innerHTML='<div class=row><select id=skQuality><option>All</option><option>No sample</option><option>Partial</option><option>Complete</option></select><button id=skReport>Export coverage</button></div><p>Latest saved sample per front expiry. Complete refers to quote count in one sample, not full-day history.</p><div id=skInventory></div>'
  function filter(){
   const mode=$('skQuality').value
   filtered=available.filter(r=>mode==='All'||r[5]===mode)
   $('skInventory').innerHTML=dataTable(heads,filtered)
  }
  $('skQuality').onchange=filter
  $('skReport').onclick=()=>wideCSV('Front-expiry-coverage',heads,filtered)
  filter()
  $('skInventory').onclick=ev=>{
   const row=ev.target.closest('tbody tr')
   if(!row)return
   const [s,e]=filtered[row.sectionRowIndex]
   sym.value=s;fill(exp,menu.book[s],e);$('skBase').value=filtered[row.sectionRowIndex][2]?'close':'settlement';load(true)
  }
  for(const s of Object.keys(menu.book).sort())$('skList').append(new Option(menu.coverage[s]?'Recorded':'',s))
  choose()
 }).catch(()=>status.textContent='Contract list unavailable.')
 const timer=setInterval(()=>{if(!table.isConnected)clearInterval(timer);else if(!time.value&&!day.value&&menu)load()},60000)
}
function ratioStudy(rows,column){
 const valid=rows.filter(r=>Number.isFinite(r[column])&&r[column]>0)
 if(!valid.length)return
 const ordered=valid.map(r=>r[column]).sort((a,b)=>a-b)
 const current=valid.at(-1)[column]
 const quantile=q=>{
  const pos=(ordered.length-1)*q,i=Math.floor(pos)
  return ordered[i]+(ordered[i+1]-ordered[i]||0)*(pos-i)
 }
 return {valid,current,rank:100*ordered.filter(n=>n<current).length/ordered.length,median:quantile(.5),low:quantile(.1),high:quantile(.9),min:ordered[0],max:ordered.at(-1)}
}
async function valuationPage(){
 $('body').innerHTML=`<section class=hero><h2>NIFTY 50 · valuation history</h2>
 <div class=row><select id=vaField><option value=2>P/E</option><option value=3>P/B</option><option value=4>Dividend yield %</option></select>
 <select id=vaWindow><option value=0>All available</option><option value=12>1 year</option><option value=36>3 years</option><option value=60>5 years</option><option value=120>10 years</option></select>
 <label>As of <input type=date id=vaEnd></label><button id=vaCSV>CSV</button></div><div id=vaStats></div></section>
 <section><div style="max-width:880px" id=vaChart></div><p>Percentile is the percentage of available observations strictly below the latest value in this window. Missing observations are excluded. Earlier data may have a different sampling frequency.</p><div id=vaYears></div><details><summary>All observations</summary><div id=vaData></div></details></section>`
 const panel=$('vaStats')
 panel.textContent='Reading NSE observations…'
 try{
  const raw=await api('/valuation')
  if(!panel.isConnected)return
  if(!raw.length)throw Error()
  const end=$('vaEnd')
  end.value=end.max=raw.at(-1)[0];end.min=raw[0][0]
  const head=['Date','Close','P/E','P/B','Dividend yield %']
  let rows=[]
  $('vaCSV').onclick=()=>wideCSV('NIFTY-valuation-'+end.value,head,rows)
  function draw(){
   const selected=val('vaField'),n=val('vaWindow')
   const to=end.value||end.max
   const from=n?String(Number(to.slice(0,4))-n/12)+to.slice(4):''
   rows=raw.filter(r=>r[0]>from&&r[0]<=to)
   const d=ratioStudy(rows,selected)
   $('vaChart').innerHTML=$('vaYears').innerHTML=$('vaData').innerHTML=''
   if(!d){panel.textContent='No observations for this selection.';return}
   panel.innerHTML='<p>NSE · '+safeText(d.valid[0][0])+' through '+safeText(d.valid.at(-1)[0])+' · '+d.valid.length+' observations</p>'+pulseCards([['Latest',money(d.current)],['Percentile',money(d.rank)],['10th percentile',money(d.low)],['Median',money(d.median)],['90th percentile',money(d.high)]])
   if(d.valid.length>1)$('vaChart').innerHTML=chart(d.valid.map(r=>r[selected]),true)
   const years=[...new Set(d.valid.map(r=>r[0].slice(0,4)))].reverse()
   $('vaYears').innerHTML=dataTable(['Year','Observations','Minimum','Median','Maximum','Last'],years.map(y=>{
    const a=ratioStudy(d.valid.filter(r=>r[0].startsWith(y)),selected)
    return [y,a.valid.length,...[a.min,a.median,a.max,a.current].map(money)]
   }))
   $('vaData').innerHTML=dataTable(head,rows.slice().reverse())
  }
  $('vaWindow').onchange=$('vaField').onchange=end.onchange=draw
  draw()
 }catch{panel.textContent='Valuation archive unavailable.'}
}

function oiGrid(history){
 const map=new Map(history.map(r=>[r[0],r]))
 return Array.from({length:75},(_,i)=>{
  const m=555+5*i,t=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
  const [,call,put]=map.get(t)||[]
  return [t,call??null,put??null,call>0&&put!=null?+(put/call).toFixed(3):null]
 })
}
function plotStrike(box,history,label){
 const rows=oiGrid(history),head=['IST','CE OI','PE OI','PCR']
 box.innerHTML='<div class=row><h3>Angel One · 5-minute observations</h3><select aria-label="Series"><option>Open interest</option><option>Change since prior interval</option><option>Put / call ratio</option></select><button class=push>Export timeline</button></div><div class=oiGraph></div><div class=oiPoint></div><p>Only consecutive observations are connected. Grey intervals have no displayed value. Hover or drag to inspect a time.</p><details><summary>All 75 intervals</summary>'+dataTable(head,rows.map(r=>r.map(v=>v??'—')))+'</details>'
 box.querySelector('button').onclick=()=>wideCSV(label+'-oi',head,rows)
 const graph=box.querySelector('.oiGraph'),caption=box.querySelector('.oiPoint'),select=box.querySelector('select')
 function draw(){
  const mode=select.selectedIndex
  const series=rows.map((r,i)=>mode===2?[r[3]]:r.slice(1,3).map((v,j)=>mode===0?v:v!=null&&rows[i-1]?.[j+1]!=null?v-rows[i-1][j+1]:null))
  const values=series.flat().filter(Number.isFinite)
  if(!values.length){graph.textContent='No matching observations for this view.';caption.textContent='';return}
  const low=Math.min(0,...values),high=Math.max(0,...values),x=i=>97+10*i,y=v=>20+178*(high-v)/(high-low||1)
  const colors=mode===2?['#f9cd70']:['#ff8ca4','#41e2bd']
  let content='<path stroke="#628098" d="M97 '+y(0)+' H837"/>'
  for(const v of new Set([low,high,0]))content+='<text x="90" y="'+(y(v)+4)+'" text-anchor="end">'+num(v)+'</text>'
  series.forEach((point,i)=>{
   if(point.every(v=>v==null))content+='<rect x="'+(x(i)-5)+'" y="20" width="10" height="178" fill="#455269"/>'
   if([0,15,30,45,60,74].includes(i))content+='<text x="'+x(i)+'" y="224" text-anchor="middle">'+rows[i][0]+'</text>'
   point.forEach((v,j)=>{
    if(v==null)return
    const prev=series[i-1]?.[j]
    if(prev!=null)content+='<path stroke="'+colors[j]+'" stroke-width="2" d="M'+x(i-1)+' '+y(prev)+' L'+x(i)+' '+y(v)+'"/>'
    content+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="2.6" fill="'+colors[j]+'"/>'
   })
  })
  graph.innerHTML='<svg viewBox="0 0 880 240" role="img" aria-label="Option series across the full trading day"><g fill="#e2ebf9" font-size="13">'+content+'</g><line y1="12" y2="200" stroke="#fff" stroke-dasharray="3 4"/></svg>'
  const svg=graph.querySelector('svg'),line=graph.querySelector('line')
  function show(i){
   line.setAttribute('x1',x(i));line.setAttribute('x2',x(i))
   caption.innerHTML='<strong>'+rows[i][0]+' IST</strong>'+series[i].map((v,j)=>'<span style="color:'+colors[j]+'">'+(mode===2?'PCR':j?'PE':'CE')+' '+(v==null?'—':mode===2?v.toFixed(3):num(v))+'</span>').join('')
  }
  svg.onpointermove=e=>{const rect=svg.getBoundingClientRect();show(Math.min(74,Math.max(0,Math.round(((e.clientX-rect.left)*880/rect.width-97)/10))))}
  show(series.findLastIndex(p=>p.some(Number.isFinite)))
 }
 select.onchange=draw;draw()
}
