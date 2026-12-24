function wideCSV(name,header,rows){
 const csv=[header,...rows].map(row=>row.map(x=>{
  let s=String(x??'')
  if(typeof x==='string'&&/^[=+@-]/.test(s))s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
 a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function wideOI(){
 $('body').innerHTML=`<section class=hero><h2>Intraday open interest</h2><div class=row>
 <select id=woDay><option value="">Latest session</option></select>
 <select id=woBase><option value=previous>Since previous snapshot</option><option value=open>Since first snapshot</option></select>
 <button id=woRefresh>Refresh</button></div><div id=woStats></div></section>
 <section><p>Angel One · nearest futures and one nearest-expiry call / put pair per underlying, selected by futures price. Sequential snapshots during the trading session, about five minutes apart. Changes require the same contract and a newer feed timestamp. Classification uses futures price and OI changes.</p>
 <div class=row><input placeholder="Filter symbol" id=woFind><select id=woType><option>All</option><option>Long build</option><option>Short build</option><option>Long unwind</option><option>Short covering</option><option>Flat</option><option>No baseline</option></select>
 <select id=woSort><option>Absolute futures OI change</option><option>Call OI</option><option>Put OI</option><option>Symbol</option><option>Futures OI growth %</option><option>Futures OI contraction %</option></select>
 <select id=woMetric><option value=3>Futures OI</option><option value=7>Call OI</option><option value=8>Put OI</option><option value=2>Futures price</option></select>
 <button id=woCSV>Export CSV</button></div>
 <div id=woTrace></div><p id=woNote></p><div id=woGrid></div></section>`
 const grid=$('woGrid'),stats=$('woStats'),note=$('woNote'),day=$('woDay'),trace=$('woTrace')
 const head=['Symbol','Buildup','Future','Δ price','Fut OI','Δ OI','Δ OI %','Strike','CE OI','Δ CE','PE OI','Δ PE','Pair PCR','Future expiry','Option expiry','Future IST','CE IST','PE IST']
 let data,shown=[],ticket=0,chosen=''
 const stamp=k=>k.slice(0,4)+'-'+k.slice(4,6)+'-'+k.slice(6)
 function render(){
  if(!data?.rows.length)return
  const term=$('woFind').value.trim().toUpperCase(),mode=$('woType').value,sort=$('woSort').selectedIndex
  const pctOI=r=>r[12]!=null&&r[3]-r[12]>0?+(100*r[12]/(r[3]-r[12])).toFixed(2):null
  const metric=r=>sort>=4?(pctOI(r)==null?-Infinity:(sort===4?1:-1)*pctOI(r)):sort===0?Math.abs(r[12]??0):r[sort+6]??-1
  shown=data.rows.filter(r=>r[0].includes(term)&&(mode==='All'||r[15]===mode)).sort((a,b)=>sort===3?a[0].localeCompare(b[0]):metric(b)-metric(a)).map(r=>[r[0],r[15],r[2],r[11],r[3],r[12],pctOI(r),r[6],r[7],r[13],r[8],r[14],r[7]>0&&r[8]!=null?+(r[8]/r[7]).toFixed(3):null,r[1],r[5],r[4],r[9],r[10]])
  note.textContent=shown.length+' matches · select a row for the session timeline'
  grid.innerHTML=dataTable(head,shown.map(row=>row.map(x=>typeof x==='number'?num(x):x)))
 }
 async function load(){
  const id=++ticket
  stats.textContent='Reading snapshots…'
  try{
   const d=await api('/oi-market?'+new URLSearchParams({date:day.value,base:$('woBase').value}))
   if(!grid.isConnected||id!==ticket)return
   data=d
   if(!d.rows.length){stats.textContent='Waiting for the first market session sample.';return}
   const current=day.value
   day.length=1;for(const k of d.days)day.add(new Option(stamp(k),k))
   day.value=current
   const old=Date.now()-Date.parse(d.end.replace(' ','T')+'+05:30')>600000
   const changed=d.rows.filter(r=>r[12]!=null)
   const higher=changed.filter(r=>r[12]>0).length,lower=changed.filter(r=>r[12]<0).length
   const breadth=changed.length?'<div style="display:flex;height:9px;border-radius:5px;overflow:hidden;background:#8994a535"><div style="background:#00a57c;width:'+100*higher/changed.length+'%"></div><div style="background:#e66176;width:'+100*lower/changed.length+'%"></div></div><p>Futures OI · '+higher+' rising · '+lower+' falling · '+(changed.length-higher-lower)+' unchanged · '+(d.rows.length-changed.length)+' without a comparable quote</p>':''
   stats.innerHTML=pulseCards([['Futures',d.rows.length+' / '+d.total],['Both legs',d.rows.filter(r=>r[7]!=null&&r[8]!=null).length],['Long build',d.rows.filter(r=>r[15]==='Long build').length],['Short build',d.rows.filter(r=>r[15]==='Short build').length]])+
    breadth+'<p>'+(old?'Historical snapshot · ':'')+'Snapshot IST · '+safeText(d.start)+' – '+safeText(d.end.slice(11))+' · baseline '+safeText(d.baseline||'pending')+'</p>'
   render()
   if(chosen)detail(chosen)
  }catch{if(id===ticket)stats.textContent='Snapshot unavailable. Displayed rows may be stale.'}
 }
 async function detail(s){
  chosen=s
  const date=data.date
  trace.textContent='Reading '+s
  try{
   const d=await api('/oi-market?'+new URLSearchParams({date,s}))
   if(s!==chosen||date!==data.date)return
   const metric=val('woMetric'),label=$('woMetric').selectedOptions[0].textContent
   const sameContract=r=>metric<=3?r[1]===d.trace.at(-1)[1]:r[5]===d.trace.at(-1)[5]&&r[6]===d.trace.at(-1)[6]
   const plot=d.trace.filter(r=>sameContract(r)&&r[metric]!=null).map(r=>r[metric])
   trace.innerHTML='<h3>'+safeText(s)+' · '+safeText(label)+' · '+plot.length+' current contract samples</h3>'+(plot.length>1?chart(plot,true):'<p>Waiting for comparable samples.</p>')+dataTable(['Sample IST','Fut expiry','Price','Fut OI','Fut IST','Option expiry','Strike','CE OI','PE OI','CE IST','PE IST'],d.trace.slice().reverse())
  }catch{trace.textContent='Timeline unavailable.'}
 }
 $('woMetric').onchange=()=>{if(chosen)detail(chosen)}
 grid.onclick=e=>{const row=e.target.closest('tbody tr');if(row)detail(shown[row.sectionRowIndex][0])}
 $('woFind').oninput=$('woSort').onchange=$('woType').onchange=render
 $('woBase').onchange=$('woRefresh').onclick=load
 day.onchange=()=>{chosen='';trace.innerHTML='';load()}
 $('woCSV').onclick=()=>{if(data?.date)wideCSV('Orbit-OI-'+data.date,head,shown)}
 load()
 const timer=setInterval(()=>{if(!grid.isConnected)clearInterval(timer);else if(!day.value)load()},60000)
}
function seasonGrid(){
 const labels=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
 $('body').innerHTML=`<section class=hero><h2>Seasonality · NSE</h2>
 <div class=row><select id=seMonth>${labels.map((m,i)=>'<option value="'+(i+1)+'">'+m+'</option>').join('')}</select>
 <select id=seYears><option>3</option><option selected>5</option><option>10</option></select> years
 <button id=seLoad>Update</button><input id=seSymbol value=NIFTYBEES placeholder="NSE symbol"><button id=seFocus>Year × month</button></div>
 <p id=seInfo></p></section><section id=seMatrix></section>
 <section><div class=row><input id=seFilter placeholder="Search market">
 ${field('seMin','Min years',2)+field('seWin','Positive % ≥',0)}
 <select id=seOrder><option>Positive frequency</option><option>Median return</option><option>Average return</option><option>Lowest volatility</option><option>Best worst year</option></select>
 <button id=seExport>CSV</button></div><p id=seCount></p><div id=seTable></div></section>
 <p>Unadjusted NSE month-end closes, EQ / BE / BZ series. Completed months only. Both adjacent closes required. Corporate actions, stale prices or symbol changes may distort returns. Volatility is the population standard deviation of observed monthly returns. Historical frequencies are descriptive.</p>`
 relativePanel()
 const month=$('seMonth'),years=$('seYears'),table=$('seTable'),matrix=$('seMatrix'),info=$('seInfo'),input=$('seSymbol')
 month.value=String(Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Kolkata',month:'numeric'}).format(new Date())))
 const head=['Symbol','Month','Years','Positive %','Mean %','Median %','Worst %','Best %','Volatility %']
 let rows=[],shown=[],seq=0,focusSeq=0
 function color(v){
  return v==null?'':('background:rgba('+(v>=0?'15,174,125':'231,81,107')+','+Math.min(.66,.08+Math.abs(v)/25)+')')
 }
 function render(){
  const term=$('seFilter').value.trim().toUpperCase(),idx=$('seOrder').selectedIndex,k=[3,5,4,8,6][idx]
  shown=rows.filter(r=>r[0].includes(term)&&r[2]>=val('seMin')&&r[3]>=val('seWin')).sort((a,b)=>(idx===3?-1:1)*(b[k]-a[k])||b[2]-a[2]||b[5]-a[5])
  $('seCount').textContent=shown.length+' matches · displaying first 300 · choose a stock to inspect each year'
  table.innerHTML=dataTable(head,shown.slice(0,300).map(r=>[r[0],labels[r[1]-1],...r.slice(2,9)]))
  table.querySelectorAll('tbody tr').forEach((tr,i)=>{tr.style.cursor='pointer';tr.cells[5].style.cssText=color(shown[i][5])})
 }
 async function focus(){
  const id=++focusSeq,s=input.value.trim().toUpperCase()
  if(!s)return
  matrix.textContent='Checking '+s+'…'
  try{
   const d=await api('/season-grid?'+new URLSearchParams({s,years:years.value,month:0}))
   if(id!==focusSeq||!matrix.isConnected)return
   if(!d.rows.length){matrix.textContent='No adjacent monthly closes for '+s;return}
   const byYear=new Map(),median=Array(12).fill(null),positive=median.slice(),samples=median.slice()
   for(const r of d.rows){
    const j=r[1]-1
    median[j]=r[5];positive[j]=r[3];samples[j]=r[2]
    for(const [y,v] of r[9]){
     if(!byYear.has(y))byYear.set(y,Array(12).fill(null))
     byYear.get(y)[j]=v
    }
   }
   const data=[['Median %',...median],['Positive %',...positive],['Samples',...samples],...[...byYear].sort((a,b)=>b[0]-a[0]).map(([y,v])=>[y,...v])]
   matrix.innerHTML='<h3>'+safeText(s)+' · monthly returns %</h3>'+dataTable(['Year',...labels],data)
   matrix.querySelectorAll('tbody tr').forEach((tr,i)=>{if(i!==1&&i!==2)for(let j=1;j<=12;j++)tr.cells[j].style.cssText=color(data[i][j])})
  }catch{matrix.textContent='Symbol history unavailable.'}
 }
 async function load(){
  const id=++seq
  info.textContent='Reading month ends…'
  rows=[];render();focus()
  try{
   const d=await api('/season-grid?'+new URLSearchParams({years:years.value,month:month.value}))
   if(!table.isConnected||id!==seq)return
   rows=d.rows
   info.textContent=d.reports+' cached month ends · '+rows.length+' symbols with '+labels[+month.value-1]+' observations · '+d.missing.length+' missing month ends in requested window, including baseline.'
   if(d.missing.length){
    const details=document.createElement('details')
    details.innerHTML='<summary>Missing months</summary>'+safeText(d.missing.join(', '))
    info.append(details)
   }
   render()
  }catch{info.textContent='Monthly data unavailable.'}
 }
 table.onclick=e=>{const tr=e.target.closest('tbody tr');if(tr){input.value=shown[tr.sectionRowIndex][0];focus();matrix.scrollIntoView({block:'nearest'})}}
 $('seFilter').oninput=$('seMin').oninput=$('seWin').oninput=$('seOrder').onchange=render
 $('seFocus').onclick=focus;input.onkeydown=e=>{if(e.key==='Enter')focus()}
 $('seExport').onclick=()=>wideCSV('Orbit-season-'+month.value+'-'+years.value,head,shown.map(r=>r.slice(0,9)))
 month.onchange=years.onchange=$('seLoad').onclick=load
 load()
}
function relativeSeasons(stock,bench,span,now){
 const last=Number(now.slice(0,4))*12+Number(now.slice(5,7))
 function months(rows){
  const m=new Map()
  for(const [d,,,,p] of rows){
   const key=Number(d.slice(0,4))*12+Number(d.slice(5,7))
   if(key<last&&p>0)m.set(key,[d,p])
  }
  return m
 }
 const a=months(stock),b=months(bench)
 const result=[]
 for(let month=1;month<=12;month++){
  const samples=[]
  for(let k=last-span*12;k<last;k++){
   if((k-1)%12+1!==month)continue
   if(![k,k-1].every(i=>a.has(i)&&b.has(i)&&a.get(i)[0]===b.get(i)[0]))continue
   const ret=m=>100*(m.get(k)[1]/m.get(k-1)[1]-1)
   samples.push([Math.floor((k-1)/12),ret(a),ret(b),ret(a)-ret(b)])
  }
  if(!samples.length)continue
  const mean=i=>samples.reduce((n,row)=>n+row[i],0)/samples.length
  const beat=100*samples.filter(x=>x[3]>0).length/samples.length
  result.push([month,samples.length,mean(1),mean(2),mean(3),beat,Math.min(...samples.map(x=>x[3])),Math.max(...samples.map(x=>x[3])),samples])
 }
 return result
}
function relativePanel(){
 const matrix=$('seMatrix')
 matrix.insertAdjacentHTML('afterend',`<section><div class=row><h3>Relative seasonality</h3><select id=seBenchmark><option>NIFTY50</option><option>BANKNIFTY</option></select><button id=seCompare>Compare selected symbol</button></div>
 <p>Separate Chart Studio daily series via Yahoo Finance. Both month-end dates must align. Excess equals stock return minus index return in percentage points.</p><div id=seBenchData></div></section>`)
 const host=$('seBenchData')
 $('seCompare').onclick=async e=>{
  const s=$('seSymbol').value.trim().toUpperCase(),benchmark=$('seBenchmark').value,n=val('seYears')
  e.target.disabled=true
  host.textContent='Matching completed months…'
  try{
   const [a,b]=await Promise.all([s,benchmark].map(t=>api('/studio?s='+encodeURIComponent(t))))
   const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:'Asia/Kolkata'}).formatToParts(new Date())
   const now=['year','month'].map(k=>parts.find(x=>x.type===k).value).join('-')
   const rows=relativeSeasons(a.rows,b.rows,n,now)
   const labels='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
   if(!rows.length)throw Error()
   host.innerHTML='<h3>'+safeText(s)+' vs '+safeText(benchmark)+' · '+n+'Y</h3>'+
    dataTable(['Month','Pairs','Mean stock %','Mean index %','Excess pp','Outperformed %','Worst pp','Best pp'],rows.map(r=>[labels[r[0]-1],r[1],...r.slice(2,-1).map(money)]))+
    '<details><summary>Matched observations</summary>'+dataTable(['Month','Year','Stock %','Index %','Excess pp'],rows.flatMap(r=>r.at(-1).map(p=>[labels[r[0]-1],p[0],...p.slice(1).map(money)])))+'</details>'
  }catch{host.textContent='No aligned data available for this comparison.'}
  finally{e.target.disabled=false}
 }
}
