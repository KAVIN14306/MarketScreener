function chainPairs(d){
 return d.rows.map(r=>[r[0],r[1],r[2],r[3],r[4],r[6],r[7],r[8],r[9],r[1]>0&&r[6]!=null?+(r[6]/r[1]).toFixed(3):null,r[5],r[10]])
}
function strikePage(){
 $('body').innerHTML=`<section class=hero><h2>All strikes · intraday OI</h2>
 <div class=row><input id=skSym list=skList value=NIFTY placeholder="NFO underlying"><datalist id=skList></datalist>
 <select id=skExp aria-label=Expiry></select><select id=skDay aria-label=Date></select><select id=skTime aria-label=Snapshot></select>
 <select id=skBase><option value=close>Prior NSE close</option><option value=first>First sample</option><option value=previous>Previous sample</option></select>
 <button id=skLoad>Refresh</button><button id=skCapture>Queue snapshot</button></div>
 <details><summary id=skCoverage>Saved chain coverage</summary><div id=skAvailable></div></details><p id=skStatus></p><div id=skStats></div></section>
 <section><p>Full strike list for one expiry at a time. Angel One quotes arrive in batches. Missing quotes and unavailable changes are left blank. PCR and max pain require all listed contracts.</p>
 <div class=row><input id=skFind placeholder="Filter strike"><select id=skSort><option>Strike</option><option>Largest call OI</option><option>Largest put OI</option><option>Call OI increase</option><option>Put OI increase</option></select>
 <button id=skCSV>Export CSV</button></div><div id=skDetail></div><p id=skCount></p><div id=skTable></div></section>`
 const sym=$('skSym'),exp=$('skExp'),day=$('skDay'),time=$('skTime'),status=$('skStatus'),table=$('skTable'),detail=$('skDetail')
 const head=['Strike','CE OI','CE Δ','CE ₹','CE IST','PE OI','PE Δ','PE ₹','PE IST','PCR','CE baseline','PE baseline']
 let menu,d,shown=[],seq=0,selected=null,active=''
 const symbol=()=>sym.value.trim().toUpperCase()
 function fill(el,items,value,first){
  el.length=0
  if(first)el.add(new Option(first,''))
  for(const k of items)el.add(new Option(k,k))
  if(items.includes(value))el.value=value
 }
 function inspect(k){
  selected=k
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
   const state=d.state.status+' '+(d.state.current||[]).join(' ')+' · '+d.queue.length+' queued'
   if(!d.rows){status.textContent=active+' · '+d.listed+' listed contracts · no saved snapshots · '+state;return}
   status.textContent=active+' · '+d.start+' to '+d.end.slice(11)+' IST · baseline '+(d.baseline||'unavailable')+' · '+state
   $('skStats').innerHTML=pulseCards([['Quoted / listed',d.received+' / '+d.total],['Call OI observed',num(d.calls)],['Put OI observed',num(d.puts)],['PCR',d.pcr],['Max pain',d.maxPain],['Samples',d.times.length]])
   render()
  }catch{if(id===seq)status.textContent='Chain unavailable.'}
 }
 function choose(){
  fill(exp,menu.book[symbol()]||[],'')
  load(true)
 }
 sym.onchange=choose;exp.onchange=()=>load(true)
 day.onchange=()=>{time.value='';load()}
 time.onchange=$('skBase').onchange=$('skLoad').onclick=()=>load()
 $('skFind').oninput=$('skSort').onchange=render
 table.onclick=e=>{const tr=e.target.closest('tbody tr');if(tr)inspect(shown[tr.sectionRowIndex][0])}
 $('skCSV').onclick=()=>{if(shown.length)wideCSV('Orbit-'+active+'-'+d.date,head,shown)}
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
  const available=x.inventory||[]
  const heads=['Symbol','Front expiry','Last date','Quotes','Listed','Status']
  let filtered=[]
  $('skCoverage').textContent=available.filter(r=>r[2]).length+' / '+available.length+' front expiries recorded · browse gaps'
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
   sym.value=s;fill(exp,menu.book[s],e);load(true)
  }
  for(const s of Object.keys(menu.book).sort())$('skList').append(new Option(menu.coverage[s]?'Recorded':'',s))
  choose()
 }).catch(()=>status.textContent='Contract list unavailable.')
 const timer=setInterval(()=>{if(!table.isConnected)clearInterval(timer);else if(!time.value&&!day.value&&menu)load()},60000)
}
