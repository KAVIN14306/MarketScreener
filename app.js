const $=s=>document.getElementById(s),avg=a=>a.reduce((n,v)=>n+v,0)/a.length,fmt=n=>n.toLocaleString('en-IN',{maximumFractionDigits:2,minimumFractionDigits:2}),pct=n=>'<b class="'+(n>=0?'up':'down')+'">'+(n>0?'+':'')+n.toFixed(2)+'%</b>'
const names=['Nifty 50','Bank Nifty','Sensex','India VIX'],pages=['Market pulse','Screener','Heatmap','Watchlist','Strategy lab']
let page=0,focus=0,period=63,sector='',scan='',key='change',dir=-1,watch=JSON.parse(localStorage.orbit||'[]'),live={},visible=[]
function analytics([s,g,r]){
 const c=r.map(x=>x[4]),price=c.at(-1),ma=(n,end=c.length)=>avg(c.slice(end-n,end)),d=c.slice(1).map((x,i)=>x-c[i])
 let gain=0,loss=0
 d.forEach((x,i)=>{let a=1/Math.min(i+1,14);gain+=(Math.max(0,x)-gain)*a;loss+=(Math.max(0,-x)-loss)*a})
 const hi=Math.max(...r.slice(-252).map(x=>x[2])),lo=Math.min(...r.slice(-252).map(x=>x[3]))
 return {s,g,r,c,price,change:100*(price/c.at(-2)-1),rsi:100*gain/(gain+loss||1),vol:r.at(-1)[5]/(avg(r.slice(-51,-1).map(x=>x[5]))||1),hi,lo,ma,breakout:price>Math.max(...r.slice(-56,-1).map(x=>x[2])),trend:price>ma(50)&&ma(50)>ma(150)&&ma(150)>ma(200)&&ma(200)>ma(200,c.length-22)&&price>=lo*1.3&&price>=hi*.75}
}
const series=window.quotes.map(analytics)
const stocks=series.filter(x=>x.g!='Indices'),indices=series.filter(x=>x.g=='Indices'),groups=[...new Set(stocks.map(x=>x.g))]
const filters={'All stocks':()=>true,'Stage 2 style':x=>x.trend,'55D breakout':x=>x.breakout,'Near 52W high':x=>x.price>=.98*x.hi,'Volume ≥ 2×':x=>x.vol>=2,'RSI below 30':x=>x.rsi<30,'Gainers':x=>x.change>0,'Losers':x=>x.change<0}
function chart(c,big=false){
 let a=Math.min(...c),b=Math.max(...c),h=big?190:40,w=big?650:106,color=c.at(-1)>=c[0]?'#00a57c':'#e64b66'
 let line=c.map((v,i)=>i*w/(c.length-1)+','+(5+(h-10)*(b-v)/(b-a||1))).join(' ')
 return '<svg viewBox="0 0 '+(w+(big?86:0))+' '+h+'">'+(big?[.05,.35,.65,.95].map(t=>'<path stroke="#e3ebf1" d="M0 '+t*h+'h650"/><text x="661" y="'+(t*h+4)+'" font-size="12" fill="#64758a">'+fmt(b-t*(b-a))+'</text>').join(''):'')+'<polygon fill="'+color+'" opacity=".09" points="0,'+h+' '+line+' '+w+','+h+'"/><polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+line+'"/></svg>'
}
const btn=(s,fn,on=false)=>'<button class="'+(on?'active':'')+'" onclick="'+fn+'">'+s+'</button>'
function go(i){if(i>=5)return desk(i);$('cards').style.display='';$('foot').hidden=false;$('stamp').textContent='50-stock daily sample · '+stocks[0].r.at(-1)[0];$('q').oninput=list;page=i;sector=scan=$('q').value='';render()}
function render(){
 orbitNavigation(page)
 $('title').textContent=pages[page]
 $('cards').innerHTML=indices.map((x,i)=>'<article onclick="focusIndex('+i+')"><b>'+names[['^NSEI','^NSEBANK','^BSESN','^INDIAVIX'].indexOf(x.s)]+'</b><strong>'+fmt(x.price)+'</strong>'+pct(x.change)+chart(x.c.slice(-30))+'</article>').join('')
 let x=indices[focus],up=stocks.filter(x=>x.change>0).length,down=stocks.filter(x=>x.change<0).length
 $('body').innerHTML=(page===0?'<div class=split><section id=plot><div class=row><h2>'+x.s+' · Daily close</h2><div class=push>'+[21,63,126,252].map((v,i)=>btn(['1M','3M','6M','1Y'][i],'period='+v+';render()',period===v)).join(' ')+'</div></div>'+chart(x.c.slice(-period),true)+'<div class=row><small>'+x.r.at(-period)?.[0]+'</small><small class=push>'+x.r.at(-1)[0]+'</small></div></section><section><h2>Market breadth · '+stocks.length+' stocks</h2><div class=row><b class=up>'+up+' advanced</b><small>'+(stocks.length-up-down)+' flat</small><b class="push down">'+down+' declined</b></div><div class=line><div style="width:'+up/stocks.length*100+'%"></div></div><b>Sector performance</b>'+groups.map(g=>[g,avg(stocks.filter(x=>x.g===g).map(x=>x.change))]).sort((a,b)=>b[1]-a[1]).map(([g,n])=>'<div class=sector onclick="choose(this.firstChild.textContent)"><span>'+g+'</span><i style="background:'+(n>=0?'#28b89a':'#f58494')+';width:'+Math.min(100,Math.abs(n)*32)+'%"></i>'+pct(n)+'</div>').join('')+'</section></div>':'')+'<section><div class=row><h2 id=count></h2><select class=push id=filter onchange="scan=this.value;list()">'+Object.keys(filters).map(f=>'<option>'+f+'</option>').join('')+'</select><select id=group onchange="sector=this.value;list()"><option value="">All sectors</option>'+groups.map(g=>'<option>'+g+'</option>').join('')+'</select>'+btn('Export CSV','downloadCSV()')+'</div><p id=feed></p><div id=results class=scroll></div></section>'
 $('group').value=sector;$('filter').value=scan||'All stocks';list()
}
function focusIndex(i){focus=i;go(0)}
function choose(g){page=1;sector=g;render()}
function list(){if(page>=5)return;
 visible=stocks.filter(x=>(page!==3||watch.includes(x.s))&&(!sector||sector===x.g)&&filters[scan||'All stocks'](x)&&x.s.includes($('q').value.toUpperCase())).sort((a,b)=>dir*(typeof a[key]==='string'?a[key].localeCompare(b[key]):a[key]-b[key]))
 $('count').textContent=(page===4?'Select a stock to backtest':'Stocks')+' · '+visible.length
 $('feed').textContent=Object.keys(live).length?'Angel One · '+Object.keys(live).length+' quotes · RELIANCE feed '+(live.RELIANCE?.[1]||'unavailable')+' IST · rolling snapshot':feed
 $('results').innerHTML=!visible.length?'No matches. Change filters or star a stock in Screener.':page===2?'<div class=tiles>'+visible.map((x,i)=>'<button style="background:'+(x.change>=0?'#00886c':'#c43753')+';opacity:'+Math.min(1,.7+Math.abs(x.change)/10)+'" onclick="openStock('+i+')">'+x.s+'<br>'+x.change.toFixed(2)+'%</button>').join('')+'</div>':'<table><thead><tr>'+['Symbol','Sector','Close ₹','Angel LTP ₹','Change','RSI 14','Rel. vol','52W high','30 sessions'].map((s,i)=>{let k=['s','g','price',null,'change','rsi','vol','hi'][i];return '<th '+(k?'onclick="sortBy(&quot;'+k+'&quot;)"':'')+'>'+s+(key===k?dir===1?' ↑':' ↓':'')+'</th>'}).join('')+'</tr></thead><tbody>'+visible.map((x,i)=>'<tr data onclick="openStock('+i+')"><td><button aria-label="Toggle watchlist" onclick="event.stopPropagation();star('+i+')">'+(watch.includes(x.s)?'★':'☆')+'</button><b>'+x.s+'</b></td><td>'+x.g+'</td><td>'+fmt(x.price)+'</td><td title="'+(live[x.s]?.[1]||'')+'">'+(live[x.s]?fmt(live[x.s][0]):'—')+'</td><td>'+pct(x.change)+'</td><td>'+x.rsi.toFixed(1)+'</td><td>'+x.vol.toFixed(2)+'×</td><td>'+fmt(x.hi)+'</td><td>'+chart(x.c.slice(-30))+'</td></tr>').join('')+'</tbody></table>'
}
function sortBy(k){dir=key===k?-dir:-1;key=k;list()}
function star(i){let s=visible[i].s;watch=watch.includes(s)?watch.filter(v=>v!==s):watch.concat(s);localStorage.orbit=JSON.stringify(watch);list()}
function openStock(i){
 let x=visible[i];$('detail').innerHTML='<div class=row><h2>'+x.s+' · ₹'+fmt(x.price)+'</h2>'+pct(x.change)+btn('Close','document.querySelector(&quot;dialog&quot;).close()')+'</div>'+chart(x.c.slice(-126),true)+'<p>6 months · 52W range ₹'+fmt(x.lo)+' – '+fmt(x.hi)+'</p><p>'+[50,150,200].map(n=>'SMA '+n+' · '+fmt(x.ma(n))).join(' &nbsp; ')+'</p><h2>Moving average backtest</h2><label>Fast <input id=fast type=number value=20 style="width:70px"></label> <label>Slow <input id=slow type=number value=50 style="width:75px"></label> '+btn('Run test','backtest('+stocks.indexOf(x)+')')+'<p id=out></p><small>Long while fast SMA exceeds slow SMA. Next open fills, 0.1% simulated cost each side. Final position valued at last close.</small>';$('detail').showModal();backtest(stocks.indexOf(x))
}
function backtest(i){
 let x=i===-1?detailBars:stocks[i],a=+$('fast').value,b=+$('slow').value,e=1,inTrade=false,n=0,peak=1,dd=0
 if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||a>=b||b>=x.c.length)return $('out').textContent='Use whole numbers with 1 ≤ fast < slow < '+x.c.length
 for(let j=b;j<x.c.length;j++){
 let open=x.r[j][1],next=x.ma(a,j)>x.ma(b,j)
 if(inTrade)e*=open/x.c[j-1]
 if(next!==inTrade){e*=.999;if(next)n++}
 if(next)e*=x.c[j]/open
 inTrade=next;peak=Math.max(peak,e);dd=Math.min(dd,e/peak-1)
 }
 $('out').innerHTML=x.r[b][0]+' to '+x.r.at(-1)[0]+' · '+n+' entries · Return '+pct(100*(e-1))+' · Drawdown '+pct(dd*100)
}
function downloadCSV(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([['Symbol,Date,Close,ChangePct,RSI,RelativeVolume,LTP,FeedIST',...visible.map(x=>[x.s,x.r.at(-1)[0],x.price,x.change,x.rsi,x.vol,...(live[x.s]||['',''])].join(','))].join('\n')]));a.download='orbit.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
let feed='Checking Angel One…'
async function load(){try{let r=await fetch('/quotes');if(!r.ok)throw Error();live=await r.json()}catch{live={};feed='Angel One unavailable · daily history only'}list()}
$('stamp').textContent='Daily snapshot · '+stocks[0].r.at(-1)[0]
$('foot').textContent='Yahoo Finance daily history · Equal-weight sector averages for this sample. Screens use daily closes. Angel One LTP is shown separately. Research only.'
$('q').oninput=list;document.onkeydown=e=>{if(e.key==='/'&&!$('detail').open){e.preventDefault();$('q').focus()}}


