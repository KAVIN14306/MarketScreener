async function chartStudio(){
 $('body').innerHTML=`<section class=hero><div class=row><select id=csIndex aria-label="Index shortcut"><option value="">Index chart</option><option>NIFTY50</option><option>BANKNIFTY</option><option>INDIAVIX</option></select><input id=csSymbol aria-label="NSE symbol" value="RELIANCE" style="width:145px"><button id=csLoad>Load chart</button><select aria-label="Timeframe" id=csFrame><option value=0>Daily</option><option value=5>5 min</option><option value=15>15 min</option><option value=30>30 min</option><option value=60>1 hour</option></select><select id=csSpan><option>60</option><option selected>120</option><option>250</option><option>500</option></select> bars <button id=csBack>← Earlier</button><button id=csNext>Later →</button><button id=csNow>Latest</button><b class=push id=csInfo></b></div><p id=csStatus></p></section>
 <section><details><summary id=csCatalogLabel>NSE index directory · daily</summary><div class=row><input id=csIndexFilter placeholder="Find index"><select id=csIndexRank><option>Change %</option><option>Name</option><option>P/E</option><option>Dividend yield</option></select><button id=csIndexCsv>CSV</button></div><p id=csIndexNote></p><div id=csDirectory></div></details></section>
 <section><div class=row><input id=csSearch placeholder="Find indicator or pattern"><select id=csMenu style="max-width:265px"></select><label>Period <input id=csPeriod type=number min=2 max=250 style="width:75px"></label><button id=csAdd>Add study</button><small id=csCount></small></div><p id=csChips></p>
 <div class=row id=csBar></div><p id=csQuote></p><div id=csPlot style="position:relative;background:#101d32;border-radius:12px;overflow:hidden;color:#edf6ff;touch-action:none;cursor:crosshair"></div><p id=csHint>Drag on the price chart to draw. Drawings are saved by symbol in this browser.</p></section><section id=csSeason></section>`
 const host=$('csPlot'),colors=['#37debf','#ffbb55','#97baff','#e997fc','#f98299']
 let frame=0,timer,data,symbol='',names=['EMA:20','RSI:14'],offset=0,version=0,tool='Inspect',marks=[],drag=null,coords
 const tools=['Inspect','Trend','Horizontal','Vertical','Rectangle','Fibonacci','Channel','Measure','Arrow','Freehand','Text']
 $('csBar').innerHTML=tools.map(t=>'<button>'+t+'</button>').join('')+'<input type=color id=csInk aria-label="Drawing colour" value="#ffd064"><input id=csNote placeholder="Text label" style="width:112px"><button>Undo</button><button>Clear</button>'
 function save(){localStorage.setItem('orbit.lines.'+(symbol+(frame?'.'+frame:'')),JSON.stringify(marks));render()}
 $('csBar').onclick=e=>{
  if(e.target.tagName!=='BUTTON')return
  const t=e.target.textContent
  if(!data)return
  if(t==='Undo'){marks.pop();save();return}
  if(t==='Clear'){if(confirm('Clear drawings for '+symbol+'?')){marks=[];save()}return}
  tool=t
  for(let b of $('csBar').querySelectorAll('button'))b.style.background=b.textContent===tool?'#5edac2':''
  $('csHint').textContent=tool==='Text'?'Enter a label, then click the chart.':tool==='Channel'?'Drag the centre line. Parallel boundaries are 2% above and below.':tool+' · Drag to draw, or move to inspect OHLC. Saved locally per symbol.'
 }
 function menu(){
  const q=$('csSearch').value.toUpperCase(),m=$('csMenu')
  m.replaceChildren()
  for(let [key,[group,title]] of Object.entries(data.library)){
   if((key+' '+title+' '+group).toUpperCase().includes(q))m.add(new Option(key+' · '+title+' / '+group,key))
  }
  m.onchange()
 }
 $('csMenu').onchange=()=>{
  const p=data.library[$('csMenu').value]?.[2]
  $('csPeriod').disabled=p==null;$('csPeriod').value=p??''
 }
 $('csSearch').oninput=()=>{if(data)menu()}
 async function load(s,list,poll=false){
  clearTimeout(timer)
  const tf=val('csFrame')
  if(poll&&drag){schedule();return}
  const id=++version
  if(!poll)$('csStatus').textContent='Loading history and studies…'
  try{
   const fetchBars=()=>api('/studio?s='+encodeURIComponent(s)+'&frame='+tf+'&ind='+encodeURIComponent(list.join(',')))
   let d
   try{d=await fetchBars()}catch(e){
    if(!tf||poll)throw e
    await new Promise(resolve=>setTimeout(resolve,2000))
    if(id!==version||!host.isConnected)return
    d=await fetchBars()
   }
   if(id!==version||!host.isConnected||drag)return
   if(symbol!==s||frame!==tf){frame=tf;offset=0;marks=JSON.parse(localStorage.getItem('orbit.lines.'+s+(tf?'.'+tf:''))||'[]')}
   symbol=s;data=d;names=list;drag=null
   $('csStatus').textContent=s+' · Yahoo Finance NSE daily OHLCV · '+d.rows[0][0]+' — '+d.rows.at(-1)[0]+' · Latest session may be incomplete'
   if(s.startsWith('INDEX/'))$('csStatus').textContent=s.slice(6)+' · NSE Bhavcopy daily · '+d.rows[0][0]+' to '+d.rows.at(-1)[0]+(d.skipped.length?' · Missing studies '+d.skipped.join(', '):'')
   if(tf)$('csStatus').textContent=s+' / Angel One / '+tf+'m IST / '+(d.stamp?'Live tick '+d.stamp:'Last candle '+d.rows.at(-1)[0]+' (no fresh tick)')+' / Sampled ticks, volume from broker bars'+(d.skipped.length?' / Unavailable: '+d.skipped.join(', '):'')
   $('csCount').textContent=Object.keys(d.library).length+' studies incl. patterns · up to 5'
   $('csChips').innerHTML=names.map(n=>'<button>'+n+' ×</button>').join(' ')
   Array.from($('csChips').children).forEach((b,i)=>b.onclick=()=>load(symbol,names.filter((_,j)=>i!==j)))
   if(!poll)menu()
   render()
   $('csSeason').hidden=!!tf
   if(!tf)season()
  }catch{if(host.isConnected&&id===version){$('csFrame').value=frame;$('csStatus').textContent='Could not load '+s+'. Check symbol, period and history length. Previous chart retained.'}}
  finally{if(id===version)schedule()}
 }
 function schedule(){
  if(frame&&host.isConnected)timer=setTimeout(()=>{if(host.isConnected)load(symbol,names,true)},5000)
 }
 $('csFrame').onchange=()=>{
  if(symbol.startsWith('INDEX/')){$('csFrame').value='0';$('csStatus').textContent='Index directory charts use daily NSE bars. Use the index shortcuts for supported intraday charts.';return}
  load(symbol||$('csSymbol').value,names)
 }
 $('csAdd').onclick=()=>{
  if(!data)return
  const k=$('csMenu').value,p=$('csPeriod'),n=k+(p.disabled?'':':'+p.value)
  if(!k||names.includes(n)||names.length>=5||(!p.disabled&&(!p.value||!p.checkValidity())))return $('csHint').textContent='Choose a different study, use period 2–250 or remove a study first.'
  load(symbol,[...names,n])
 }
 $('csIndex').onchange=()=>{if($('csIndex').value){$('csSymbol').value=$('csIndex').value;$('csLoad').click()}}
 $('csLoad').onclick=()=>load($('csSymbol').value.trim().toUpperCase(),names)
 $('csSymbol').onkeydown=e=>{if(e.key==='Enter')$('csLoad').click()}
 $('csSpan').onchange=()=>render()
 $('csBack').onclick=()=>{offset+=val('csSpan')/2;render()}
 $('csNext').onclick=()=>{offset-=val('csSpan')/2;render()}
 $('csNow').onclick=()=>{offset=0;render()}
 const line=(x,y,u,v,c,w=1)=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+w+'"/>'
 const label=(x,y,t,c='#bed0e7')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" font-size="13">'+safeText(t)+'</text>'
 function render(){
  if(!data)return
  const rows=data.rows,n=Math.min(val('csSpan'),rows.length)
  offset=Math.min(rows.length-n,Math.max(0,offset))
  const end=rows.length-offset,start=end-n,r=rows.slice(start,end),w=1100/n
  const overlay=data.studies.filter(a=>a[1]),panes=data.studies.filter(a=>!a[1])
  const visible=arr=>arr.slice(start,end).filter(Number.isFinite)
  const prices=r.flatMap(b=>[b[2],b[3]]).concat(overlay.flatMap(a=>visible(a[2])))
  const lo=Math.min(...prices),hi=Math.max(...prices),x=i=>(i+.5)*w,y=p=>405-365*(p-lo)/(hi-lo||1)
  const height=450+panes.length*125
  coords={x,y,start,r,w,lo,hi,height}
  let svg=''
  for(let i=0;i<=5;i++){
   let p=lo+(hi-lo)*i/5
   svg+=line(0,y(p),1100,y(p),'#283a53')+label(1106,y(p)+4,money(p))
   let j=Math.floor(i*(n-1)/5)
   svg+=label(Math.max(3,x(j)-36),432,frame?r[j][0].slice(5):r[j][0])
  }
  r.forEach(([,o,h,l,c],i)=>{
   const ink=c>=o?'#30d9b0':'#fa758b'
   svg+=line(x(i),y(h),x(i),y(l),ink)+line(x(i),y(o),x(i),y(c)+.2,ink,Math.max(1,w*.68))
  })
  function path(values,scale,col){
   let pen=false,d=''
   values.slice(start,end).forEach((p,i)=>{if(p==null){pen=false;return}d+=(pen?'L':'M')+x(i)+' '+scale(p);pen=true})
   return '<path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="1.7"/>'
  }
  overlay.forEach(([name,,a],i)=>{svg+=label(10+i*160,20,name,colors[i%5])+path(a,y,colors[i%5])})
  panes.forEach(([name,,a],i)=>{
   const t=450+125*i,v=visible(a),min=Math.min(...v),max=Math.max(...v),col=colors[i%5]
   svg+=line(0,t,1200,t,'#42526a')+label(10,t+19,name+' · '+(v.length?num(v.at(-1)):'—'),col)
   if(v.length)svg+=path(a,z=>t+108-80*(z-min)/(max-min||1),col)+label(1105,t+32,num(max))+label(1105,t+110,num(min))
  })
  host.innerHTML='<svg viewBox="0 0 1200 '+height+'" style="width:100%;display:block;user-select:none"><defs><clipPath id=priceClip><rect width="1100" height="410"/></clipPath></defs>'+svg+'<g clip-path="url(#priceClip)" id=csLines></g><g id=csCursor></g></svg>'
  $('csInfo').textContent=symbol+' · '+r[0][0]+' — '+r.at(-1)[0]
  paint();quote(n-1)
 }
 function paint(){
  const {x,y,start}=coords
  const index=new Map(data.rows.map((r,i)=>[r[0],i-start]))
  $('csLines').innerHTML=marks.concat(drag?[drag]:[]).map(({type,pts,c,text})=>{
   const [a,p]=pts[0],[b,q]=pts.at(-1)
   if(!index.has(a)||!index.has(b))return ''
   const u=x(index.get(a)),v=y(p),h=x(index.get(b)),k=y(q),base=line(u,v,h,k,c,2)
   if(type==='Horizontal')return line(0,v,1100,v,c)+label(4,v-5,money(p),c)
   if(type==='Vertical')return line(u,0,u,410,c)
   if(type==='Text')return label(u,v,text||money(p),c)
   if(type==='Measure')return base+label(h,k-6,(100*(q/p-1)).toFixed(2)+'% · '+Math.abs(index.get(b)-index.get(a))+' bars',c)
   if(type==='Rectangle')return '<rect x="'+Math.min(u,h)+'" y="'+Math.min(v,k)+'" width="'+Math.abs(h-u)+'" height="'+Math.abs(k-v)+'" stroke="'+c+'" fill="'+c+'" fill-opacity=".12"/>'
   if(type==='Channel')return base+[.98,1.02].map(z=>line(u,y(p*z),h,y(q*z),c)).join('')
   if(type==='Arrow')return base+[-.5,.5].map(d=>{let t=Math.atan2(k-v,h-u)+d;return line(h,k,h-14*Math.cos(t),k-14*Math.sin(t),c,2)}).join('')
   if(type==='Fibonacci')return [0,.236,.382,.5,.618,.786,1].map(z=>{let m=q+z*(p-q);return line(Math.min(u,h),y(m),1100,y(m),c)+label(Math.min(u,h),y(m)-4,z+' · '+money(m),c)}).join('')
   if(type==='Freehand')return '<polyline fill="none" stroke="'+c+'" stroke-width="2" points="'+pts.map(([d,z])=>x(index.get(d))+','+y(z)).join(' ')+'"/>'
   return base
  }).join('')
 }
 function quote(i){
  const [d,o,h,l,c,v]=coords.r[i]
  $('csQuote').textContent=d+'   O '+money(o)+'   H '+money(h)+'   L '+money(l)+'   C '+money(c)+'   Vol '+num(v)+'   '+data.studies.map(([k,,a])=>k+' '+(a[coords.start+i]==null?'—':num(a[coords.start+i]))).join(' · ')
 }
 function point(e){
  const {r,w,lo,hi,height,x}=coords,box=host.getBoundingClientRect()
  const i=Math.max(0,Math.min(r.length-1,Math.floor((e.clientX-box.left)*1200/box.width/w))),j=(e.clientY-box.top)*height/box.height
  quote(i)
  const p=lo+(405-j)*(hi-lo)/365
  $('csCursor').innerHTML=line(x(i),0,x(i),height,'#8695a9')+(j<=410?line(0,j,1100,j,'#8695a9')+label(980,j-4,money(p)):'')
  if(j<=410)return [r[i][0],p]
 }
 host.onpointerdown=e=>{
  if(!coords||tool==='Inspect')return
  const pt=point(e)
  if(!pt)return
  host.setPointerCapture(e.pointerId)
  drag={type:tool,pts:[pt],c:$('csInk').value,text:$('csNote').value.slice(0,70)}
 }
 host.onpointermove=e=>{
  if(!coords)return
  const pt=point(e)
  if(drag&&pt){if(tool==='Freehand')drag.pts.push(pt);else drag.pts[1]=pt;paint()}
 }
 host.onpointerup=e=>{
  if(!drag)return
  const pt=point(e)
  if(pt)drag.pts.push(pt)
  marks.push(drag);drag=null;save()
 }
 host.onpointercancel=()=>{drag=null;paint()}
 host.onpointerleave=()=>{if(coords)$('csCursor').innerHTML=''}
 function season(){
  const current=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'}).slice(0,7)
  const grid=Object.entries(data.seasons).reverse(),months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
  const complete=months.map((m,i)=>grid.filter(([yr,a])=>a[i]!=null&&yr+'-'+String(i+1).padStart(2,'0')<current).map(([,a])=>a[i]))
  const cell=v=>v==null?'<td>—</td>':'<td style="background:rgba('+(v>=0?'28,193,153':'241,94,126')+','+Math.min(.5,.08+Math.abs(v)/40)+')">'+v.toFixed(1)+'%</td>'
  const row=(name,a)=>'<tr><th>'+name+'</th>'+a.map(cell).join('')+'</tr>'
  $('csSeason').innerHTML='<h2>'+safeText(symbol)+' · Monthly seasonality</h2><p>Monthly close vs previous month’s close. * Current year. Current month through latest bar. Summary excludes current month and missing values. Price returns exclude dividends.</p><div class=scroll><table><tr><th>Year</th>'+months.map(m=>'<th>'+m+'</th>').join('')+'</tr>'+row('Mean',complete.map(a=>a.length?avg(a):null))+row('Positive',complete.map(a=>a.length?100*a.filter(v=>v>0).length/a.length:null))+'<tr><th>Samples</th>'+complete.map(a=>'<td>'+a.length+'</td>').join('')+'</tr>'+grid.map(([yr,a])=>row(yr===current.slice(0,4)?yr+' *':yr,a)).join('')+'</table></div>'
 }
 const directory=$('csDirectory')
 api('/nse-indices').then(d=>{
  if(!directory.isConnected)return
  const head=['Index','Close','Change %','P/E','P/B','Yield %','Turnover Cr']
  let filtered=[]
  $('csCatalogLabel').textContent='NSE index directory · '+d.rows.length+' indices · '+d.date
  function display(){
   const q=$('csIndexFilter').value.trim().toUpperCase(),k=[2,0,3,5][$('csIndexRank').selectedIndex]
   filtered=d.rows.filter(r=>r[0].toUpperCase().includes(q)).sort((a,b)=>k?(b[k]??-Infinity)-(a[k]??-Infinity):a[0].localeCompare(b[0]))
   $('csIndexNote').textContent=filtered.length+' results · select an index to chart available daily OHLC. Close-only series cannot produce candles.'
   directory.innerHTML=dataTable(head,filtered)
  }
  directory.onclick=e=>{
   const tr=e.target.closest('tbody tr')
   if(!tr)return
   $('csFrame').value='0';$('csIndex').value=''
   $('csSymbol').value='INDEX/'+filtered[tr.sectionRowIndex][0].toUpperCase()
   $('csLoad').click()
   directory.closest('details').open=false
  }
  $('csIndexFilter').oninput=$('csIndexRank').onchange=display
  $('csIndexCsv').onclick=()=>wideCSV('Orbit-indices-'+d.date,head,filtered)
  display()
 }).catch(()=>{if(directory.isConnected)directory.textContent='Index directory unavailable.'})
 await load('RELIANCE',names)
}
