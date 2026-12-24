let latestBook,firstEvent,knownState
const ist=ts=>new Date(ts).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})
const settings={qty:1,stop:1,target:2,trail:1.5,limit:2,loss:1000,cooldown:300}
async function submitRule(data){
 const res=await fetch('/rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!res.ok)throw Error('Select a mapped Angel One EQ symbol and check positive rule values.')
 latestBook=await res.json()
 displayBook()
}
function botView(){
 $('body').innerHTML='<section class=hero><div class=row><div><h2>Automation desk</h2>Local paper strategies and price alerts</div><b id=health class=push></b></div><p>Runs while Orbit server is on, even with the tab closed. Only fresh Angel One packets during regular market hours count. Use Angel One symbols only. Alerts sound on Windows and appear in the event log.</p></section><div class=pair><section><h2>New rule</h2><div class=row><input id=ticker list=symbols value=RELIANCE aria-label=Symbol><datalist id=symbols>'+universe.filter(r=>r[11]==='Angel One').map(r=>'<option value="'+r[0]+'">').join('')+'</datalist><select id=kind onchange="botFields()">'+['Above','Below','Rise %','Fall %','Breakout','Pullback','EMA cross','Trend + RSI','Channel breakout'].map(k=>'<option>'+k+'</option>').join('')+'</select></div><div id=params></div><p id=feedback></p>'+btn('Enable rule','createRule()',true)+'</section><section><h2>Running rules</h2><div id=rules></div></section></div><section><h2>Event log · IST</h2><div id=events class=scroll></div></section>'
 $('body').insertAdjacentHTML('afterbegin','<section id=tg>Checking Telegram…</section>')
 telegramStatus();botFields();displayBook();checkBook()
}
const advancedFields={fastN:['Fast bars',5],slowN:['Slow / channel bars',15],rsiN:['RSI bars',10],minRSI:['Min RSI',55],interval:['Sample minutes',1],hold:['Max hold min',45],startAt:['Start HHMM',930],endAt:['Last entry before HHMM',1500]}
function botFields(){
 let k=$('kind').value,bot=['Breakout','Pullback','EMA cross','Trend + RSI','Channel breakout'].includes(k)
 const advanced=['Trend + RSI','Channel breakout'].includes(k)
 $('params').innerHTML=advanced?'<p>Long-only paper simulation. First tick per interval, reset daily. '+(k==='Trend + RSI'?'Fast SMA crosses above slow SMA.':'Price exceeds the prior channel high and fast SMA.')+' Simple RSI must meet the minimum. Entry window in IST. Time and risk exits require fresh ticks.</p><div class=row>'+Object.entries(advancedFields).map(([id,[label,v]])=>field(id,label,v)).join('')+Object.keys(settings).map((key,i)=>field('bot'+key,['Units','Stop %','Target %','Trailing %','Entries/day','Daily loss INR','Cooldown sec'][i],settings[key])).join('')+'</div>':'<p>'+(bot?'Long-only paper simulation · '+(k==='EMA cross'?'9/21 EMA crossover using the first observed tick each minute, after 21 samples.':k==='Breakout'?'Cross above the entry level.':'Cross below the entry level.'):'One-shot alert · '+(k.includes('%')?'relative to the displayed snapshot at creation.':'first qualifying fresh price.'))+'</p><div class=row>'+(k==='EMA cross'?'':field('level',k.includes('%')?'Move %':'Level ₹'))+(bot?Object.keys(settings).map((key,i)=>field('bot'+key,['Units','Stop %','Target %','Trailing %','Entries/day','Daily loss ₹','Cooldown sec'][i],settings[key])).join(''):'')+'</div>'+(bot?'<p>Exit on first tick from 15:20 IST or on a risk trigger. Pausing freezes the simulation, including open positions. Fills exclude fees and slippage.</p>':'')
}
async function createRule(){
 let symbol=$('ticker').value.trim().toUpperCase(),kind=$('kind').value
 let data={...settings,symbol,kind,level:$('level')?val('level'):1,base:universe.find(r=>r[0]===symbol)?.[1]}
 for(let k in settings)if($('bot'+k))data[k]=val('bot'+k)
 if($('fastN')){
  for(const id in advancedFields)data[id]=val(id)
  if(data.fastN>=data.slowN||data.startAt>=data.endAt||data.interval*Math.max(data.slowN,data.rsiN)>=Math.floor(data.endAt/100)*60+data.endAt%100-555){$('feedback').textContent='Check fast < slow, session times and warm-up length.';return}
 }
 try{await submitRule(data);$('feedback').textContent='Enabled · '+symbol+' '+kind}catch(e){$('feedback').textContent=e.message}
}
function displayBook(){
 if(page!==13||!latestBook||!$('rules'))return
 $('health').textContent=knownState||'Checking stream…'
 $('rules').innerHTML=Object.values(latestBook.rules).map(r=>'<p><b>'+r.symbol+' · '+r.kind+' '+(r.interval?r.fastN+'/'+r.slowN+' RSI >= '+r.minRSI+' every '+r.interval+'m, '+r.startAt+' to '+r.endAt+' IST, hold '+r.hold+'m':r.kind==='EMA cross'?'':r.level)+'</b> · '+(r.active?'Enabled':'Off')+' '+btn(r.active?'Pause':'Rearm',"submitRule({action:'toggle',id:'"+r.id+"'})")+'<br><small>'+(r.base?'Base ₹'+r.base+' · ':'')+(r.entry?'Paper position '+r.qty+' @ ₹'+r.entry+' · ':'')+'Realised ₹'+money(r.pnl)+' · '+(r.ts?'Last tick '+ist(r.ts):'Waiting for a fresh tick')+'</small></p>').join('')||'No rules yet.'
 $('events').innerHTML='<table><tr><th>Time</th><th>Symbol</th><th>Rule</th><th>Event</th><th>Price ₹</th><th>Paper P&L ₹</th></tr>'+latestBook.events.map(e=>'<tr><td>'+ist(e.ts)+'</td><td>'+e.symbol+'</td><td>'+e.kind+'</td><td>'+e.reason+'</td><td>'+money(e.price)+'</td><td>'+money(e.pnl)+'</td></tr>').join('')+'</table>'
}
async function checkBook(){
 try{
 latestBook=await api('/rules')
 if(page===13){let d=await api('/ticks?s=SBIN');knownState=d.connected+' sockets · '+d.seen+' current · '+d.totalSeen+' / '+d.mapped+' seen since start'}
 let e=latestBook.events[0]
 if(e&&firstEvent!==undefined&&firstEvent!==e.id){$('alarm').textContent=e.symbol+' · '+e.reason+' ₹'+e.price+' · '+ist(e.ts)}
 firstEvent=e?.id||null
 displayBook()
 }catch{if($('health'))$('health').textContent='Server unavailable'}
}
setInterval(checkBook,5000);checkBook()