function orbitNavigation(current){
 const groups={
  Markets:[5,0,10,23,22,26,37,11,38,12,20,21],
  Scanners:[24,27,39,33,14,15,17,1,2],
  Options:[6,36,34,16,30,31,29],
  Research:[18,32,35,8,9,4],
  Workspace:[25,19,7,28,13,3]
 }
 const nav=$('nav')
 function pins(){return JSON.parse(localStorage.orbitPinned||'[]').filter(i=>pages[i])}
 function link(id){
  const b=document.createElement('button')
  b.textContent=pages[id]
  if(id===current){b.className='on';b.setAttribute('aria-current','page')}
  b.onclick=()=>{go(id);window.scrollTo(0,0)}
  return b
 }
 function paint(){
  nav.replaceChildren()
  const saved=pins()
  const active=Object.keys(groups).find(g=>groups[g].includes(current))
  const tabs=document.createElement('div'),links=document.createElement('div')
  tabs.className='orbitTabs';links.className='orbitLinks'
  nav.append(tabs,links)
  const choices={...groups}
  if(saved.length)choices.Pinned=saved
  function show(group){
   for(const b of tabs.children)b.classList.toggle('on',b.textContent===group)
   links.replaceChildren(...choices[group].map(link))
  }
  for(const group of Object.keys(choices)){
   const b=document.createElement('button')
   b.textContent=group;b.onclick=()=>show(group);tabs.append(b)
  }
  const pin=document.createElement('button')
  pin.textContent=saved.includes(current)?'★ Pinned':'☆ Pin page'
  pin.onclick=()=>{
   localStorage.orbitPinned=JSON.stringify(saved.includes(current)?saved.filter(i=>i!==current):[current,...saved])
   paint()
  }
  tabs.append(pin)
  show(active)
  links.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 paint()
 const search=$('toolFinder'),hits=$('toolHits')
 search.value='';hits.hidden=true
 search.oninput=()=>{
  const q=search.value.trim().toLowerCase()
  hits.replaceChildren(...pages.flatMap((p,i)=>p.toLowerCase().includes(q)?[link(i)]:[]))
  if(!hits.childElementCount)hits.textContent='No matching tools'
  hits.hidden=!q
 }
 search.onkeydown=e=>{
  if(e.key==='Enter')hits.querySelector('button')?.click()
  if(e.key==='Escape'){hits.hidden=true;search.blur()}
 }
 search.onblur=()=>setTimeout(()=>{hits.hidden=true},200)
 search.onfocus=search.oninput
}
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
  e.preventDefault();$('toolFinder').focus();$('toolFinder').select()
 }
})
