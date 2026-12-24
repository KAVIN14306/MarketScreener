async function paperPost(path,d){
 const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})
 if(!r.ok)throw Error('Check inputs, contract and data availability.')
 const result=await r.json()
 if(result.error)throw Error(result.error)
 return result
}
function clearingTools(selected){
 const el=document.createElement('section')
 $('dxRules').closest('section').before(el)
 el.innerHTML=`<h2>Margin calculator</h2><p>Use the selected contract, side and lots above. Confirm the reference price before estimating. Estimates are separate from the paper ledger. No funds are reserved.</p><div class=row>${field('clPrice','Limit price ₹')}<select id=clProduct><option>CARRYFORWARD</option><option>INTRADAY</option></select><button id=clAdd>Add to basket</button><button id=clClear>Clear basket</button><button id=clCalc>Estimate margin</button></div><div id=clBasket></div><p id=clResult role=status></p><h2>Expiry simulator</h2><p>Selected contract only. Limit price is the entry price or premium. Enter the final underlying value for options or final futures price for futures. MCX is cash-equivalent only, without delivery or devolvement. Stock delivery figures are illustrative and separate from the payoff.</p><div class=row>${field('clFinal','Final price ₹')}<button id=clSettle>Preview settlement</button></div><p id=clPay></p>`
 let basket=[],version=0
 function leg(){
  const c=selected()
  if(!c||val('clPrice')<=0||!Number.isSafeInteger(val('dxlots'))||val('dxlots')<1)throw Error('Choose a contract, positive price and whole lots.')
  return {symbol:c.symbol,key:c.key,side:val('dxSide'),lots:val('dxlots'),price:val('clPrice'),fees:val('dxfees'),point:val('dxpoint')}
 }
 function invalidate(){version++;$('clResult').textContent='';$('clPay').textContent=''}
 el.oninput=invalidate
 for(const id of ['dxContract','dxKind','dxExchange','dxSearch','dxSide','dxlots','dxfees','dxpoint'])$(id).addEventListener('input',invalidate)
 function draw(){
  invalidate()
  $('clBasket').innerHTML=basket.length?dataTable(['Contract','Side','Lots','Price ₹'],basket.map(l=>[l.symbol,l.side>0?'Buy':'Sell',l.lots,l.price])):'<p>Empty basket · Estimate uses the selected contract.</p>'
 }
 $('clClear').onclick=()=>{basket=[];draw()}
 $('clAdd').onclick=()=>{
  try{if(basket.length>=20)throw Error('20 legs maximum.');basket.push(leg());draw()}catch(e){$('clResult').textContent=e.message}
 }
 $('clCalc').onclick=async()=>{
  const result=$('clResult'),id=++version
  result.textContent='Checking Angel One…'
  try{
   const d=await paperPost('/margin',{product:$('clProduct').value,legs:basket.length?basket:[leg()]})
   if(id!==version)return
   result.innerHTML=pulseCards([['Required ₹',money(d.total)],['Legs',d.legs],['Product',d.product],...Object.entries(d.components).filter(([,v])=>typeof v==='number'&&v!==0).map(([k,v])=>[k,money(v)])])
  }catch(e){if(id===version)result.textContent=e.message}
 }
 $('clSettle').onclick=async()=>{
  const result=$('clPay'),id=++version
  try{
   const d=await paperPost('/settlement',{...leg(),reference:val('clFinal')})
   if(id===version)result.innerHTML=pulseCards([['Exit value',money(d.exit)],['Net ₹',money(d.net)],['₹ per point',d.point],['Shares received (+) / owed (−)',d.shares],['Delivery cash ₹',money(d.deliveryCash)]])
  }catch(e){result.textContent=e.message}
 }
 draw()
}
function archiveTools(load){
 const box=document.createElement('section')
 $('mrPanel').closest('section').after(box)
 box.innerHTML=`<h2>Expired minute archive</h2><p>Uses the symbol and expiry above. Choose a session range and optional strike limits. Blank limits request all traded strikes. The local server checks each NSE session and caches verified Angel One bars. Downloads can take time. Missing data is never interpolated.</p><div class=row><label>From <input type=date id=arFrom></label><label>Through <input type=date id=arThrough></label>${field('arLow','Min strike')}${field('arHigh','Max strike')}<select id=arKind><option>Both</option><option>CE</option><option>PE</option></select><button id=arRun>Backfill</button><button id=arStop>Stop</button><button id=arContinue hidden>Resume previous batch</button></div><p id=arError></p><div id=arState></div><div class=row><input id=arSearch placeholder="Filter date or strike"><select id=arShow><option>All results</option><option>Full</option><option>Partial</option><option>Missing</option></select><button id=arExport>Coverage CSV</button></div><div id=arRows></div>`
 $('arFrom').value=$('arThrough').value=$('mrDate').value
 $('arLow').value=$('arHigh').value=$('mrStrike').value
 let timer
 async function refresh(body){
  clearTimeout(timer)
  try{
   const d=body?await paperPost('/backfill',body):await api('/backfill')
   if(!box.isConnected)return
   const rows=d.results||[]
   $('arError').textContent=''
   $('arRun').disabled=d.status==='Running'
   $('arStop').disabled=d.status!=='Running'
   const resume=$('arContinue')
   resume.hidden=!d.selection||!['Stopped','Interrupted','Rate limited'].includes(d.status)
   resume.onclick=()=>refresh({...d.selection,resume:true})
   if(!resume.hidden)resume.textContent='Resume '+d.symbol+' '+d.expiry+' · '+d.selection.start+' to '+d.selection.end
   if(d.status==='Rate limited')$('arError').textContent='Broker rate limit reached. Wait for the broker cooldown before resuming. Previously checked sessions will be skipped.'
   $('arState').textContent=d.status?[d.symbol,d.expiry,d.status,rows.length+' checked',rows.filter(r=>r[3]===375).length+' full sessions',rows.filter(r=>r[3]>0&&r[3]<375).length+' partial',rows.filter(r=>!r[3]).length+' missing',d.unavailable.length+' dates without readable archive'].join(' · '):'No batch yet'
   let displayed=[]
   function draw(){
    const query=$('arSearch').value.toUpperCase().trim(),mode=$('arShow').selectedIndex
    displayed=rows.filter(r=>r.slice(0,3).join(' ').includes(query)&&[true,r[3]===375,r[3]>0&&r[3]<375,!r[3]][mode])
    const scroll=$('arRows').firstChild?.nextSibling?.scrollTop||0
    $('arRows').innerHTML=rows.length?'<p>Click a recorded row to replay it. Counts refer to this batch only.</p>'+dataTable(['Day','Strike','Type','Minutes','Status'],displayed):''
    if($('arRows').lastChild)$('arRows').lastChild.scrollTop=scroll
   }
   $('arSearch').oninput=$('arShow').onchange=draw
   $('arExport').onclick=()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([['Symbol,Expiry,Session,Strike,Type,Minutes,Status',...displayed.map(r=>[d.symbol,d.expiry,...r].join(','))].join('\n')]))
    a.download='Orbit-coverage-'+d.expiry+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
   }
   draw()
   $('arRows').onclick=e=>{
    const tr=e.target.closest('tbody tr')
    if(!tr)return
    const [day,k,t,count]=displayed[tr.sectionRowIndex]
    if(!count)return
    $('mrSymbol').value=d.symbol;$('mrExpiry').value=d.expiry;$('mrDate').value=day;$('mrStrike').value=k;$('mrKind').value=t
    load();$('mrStatus').scrollIntoView()
   }
   if(d.status==='Running')timer=setTimeout(()=>{if(box.isConnected)refresh()},5000)
  }catch(e){if(box.isConnected)$('arError').textContent=e.message}
 }
 $('arRun').onclick=()=>refresh({symbol:$('mrSymbol').value.trim().toUpperCase(),expiry:$('mrExpiry').value,start:$('arFrom').value,end:$('arThrough').value,low:$('arLow').value,high:$('arHigh').value,kind:$('arKind').value})
 $('arStop').onclick=()=>refresh({stop:true})
 refresh()
}
function readMinuteBundle(text){
 const lines=text.trim().split(/\r?\n/)
 if(lines.shift().trim().toLowerCase()!=='symbol,expiry,strike,type,lot,timestamp,open,high,low,close,volume')throw Error('Invalid archive header.')
 const grouped=new Map()
 for(const line of lines){
  if(!line.trim())continue
  const [symbol,expiry,k,type,n,...bar]=line.split(',').map(x=>x.trim())
  const date=bar[0]?.slice(0,10),strike=Number(k),lot=Number(n)
  if(!/^[A-Z0-9&-]{1,25}$/.test(symbol)||!['CE','PE'].includes(type)||!Number.isSafeInteger(lot)||lot<1||!(strike>0&&Number.isFinite(strike))||![date,expiry].every(v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v)||date>expiry)throw Error('Check contract identity and session dates.')
  const id=[symbol,expiry,strike,type,date].join('|')
  if(!grouped.has(id))grouped.set(id,{id,symbol,expiry,strike,type,date,lot,rows:[]})
  const item=grouped.get(id)
  if(item.lot!==lot)throw Error('Changing lot size within one session.')
  item.rows.push(bar)
 }
 if(!grouped.size)throw Error('Empty CSV.')
 return [...grouped.values()].map(x=>({...x,rows:validMinutes(x.rows,x.date)}))
}
function localMinutes(panel,show){
 const el=document.createElement('details')
 panel.after(el)
 el.innerHTML='<summary>Licensed CSV library · multiple contracts and dates</summary><p>Local browser storage. Use a plain CSV with this header and IST minutes in ascending order per contract. Dates use YYYY-MM-DD. Files up to 25 MB. Existing sessions are preserved and only missing minutes are added. Imported data is separate from broker data and is not exchange verified.</p><code>symbol,expiry,strike,type,lot,timestamp,open,high,low,close,volume</code><p><input type=file accept=".csv" id=libFile><input id=libQuery placeholder="Filter symbol or expiry"></p><p id=libState></p><div id=libRows></div>'
 const state=$('libState'),box=$('libRows'),filter=$('libQuery')
 let db,keys=[]
 function draw(){
  const shown=keys.filter(k=>k.includes(filter.value.toUpperCase())).slice(0,200)
  box.innerHTML=dataTable(['Symbol','Expiry','Strike','Type','Session'],shown.map(k=>k.split('|')))
  box.onclick=e=>{
   const row=e.target.closest('tbody tr')
   if(!row)return
   const req=db.transaction('days').objectStore('days').get(shown[row.sectionRowIndex])
   req.onsuccess=()=>{if(el.isConnected)show(req.result)}
  }
 }
 function list(){
  const req=db.transaction('days').objectStore('days').getAllKeys()
  req.onsuccess=()=>{keys=req.result;state.textContent=keys.length+' imported sessions · first 200 matches shown. Click a row to play.';draw()}
 }
 filter.oninput=draw
 el.ontoggle=()=>{
  if(!el.open||db)return
  const req=indexedDB.open('orbitLicensedMinutes',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('days',{keyPath:'id'})
  req.onsuccess=()=>{db=req.result;list()}
  req.onerror=()=>state.textContent='Browser storage unavailable.'
 }
 $('libFile').onchange=async e=>{
  try{
   const file=e.target.files[0]
   if(!file||!db)return
   if(file.size>25*1024*1024)throw Error('Split the CSV into files below 25 MB.')
   const data=readMinuteBundle(await file.text())
   const tx=db.transaction('days','readwrite'),store=tx.objectStore('days')
   tx.oncomplete=list
   tx.onabort=()=>state.textContent='Import cancelled. Check storage and lot sizes.'
   for(const x of data){
    const req=store.get(x.id)
    req.onsuccess=()=>{
     const old=req.result
     if(old&&old.lot!==x.lot){tx.abort();return}
     if(old)x.rows=[...new Map([...x.rows,...old.rows].map(r=>[r[0],r])).values()].sort((a,b)=>a[0].localeCompare(b[0]))
     store.put(x)
    }
   }
  }catch(e){state.textContent=e.message}
 }
}
