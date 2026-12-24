const orbitStyle=document.createElement('style')
orbitStyle.textContent=`
#palette{background:#19304c;color:#82efd5;border-color:#36516f}
body.night{background:#091221;color:#d9e7fa;color-scheme:dark}
.night :is(section,article,.card,dialog,.scroll,table,thead,th,td,.hero,.tile,.panel,.grid>div){background:#101f34;color:#dce9fa;border-color:#29425e}
.night :is(input,select,button,textarea){background:#172c45;color:#e6efff;border-color:#38516e}
.night :is(p,small,footer,label,.muted){color:#adc3dd}
.night :is(button:hover,button.on,tr:hover td){color:#77f1d0;background:#1b3952}
.night :is(.up,a){color:#55e5bb}.night .down{color:#ff889a}
`
document.head.append(orbitStyle)
function orbitPalette(dark){
 document.body.classList.toggle('night',dark)
 $('palette').textContent=dark?'Light mode':'Dark mode'
}
orbitPalette(localStorage.orbitTheme==='night')
$('palette').onclick=()=>{
 const dark=!document.body.classList.contains('night')
 localStorage.orbitTheme=dark?'night':'light'
 orbitPalette(dark)
}
function recordedMinutes(){
 $('body').innerHTML=`<section class=hero><h2>Saved minutes</h2><p>Angel One equity ticks received by Orbit · 09:15–15:29 IST · stored locally every 10 seconds. Missing minutes stay blank. Recorded OHLC can differ from exchange candles.</p>
 <div class=row><input id=recSym value=RELIANCE aria-label="Symbol"><input id=recDay type=date aria-label="Session"><button id=recShow>Load</button><button id=recLatest>Latest saved day</button><button id=recCsv disabled>Export CSV</button></div>
 <p id=recInfo></p><div id=recTable></div></section>`
 const info=$('recInfo'),table=$('recTable'),date=$('recDay'),sym=$('recSym'),csv=$('recCsv')
 let seq=0,follow=true
 date.onchange=()=>{follow=!date.value}
 async function load(latest=false){
  const s=sym.value.trim().toUpperCase(),id=++seq
  csv.disabled=true
  table.replaceChildren()
  try{
   const d=await api('/saved-minutes?'+new URLSearchParams({s,date:follow?'':date.value}))
   if(id!==seq||!info.isConnected)return
   if(latest&&d.latest&&d.day!==d.latest.slice(0,10)){follow=false;date.value=d.latest.slice(0,10);return load()}
   date.value=d.day
   info.textContent=s+' · '+d.rows.length+' / 375 minutes · Last saved '+(d.latest||'none')+' · Queue across all stocks '+d.pending+(d.error?' · Storage error '+d.error:'')
   const head=['IST','Open','High','Low','Close']
   table.innerHTML=dataTable(head,d.rows)
   csv.disabled=!d.rows.length
   csv.onclick=()=>wideCSV(s+'-'+d.day,head,d.rows)
  }catch{info.textContent='Unable to read local recordings.'}
 }
 const today=document.createElement('button')
 today.textContent='Follow today'
 today.onclick=()=>{follow=true;load()}
 $('recShow').after(today)
 $('recShow').onclick=()=>load()
 $('recLatest').onclick=()=>load(true)
 load()
 const timer=setInterval(()=>{if(!info.isConnected)clearInterval(timer);else if(!document.hidden)load()},30000)
}
