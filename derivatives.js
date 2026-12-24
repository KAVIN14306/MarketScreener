function derivativesDesk(){
 $('body').innerHTML=`<section class=hero><strong>Derivatives desk · Paper only</strong><p>Angel One quotes · No broker orders. Each ticket is independent. Margin preview only. Expired positions require a paper settlement below. No funding or physical delivery.</p></section>
 <section><div class=row><select id=dxExchange><option>NFO</option><option>MCX</option></select><select id=dxKind><option value=FUT>Futures</option><option value=OPT>Options</option></select><input id=dxSearch placeholder="Symbol prefix" value=NIFTY><button id=dxFind>Find contracts</button><select id=dxContract aria-label="Contract"></select><button id=dxRefresh>Quote</button></div><p id=dxQuote></p><div class=row><select id=dxMode><option value=Manual>Manual paper fill</option><option value=Above>Bot · price ≥ level</option><option value=Below>Bot · price ≤ level</option><option value=Channel>Bot · channel breakout</option></select><select id=dxSide><option value=1>Long</option><option value=-1>Short</option></select>${field('dxlots','Lots',1)}${field('dxpoint','₹ / point / lot')}${field('dxfees','Round trip costs ₹',0)}</div>
 <div id=dxBot><p>Channel uses the first observed quote each minute against the previous N samples. Level rules can enter immediately. Re-entry requires a fresh qualifying quote after cooldown.</p><div class=row>${[['level','Entry level',0],['bars','Channel N',10],['stop','Stop %',2],['target','Target %',5],['trail','Trail %',3],['loss','Rule loss cap ₹',2000],['hold','Hold minutes',45],['limit','Total entries',2],['cooldown','Cooldown sec',120]].map(([id,l,v])=>field('dx'+id,l,v)).join('')}</div></div>
 <p>Point values come from the NFO lot size or Orbit’s MCX reference table. Verify contract specifications before simulation. Bots run while the local server is running. Polling can miss price moves. Risk exits need fresh quotes. No automatic session close.</p><button id=dxStart>Simulate entry</button> <span id=dxMsg role=status></span></section><section><h2>Paper positions & rules</h2><div id=dxRules></div><h2>Simulated fills · IST</h2><div id=dxFills></div></section>`
 const box=$('dxRules'),msg=$('dxMsg'),select=$('dxContract'),info=$('dxQuote')
 let contracts=[],ticket=0
 const selected=()=>contracts[select.selectedIndex]
 function toggle(){
  const manual=$('dxMode').value==='Manual'
  $('dxBot').hidden=manual
  $('dxStart').textContent=manual?'Simulate entry':'Arm paper bot'
  $('dxlevel').disabled=$('dxMode').value==='Channel'
  $('dxbars').disabled=$('dxMode').value!=='Channel'
 }
 async function quote(){
  const c=selected(),id=++ticket
  $('dxStart').disabled=true
  if(!c)return
  info.textContent='Checking quote…'
  try{
   const q=await api('/contract-quote?s='+c.key)
   if(!box.isConnected||id!==ticket)return
   info.textContent=c.symbol+' · '+c.expiry+' · lot '+c.lot+' · ₹'+money(q.price)+' · '+q.time+' IST · '+(q.fresh?'Fresh':'Stale · fills disabled')
   $('clPrice').value=q.price
   $('clPrice').dispatchEvent(new Event('input',{bubbles:true}))
   $('dxStart').disabled=!q.fresh
  }catch{if(id===ticket)info.textContent='No broker quote. Try a different contract or refresh.'}
 }
 function change(){
  const c=selected()
  $('dxpoint').disabled=!!c?.point
  $('clPrice').value=''
  $('dxpoint').value=c?.point||''
  quote()
 }
 async function find(){
  const id=++ticket
  contracts=[];select.replaceChildren();$('dxStart').disabled=true
  info.textContent='Reading contract directory…'
  try{
   const result=await api('/contracts?exchange='+$('dxExchange').value+'&kind='+$('dxKind').value+'&s='+encodeURIComponent($('dxSearch').value))
   if(id!==ticket||!box.isConnected)return
   contracts=result
   select.replaceChildren(...contracts.map(c=>new Option(c.symbol,c.key)))
   if(!contracts.length){info.textContent='No matching contracts';return}
   change()
  }catch{info.textContent='Directory unavailable'}
 }
 function render(book){
  if(!box.isConnected)return
  const rules=Object.values(book.rules).reverse()
  box.innerHTML=rules.map(r=>{
   const open=r.entry!=null,pnl=open?(r.price-r.entry)*r.side*r.point*r.lots-r.fees:0
   const expired=r.contract.expiry<new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'})
   const settle=open&&expired?'<p>Expired · final underlying or futures reference required</p>'+(r.contract.exchange==='NFO'?'<button data-action="settle" data-official="yes" data-id="'+r.id+'">Settle with NSE final</button>':'')+'<button data-action="settle" data-id="'+r.id+'">Manual paper settlement</button>':''
   return '<section>'+settle+'<b>'+safeText(r.contract.symbol)+' · '+r.mode+' · '+(r.side>0?'Long ':'Short ')+r.lots+' lots</b> · '+(open?'Entry ₹'+money(r.entry)+' · Mark ₹'+money(r.price)+' · Open P&L ₹'+money(pnl):r.active?'Waiting':'Finished')+' · Realised ₹'+money(r.net)+'<p>'+safeText(r.status)+(r.settlement?' · Reference ₹'+money(r.settlement.reference)+' · Exit ₹'+money(r.settlement.exit)+' · Share obligation '+r.settlement.shares+' · Delivery cash ₹'+money(r.settlement.deliveryCash):'')+' · '+r.count+' entries · ₹'+money(r.point)+'/point/lot'+(r.mode==='Manual'?'':' · level '+r.level+' · SL '+r.stop+'% · target '+r.target+'% · trail '+r.trail+'%')+'</p>'+(r.active&&!expired?'<button data-id="'+r.id+'" data-action="'+(open?'close':'stop')+'">'+(open?'Exit & stop':'Stop bot')+'</button>':'')+'</section>'
  }).join('')||'No simulated contracts yet.'
  $('dxFills').innerHTML=dataTable(['Time','Contract','Event','Signed lots','Price ₹','Net ₹','Ticket'],book.fills.map(r=>[...r.slice(0,6),r[6].slice(0,8)]))
 }
 async function send(payload){
  msg.textContent='Checking…'
  try{
   const r=await fetch('/paper-derivatives',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
   if(!r.ok)throw Error()
   render(await r.json());msg.textContent='Paper ledger updated'
  }catch{msg.textContent='No confirmation. Check ledger, contract, fresh quote, multiplier and positive limits.'}
 }
 $('dxStart').onclick=async e=>{
  const c=selected()
  if(!c)return
  const payload={action:'start',key:c.key,symbol:c.symbol,side:val('dxSide'),mode:$('dxMode').value}
  for(const k of ['point','lots','fees','level','bars','stop','target','trail','loss','hold','limit','cooldown'])payload[k]=val('dx'+k)
  if(payload.point<=0){msg.textContent='Enter the verified ₹ per point per lot.';return}
  e.target.disabled=true;await send(payload);if(box.isConnected)quote()
 }
 box.onclick=e=>{
  const d={...e.target.dataset}
  if(!d.id)return
  if(d.action==='settle'){
   if(!d.official){
    const ref=Number(prompt('Final reference price for this simulation (underlying for options). No physical delivery.'))
    if(!(ref>0))return
    d.reference=ref
   }
   if(!confirm('Close this expired paper position using '+(d.official?'NSE settlement data':d.reference)+'? This records a simulated fill.'))return
  }
  send(d)
 }
 $('dxMode').onchange=toggle;select.onchange=change;$('dxRefresh').onclick=quote;$('dxFind').onclick=find
 $('dxExchange').onchange=()=>{$('dxSearch').value=$('dxExchange').value==='MCX'?'GOLD':'NIFTY';find()}
 $('dxKind').onchange=find
 $('dxSearch').oninput=()=>{ticket++;select.replaceChildren();contracts=[];$('dxStart').disabled=true;info.textContent='Click Find contracts. Up to 100 matches.'}
 async function poll(){
  try{render(await api('/paper-derivatives'))}catch{msg.textContent='Ledger unavailable'}
  if(box.isConnected)setTimeout(()=>{if(box.isConnected)poll()},7000)
 }
 clearingTools(selected);toggle();find();poll()
}
function validMinutes(rows,date){
 if(!rows.length||rows.length>375)throw Error('Expected 1–375 bars.')
 let last=''
 return rows.map(r=>{
  const ts=r[0],nums=r.slice(1).map(Number),[o,h,l,c,v]=nums
  if(r.length!==6||r.some(x=>x==null||String(x).trim()==='')||ts<=last||ts.slice(0,10)!==date||!/^\d{4}-\d\d-\d\d \d\d:[0-5]\d$/.test(ts)||ts.slice(11)<'09:15'||ts.slice(11)>'15:29'||!nums.every(Number.isFinite)||l<=0||v<0||h<Math.max(o,c)||l>Math.min(o,c))throw Error('Invalid or unordered one-minute OHLCV data. Check the date and IST timestamps.')
  last=ts
  return [ts,...nums]
 })
}
function minuteDesk(seed){
 const defaults=seed||{symbol:'NIFTY',expiry:'2026-12-22',date:'2026-12-22',strike:25500,kind:'CE',lot:65}
 $('body').innerHTML=`<section class=hero><strong>One-minute replay</strong><p>Resolve the contract from the selected NSE session. Replay only recorded bars. Missing minutes are skipped. No live orders.</p></section>
 <section><div class=row><input id=mrSymbol aria-label="Underlying" style="width:120px"><label>Expiry <input id=mrExpiry type=date></label>${field('mrStrike','Strike',defaults.strike)}<select id=mrKind><option>CE</option><option>PE</option></select><label>Session <input type=date id=mrDate></label><button id=mrLoad>Load minutes</button></div>
 <details><summary>Import your own minute CSV</summary><p>One contract for the selected session, ascending rows. CSV header timestamp,open,high,low,close,volume. Timestamp format YYYY-MM-DD HH:MM in IST. Verify symbol, expiry and lot size yourself. Files stay in this browser.</p>${field('mrLot','CSV lot size',defaults.lot)}<input type=file id=mrFile accept=".csv"></details><p id=mrStatus role=status></p><div id=mrPanel></div></section>`
 const panel=$('mrPanel'),status=$('mrStatus')
 for(const [k,v] of Object.entries(defaults))$('mr'+k[0].toUpperCase()+k.slice(1)).value=v
 let revision=0,timer
 function stop(){clearInterval(timer);timer=null;if(panel.isConnected&&$('mrPlay'))$('mrPlay').textContent='Play'}
 function reset(){revision++;stop();panel.innerHTML='';status.textContent='Load the selected session.'}
 for(const k of ['Symbol','Expiry','Strike','Kind','Date','Lot'])$('mr'+k).oninput=reset
 async function load(file){
  reset()
  const ticket=revision,date=$('mrDate').value,expiry=$('mrExpiry').value,s=$('mrSymbol').value.trim().toUpperCase(),strike=val('mrStrike'),kind=$('mrKind').value
  status.textContent='Looking up recorded minutes…'
  try{
   if(!date||!expiry||date>expiry||strike<=0||!s)throw Error('Verify symbol, dates and strike.')
   let d
   if(file){
    if(file.size>1000000)throw Error('CSV exceeds 1 MB.')
    const lines=(await file.text()).trim().split(/\r?\n/)
    if(lines.shift().trim().toLowerCase()!=='timestamp,open,high,low,close,volume')throw Error('Check the CSV header.')
    d={lot:val('mrLot'),rows:lines.map(line=>line.split(',').map(v=>v.trim()))}
   }else d=await api('/minute-day?'+new URLSearchParams({s,expiry,date,strike,kind})).catch(()=>{throw Error('No matching traded contract or archive unavailable. Try another date or import CSV.')})
   if(ticket!==revision||!panel.isConnected)return
   if(d.error)throw Error(d.error)
   const rows=validMinutes(d.rows,date),lot=d.lot
   if(!Number.isSafeInteger(lot)||lot<=0)throw Error('Invalid lot size.')
   status.textContent=s+' '+strike+kind+' · '+expiry+' · '+date+' · '+rows.length+' / 375 regular-session bars · '+(file?'User CSV':'Angel One / NSE session token')+' · lot '+lot
   replay(rows,lot)
  }catch(e){if(ticket===revision)status.textContent=e.message}
 }
 function replay(rows,lot){
  let i=0,open=null,net=0,events=[]
  panel.innerHTML=`<div class=row><button id=mrPlay>Play</button><button id=mrStep>Next bar</button><button id=mrReset>Restart</button><select id=mrSpeed><option value=1000>1×</option><option value=250>4×</option><option value=100>10×</option></select><input id=mrRange aria-label="Replay bar" type=range min=0 max=${rows.length-1} value=0 style="flex:1"></div><div class=row><label>Jump to IST <input id=mrSeek type=time min=09:15 max=15:29 value=09:15></label><button id=mrJump>Go</button><button id=mrExport>Export practice trades</button><span id=mrNote role=status></span></div><div id=mrStrip aria-label="Recorded minutes across the trading session"></div><p id=mrBar></p><div style="max-width:800px" id=mrChart></div><div class=row>${field('mrLots','Lots',1)}${field('mrCost','Round trip ₹',0)}<button id=mrBuy>Long</button><button id=mrSell>Short</button><button id=mrExit>Exit</button></div><p>Simulated fills use the next recorded open. Seeking or restarting clears practice trades. Any position left at the last bar is marked at its close.</p><div id=mrBook></div>`
  const chartBox=$('mrChart')
  const gaps=minuteWindows(rows)
  const keys=new Map(rows.map((r,j)=>[r[0].slice(-5),j]))
  const strip=$('mrStrip')
  for(let m=555;m<930;m++){
   const t=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
   const slot=document.createElement('i')
   slot.title=t+(keys.has(t)?' recorded':' unavailable')
   if(keys.has(t)){slot.className='recorded';slot.onclick=()=>seek(keys.get(t))}
   strip.append(slot)
  }
  $('mrJump').onclick=()=>{
   const time=$('mrSeek').value
   stop()
   if(!keys.has(time))return $('mrNote').textContent='No bar at that time. Position unchanged.'
   seek(keys.get(time))
  }
  $('mrExport').onclick=()=>wideCSV('orbit-replay-'+rows[0][0].slice(0,10),['IST','Action','Price','Net INR'],events)

  if(gaps.length)chartBox.insertAdjacentHTML('afterend','<details><summary>'+gaps.length+' gaps · '+(375-rows.length)+' unobserved minutes (includes possible no-trade periods)</summary>'+dataTable(['From IST','Through IST','Minutes'],gaps)+'</details>')
  function draw(){
   const [time,o,h,l,c,v]=rows[i],last=i===rows.length-1
   $('mrRange').value=i
   $('mrExport').disabled=!events.length
   strip.querySelector('.current')?.classList.remove('current')
   const [hour,minute]=time.slice(-5).split(':').map(Number)
   strip.children[hour*60+minute-555].classList.add('current')
   $('mrNote').textContent='Bar '+(i+1)+' / '+rows.length+' | '+(375-rows.length)+' unobserved minutes'

   $('mrBar').textContent=time+' IST · O '+money(o)+' H '+money(h)+' L '+money(l)+' C '+money(c)+' Vol '+num(v)
   chartBox.innerHTML=replayCandles(rows.slice(0,i+1))
   $('mrSell').disabled=$('mrBuy').disabled=!!open||last
   $('mrExit').disabled=!open||last
   $('mrStep').disabled=$('mrPlay').disabled=last
   $('mrBook').innerHTML=pulseCards([['Realised ₹',money(net)],['Open units',open?.units||0],['Open P&L ₹',money(open?(c-open.p)*open.units-open.fee:0)]])+dataTable(['Minute','Fill','Open ₹','Net ₹'],events)
   if(last)stop()
  }
  function advance(){if(!chartBox.isConnected)return stop();if(i<rows.length-1)i++;draw()}
  $('mrPlay').onclick=()=>{if(timer)return stop();$('mrPlay').textContent='Pause';timer=setInterval(advance,val('mrSpeed'))}
  $('mrStep').onclick=()=>{stop();advance()};$('mrSpeed').onchange=stop
  function seek(j){stop();i=j;net=0;open=null;events=[];draw()}
  $('mrRange').oninput=()=>seek(val('mrRange'));$('mrReset').onclick=()=>seek(0)
  function trade(side){
   stop()
   const n=val('mrLots'),fee=val('mrCost')
   if(side&&(!Number.isSafeInteger(n)||n<1||n>1000||fee<0))return $('mrBar').textContent='Check lots and costs.'
   const [time,p]=rows[++i]
   if(side){open={units:n*lot*side,p,fee};events.push([time,side>0?'Long':'Short',p,null])}
   else{const pnl=(p-open.p)*open.units-open.fee;events.push([time,'Exit',p,+pnl.toFixed(2)]);net+=pnl;open=null}
   draw()
  }
  $('mrBuy').onclick=()=>trade(1);$('mrSell').onclick=()=>trade(-1);$('mrExit').onclick=()=>trade(0)
  draw()
 }
 $('mrLoad').onclick=()=>load()
 $('mrFile').onchange=e=>{if(e.target.files[0])load(e.target.files[0])}
 archiveTools(load)
 localMinutes(panel,d=>{
  reset()
  for(const [k,v] of Object.entries({Symbol:d.symbol,Expiry:d.expiry,Date:d.date,Strike:d.strike,Kind:d.type,Lot:d.lot}))$('mr'+k).value=v
  status.textContent=d.id.split('|').join(' / ')+' · Local CSV · '+d.rows.length+' minutes'
  replay(d.rows,d.lot);status.scrollIntoView()
 })
 load()
}
if(typeof module!=='undefined')module.exports={validMinutes}
