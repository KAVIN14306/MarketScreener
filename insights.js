async function marketLab(fo=false,date=''){
 const host=$('body')
 host.innerHTML='<section class=hero><div class=row><button id=cashLab>Delivery & momentum</button><button id=foLab>Futures & options</button><button id=rotateLab>Sector rotation & P/E</button><b class=push id=asOf>Reading NSE archives…</b></div><p id=breadth></p></section><section id=labResults></section>'
 const panel=$('labResults')
 $('rotateLab').onclick=()=>rotationLab(panel)
 $('cashLab').onclick=()=>marketLab()
 $('foLab').onclick=()=>marketLab(true)
 let d
 try{
  d=await api('/desk?s='+(fo?'fo':'equity:'+date))
  if(!d.rows?.length)throw Error()
 }catch{if(panel.isConnected)$('asOf').textContent='Archive unavailable · select a tab to retry';return}
 if(!panel.isConnected)return
 $('asOf').textContent='NSE close · '+d.date
 const cols=fo?['Symbol','Expiry','Future ₹','Day %','OI','Δ OI','Δ OI %','Positioning','Call OI','Put OI','PCR','Max pain']:['Symbol','Close ₹','Day %','Delivery %','Volume','Vol ×50','5 bars %','21 bars %','63 bars %','RS rank','RSI 14','55-bar range','Candle','Stage 2 trend','Bars','20D delivery %','Prior 55 high','252 high','252 low','Day high','Day low','252 bars %','126 bars %']
 const filters=fo?['Long buildup','Short buildup','Long unwinding','Short covering'].map(v=>[v,r=>r[7]===v]):[
 ['Delivery ≥ 70%',r=>r[3]>=70],['Volume ≥ 2×',r=>r[5]>=2],['RS leaders',r=>r[9]>=90],['RSI ≥ 70',r=>r[10]>=70],['RSI ≤ 30',r=>r[10]!=null&&r[10]<=30],['Breakouts',r=>r[11]==='Breakout'],['Breakdowns',r=>r[11]==='Breakdown'],['Breakout + volume',r=>r[11]==='Breakout'&&r[5]>=2],['Stage 2 trend',r=>r[13]==='Yes'],['Stage 2 + bullish',r=>r[13]==='Yes'&&r[12]==='Bull'],['Hammer',r=>r[12]==='Hammer'],['Doji',r=>r[12]==='Doji']]
 const periods=fo?[...new Set(d.rows.map(r=>r[1]))].sort():d.dates.slice().reverse()
 const opts=a=>a.map(v=>'<option>'+safeText(v)+'</option>').join('')
 const numeric=cols.map((v,i)=>i).filter(i=>fo?i>1&&i!==7:i>0&&(i<11||i>=14))
 panel.innerHTML='<div class=row><label>'+(fo?'Expiry':'Time machine')+' <select id=periodLab>'+opts(periods)+'</select></label><input id=labSymbol placeholder="Find symbol"><select id=labPreset><option>All signals</option>'+opts(filters.map(x=>x[0]))+'</select><button id=exportLab class=push>Export CSV</button></div><div class=row style="margin:16px 0"><select id=metricLab>'+opts(numeric.map(i=>cols[i]))+'</select>'+field('labMin','Min')+field('labMax','Max')+'<b class=push id=labCount></b><button id=labBack>Previous</button><button id=labNext>Next</button></div><div id=labRows></div><p>'+(fo?'Traded futures only. Positioning is inferred from price and OI changes. PCR uses total put / call OI across strikes for the same expiry.':'EQ, BE and BZ · unadjusted prices. Missing sessions and corporate actions can distort signals. RS ranks 63-bar returns. RSI uses simple 14-bar gains and losses. Stage 2 trend requires close above stacked 50, 150 and 200-bar averages with the 200 rising over 22 bars. Dashes indicate unavailable data.')+'</p>'
 if(!fo)$('periodLab').value=d.date
 const key=fo?'orbitFuturesRules':'orbitEquityRules'
 const saved=JSON.parse(localStorage.getItem(key)||'[]')
 let rules=[]
 const tools=document.createElement('div')
 tools.innerHTML='<div class=row><button id=addRule>Add range</button><button id=clearRules>Clear ranges</button><input id=ruleName placeholder="Screen name" maxlength=45><button id=saveRules>Save screen</button><select id=savedRules></select><button id=deleteRules>Delete saved</button></div><p id=ruleList></p>'
 panel.insertBefore(tools,$('labRows'))
 function refreshMenu(){
  $('savedRules').replaceChildren(new Option('Saved screens',''),...saved.map((x,i)=>new Option(x.name,i)))
 }
 refreshMenu()
 function resetRange(){
  $('labMin').value=$('labMax').value=''
  start=0;draw()
 }
 $('addRule').onclick=()=>{
  const lo=$('labMin').value,hi=$('labMax').value
  if(lo||hi){
   rules.push([numeric[$('metricLab').selectedIndex],lo,hi])
   resetRange()
  }
 }
 $('clearRules').onclick=()=>{rules=[];resetRange()}
 $('saveRules').onclick=()=>{
  const name=$('ruleName').value.trim()
  if(!name)return $('ruleName').focus()
  $('addRule').click()
  const record={name,rules:rules.slice(),preset:$('labPreset').selectedIndex}
  const i=saved.findIndex(x=>x.name===name)
  if(i<0)saved.push(record)
  else saved[i]=record
  localStorage.setItem(key,JSON.stringify(saved))
  refreshMenu()
  $('savedRules').value=String(saved.indexOf(record))
 }
 $('savedRules').onchange=()=>{
  const x=saved[$('savedRules').value]
  if(!x)return
  rules=x.rules.slice()
  $('ruleName').value=x.name
  $('labPreset').selectedIndex=x.preset
  resetRange()
 }
 $('deleteRules').onclick=()=>{
  if($('savedRules').value==='')return
  saved.splice(val('savedRules'),1)
  localStorage.setItem(key,JSON.stringify(saved));refreshMenu()
 }
 let sort=4,dir=-1,start=0,rows
 function draw(){
  $('ruleList').textContent=rules.map(([i,l,h])=>cols[i]+' '+(l?'≥ '+l:'')+(h?' ≤ '+h:'')).join('  AND  ')
  const base=fo?d.rows.filter(r=>r[1]===$('periodLab').value):d.rows
  const count=f=>base.filter(f).length
  const up=count(r=>r[2]>0),down=count(r=>r[2]<0)
  $('breadth').innerHTML=fo?filters.map(([v,f])=>v+' <b>'+count(f)+'</b>').join(' · '):'<b class=up>'+up+' advancing</b> · '+down+' declining · '+(base.length-up-down)+' flat or unavailable · '+count(r=>r[11]==='Breakout')+' breakouts<div style="margin-top:12px;height:6px;border-radius:6px;background:linear-gradient(to right,#25ccaa '+100*up/Math.max(1,up+down)+'%,#f07480 0)"></div>'
  const test=filters[$('labPreset').selectedIndex-1]?.[1],q=$('labSymbol').value.trim().toUpperCase(),k=numeric[$('metricLab').selectedIndex]
  rows=base.filter(r=>r[0].includes(q)&&(!test||test(r))&&(!$('labMin').value||r[k]!=null&&r[k]>=val('labMin'))&&(!$('labMax').value||r[k]!=null&&r[k]<=val('labMax')))
  rows=rows.filter(r=>rules.every(([i,l,h])=>r[i]!=null&&(!l||r[i]>=+l)&&(!h||r[i]<=+h)))
  rows.sort((a,b)=>a[sort]==null?b[sort]==null?0:1:b[sort]==null?-1:dir*(typeof a[sort]==='string'?a[sort].localeCompare(b[sort]):a[sort]-b[sort]))
  $('labCount').textContent=rows.length?(start+1)+' – '+Math.min(start+100,rows.length)+' of '+rows.length:'No matches'
  $('labBack').disabled=!start
  $('labNext').disabled=start+100>=rows.length
  $('labRows').innerHTML=dataTable(cols.map((v,i)=>v+(i===sort?(dir>0?' ↑':' ↓'):'')),rows.slice(start,start+100).map(r=>r.map(v=>typeof v==='number'?num(v):v)))
 }
 panel.oninput=e=>{
  if(!fo&&e.target.id==='periodLab')return marketLab(false,e.target.value)
  start=0;draw()
 }
 $('labRows').onclick=e=>{let h=e.target.closest('th');if(h){dir=sort===h.cellIndex?-dir:-1;sort=h.cellIndex;start=0;draw()}}
 $('labBack').onclick=()=>{start-=100;draw()}
 $('labNext').onclick=()=>{start+=100;draw()}
 $('exportLab').onclick=()=>{
  const a=document.createElement('a')
  a.download='Orbit-'+d.date+(fo?'-futures':'-equities')+'.csv'
  a.href=URL.createObjectURL(new Blob([[cols,...rows].map(r=>r.join(',')).join('\n')]))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 draw()
}

async function rotationLab(old){
 if(!old.isConnected)return
 const panel=document.createElement('section')
 old.replaceWith(panel)
 $('rotateLab').onclick=()=>rotationLab(panel)
 $('breadth').textContent='Trailing returns by trading session · select a row for valuation and monthly returns.'
 panel.innerHTML='<div id=rotationRows></div><div id=valuation></div>'
 const series={},rows=[],names=['Nifty 50','Nifty Bank','Nifty IT','Nifty Pharma','Nifty Auto','Nifty Metal','Nifty FMCG','Nifty Realty','Nifty Energy','Nifty Media','Nifty PSU Bank','Nifty Financial Services']
 function show(name){
  const trail=sectorTrail(series[name],series['Nifty 50']||[])
  let data=series[name],pe=data.filter(r=>r[2]>0),months=new Map()
  for(let [date,close] of data)months.set(date.slice(0,7),close)
  const m=[...months],last=data.at(-1)[2]
  $('valuation').innerHTML='<h2>'+name+' · P/E history</h2>'+(pe.length>1?'<p>'+safeText(pe[0][0])+' — '+safeText(pe.at(-1)[0])+' · '+pe.length+' observations'+(last>0?' · '+Math.round(100*pe.filter(r=>r[2]<=last).length/pe.length)+'% at or below current P/E':'')+'</p><div style="max-width:760px">'+chart(pe.map(r=>+r[2]),true)+'</div>':'No P/E series')+'<h3>Monthly returns · latest month through last close</h3>'+dataTable(['Month','Close','Return %'],m.slice(1).map(([date,c],i)=>[date,money(c),money(100*(c/m[i][1]-1))]).reverse())
  if(name!=='Nifty 50'&&trail.length)$('valuation').insertAdjacentHTML('afterbegin','<h3>'+safeText(name)+' vs Nifty 50</h3><p>Ratio returns on shared session dates. Positive 63D and 21D means leading, both negative means lagging. A change in sign on the shorter window indicates improving or weakening.</p>'+dataTable(['Date','Rotation','21D relative %','63D relative %'],trail))
 }
 panel.onclick=e=>{let row=e.target.closest('#rotationRows tbody tr');if(row)show(row.cells[0].textContent)}
 for(let name of names){
  if(!panel.isConnected)return
  $('asOf').textContent='Loading '+name
  try{
   const data=await api('/desk?s=index:'+encodeURIComponent(name))
   if(!panel.isConnected)return
   const [date,c,pe]=data.at(-1)
   series[name]=data
   rows.push([name,date,...[5,21,63,126].map(n=>data.length>n?+(100*(c/data.at(-1-n)[1]-1)).toFixed(2):null),pe,name==='Nifty 50'?'Benchmark':sectorTrail(data,series['Nifty 50']||[])[0]?.[1]])
   rows.sort((a,b)=>(b[3]??-Infinity)-(a[3]??-Infinity))
   $('rotationRows').innerHTML=dataTable(['Index','Close date','5D %','21D % ↓','63D %','126D %','P/E','Rotation'],rows)
   if(rows.length===1)show(name)
  }catch{}
 }
 if(panel.isConnected)$('asOf').textContent=rows.length+' / '+names.length+' indices · NSE Bhavcopy'
}

function pairedStrikes(c){
 const strikes=new Map()
 c.rows.forEach(([k,t,,price,oi],i)=>{
  if(!strikes.has(k))strikes.set(k,{k})
  strikes.get(k)[t]={price,oi,token:c.tokens[i]}
 })
 return [...strikes.values()].filter(x=>x.CE&&x.PE).sort((a,b)=>a.k-b.k)
}
function combinedBars(call,put){
 const other=new Map(put.map(r=>[r[0],r[4]]))
 return call.filter(r=>Number.isFinite(r[4])&&Number.isFinite(other.get(r[0]))).map(r=>[r[0],r[4]+other.get(r[0])])
}
function strikeView(c){
 const panel=$('oiPanel'),pairs=pairedStrikes(c)
 if(!pairs.length){panel.textContent='No matching call and put strikes.';return}
 const max=Math.max(1,...pairs.flatMap(x=>[x.CE.oi||0,x.PE.oi||0]))
 const atm=pairs.reduce((a,b)=>Math.abs(a.k-c.spot)<=Math.abs(b.k-c.spot)?a:b)
 const bar=(v,color,right)=>'<div style="width:100%;background:#8396af18"><div style="height:7px;background:'+color+';width:'+100*(v||0)/max+'%;margin-left:'+(right?'auto':'0')+'"></div></div>'
 panel.innerHTML='<section><h2>Open interest by strike</h2><small>Angel One · paired contracts near spot · select a strike for the combined premium</small><div style="max-height:295px;overflow:auto;margin:14px 0">'+pairs.map(({k,CE,PE},i)=>'<button data-pair="'+i+'" style="display:grid;grid-template-columns:1fr 2fr 1fr 2fr 1fr;gap:10px;width:100%;align-items:center"><span class=down>CE '+money(CE.oi)+'</span>'+bar(CE.oi,'#e5617a',true)+'<b>'+k+(k===atm.k?' ATM':'')+'</b>'+bar(PE.oi,'#14b394',false)+'<span class=up>PE '+money(PE.oi)+'</span></button>').join('')+'</div><div id=straddle></div></section>'
 function select({k,CE,PE}){
  const el=$('straddle')
  el.innerHTML='<div class=row><strong>'+k+' straddle · ₹'+money(CE.price==null||PE.price==null?null:CE.price+PE.price)+'</strong><button id=combined>Load 5-minute chart</button></div><div id=combinedChart></div>'
  $('combined').onclick=async e=>{
   e.target.disabled=true
   const target=$('combinedChart')
   target.textContent='Matching call and put candles…'
   try{
    const a=await api('/replay?s='+encodeURIComponent(CE.token))
    await new Promise(resolve=>setTimeout(resolve,1500))
    if(!target.isConnected)return
    const b=await api('/replay?s='+encodeURIComponent(PE.token))
    const rows=combinedBars(a,b)
    if(rows.length<2)throw Error()
    target.innerHTML='<p>'+safeText(rows[0][0])+' — '+safeText(rows.at(-1)[0])+' IST · '+rows.length+' matched closes · latest ₹'+money(rows.at(-1)[1])+'</p>'+chart(rows.map(r=>r[1]),true)
   }catch{target.textContent='Insufficient matching candles or broker unavailable.'}
   finally{e.target.disabled=false}
  }
 }
 panel.onclick=e=>{const b=e.target.closest('[data-pair]');if(b)select(pairs[+b.dataset.pair])}
 select(atm)
}
