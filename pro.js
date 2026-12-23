let scanRun=0,ranked=[]
pages.push('NSE universe','Option chain','Paper & journal','Compare','Calculators','NSE indices')
pages[0]='Index pulse';pages[1]='Daily scans · 50';pages[2]='Sector map · 50';pages[3]='Saved · 50';pages[4]='Strategy lab'
let universe=[],marketInfo={},start=0,order=2,direction=-1,mode=2,tiles=false,filtered=[],picked=[],paper=JSON.parse(localStorage.paper||'[]'),alerts=JSON.parse(localStorage.alerts||'{}'),request=0
const money=n=>n==null?'—':fmt(+n),num=n=>Number(n).toLocaleString('en-IN'),field=(id,label,v='')=>'<label>'+label+' <input style="width:110px" type=number step=any id="'+id+'" value="'+v+'"></label>',val=id=>Number($(id).value)
const scans=[['All EQ',()=>true],['★ Watchlist',r=>watch.includes(r[0])],['Traded',r=>r[6]>0],['Gainers',r=>r[2]>0&&r[6]>0],['Losers',r=>r[2]<0&&r[6]>0],['Open = low',r=>r[3]>0&&r[3]===r[5]],['Open = high',r=>r[3]>0&&r[3]===r[4]],['Gap up',r=>r[12]>0&&r[3]>1.02*r[12]],['Gap down',r=>r[3]>0&&r[3]<.98*r[12]],['Near 52W high',r=>r[7]>0&&r[1]>=.98*r[7]],['Near 52W low',r=>r[8]>0&&r[1]<=1.02*r[8]],['Under ₹50',r=>r[1]<50],['30D momentum',r=>r[9]>=10],['At day high',r=>r[1]===r[4]&&r[6]>0]]
const labels=['Symbol','LTP ₹','Change %','Open','High','Low','Volume','52W high','52W low','30D %','Feed IST','Source']
function desk(i){scanRun++;
 $('body').oninput=null;page=i;request++;$('cards').style.display='none';$('foot').hidden=true;$('title').textContent=pages[i];$('stamp').textContent='';$('q').value='';$('q').oninput=()=>{if(page!==5){let v=$('q').value;desk(5);$('q').value=v}start=0;grid()}
 $('nav').innerHTML=[5,10,0,1,2,6,4,7,8,9].map(j=>btn(pages[j],'go('+j+')',i===j)).join('')
 $('body').innerHTML=''
 if(i===10)return showIndices()
 if(i===6)return options()
 if(i===7)return journal()
 if(i===8)return compare()
 if(i===9)return calc()
 $('body').innerHTML='<section class=hero id=summary></section><section><div class=row>'+field('low','Min ₹')+field('high','Max ₹')+field('volmin','Min volume')+field('chg','Min change %')+'<select id=src><option value="">All feeds</option><option>Angel One</option><option>NSE</option></select>'+btn('Reset','mode=0;desk(5)')+btn('Heatmap / table','tiles=!tiles;grid()')+btn('CSV','exportMarket()')+'</div><div id=signals></div><details><summary style="cursor:pointer;padding:10px 0">Technical scans · run on current results</summary><p>Processes symbols sequentially using daily NSE history. Narrow your results first for a faster scan. Keep this tab open.</p><select id=rule><option value=Trend>Stage 2 style</option><option value=Breakout>55D breakout</option><option value=Breakdown>55D breakdown</option><option value=Volume>Volume ≥ 2×</option><option value=RSI>RSI below 30</option><option value=Strength>Positive 63D performance</option><option value=MACD>Bullish MACD cross</option><option value=Engulfing>Bullish engulfing</option></select> <button onclick="deepScan()">Run scan</button><div id=deep></div></details><div id=notice></div><div class=row id=pager></div><div class="scroll market" id=grid></div></section>'
 for(let id of ['low','high','volmin','chg','src'])$(id).oninput=()=>{start=0;grid()}
 start=0;grid()
}
function grid(){
 if(page!==5)return
 let up=universe.filter(r=>r[2]>0).length,dn=universe.filter(r=>r[2]<0).length,n=universe.length
 if(!n){$('summary').textContent='Preparing exchange snapshot…';return}
 $('stamp').textContent='Snapshot assembled '+new Date(marketInfo.updated*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'
 $('summary').innerHTML='<div class=row>'+[['NSE EQ universe',n],['Angel One',marketInfo.broker],['NSE fallback',n-marketInfo.broker],['Advances',up],['Declines',dn],['Flat',n-up-dn]].map(([l,v])=>'<div><small>'+l+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div><div class=line><div style="width:'+100*up/n+'%"></div></div><small>Rolling batches · Quotes can have different timestamps. Check Feed IST for the last exchange update. Includes ETFs and other EQ instruments.</small>'
 $('signals').innerHTML=scans.map(([l],i)=>btn(l,'mode='+i+';start=0;grid()',mode===i)).join('')
 let search=$('q').value.toUpperCase().trim()
 filtered=universe.filter(r=>r[0].includes(search)&&(search&&mode===2||scans[mode][1](r))&&r[1]>=val('low')&&(!$('high').value||r[1]<=val('high'))&&r[6]>=val('volmin')&&(!$('chg').value||r[2]>=val('chg'))&&(!$('src').value||r[11]===$('src').value)).sort((a,b)=>direction*(typeof a[order]==='string'?a[order].localeCompare(b[order]):a[order]-b[order]))
 if(start>=filtered.length)start=0
 let rows=filtered.slice(start,start+80)
 $('pager').innerHTML='<b>'+filtered.length+' matches</b><small class=push>'+(rows.length?start+1:0)+' – '+(start+rows.length)+'</small>'+btn('‹ Prev','start=Math.max(0,start-80);grid()')+btn('Next ›','if(start+80<filtered.length)start+=80;grid()')
 $('grid').innerHTML=!rows.length?'<p>No stocks match these filters.</p>':tiles?'<div class=tiles>'+rows.map((r,i)=>'<button style="background:'+(r[2]>=0?'#07866d':'#ba3e58')+';opacity:'+Math.min(1,.68+Math.abs(r[2])/12)+'" onclick="inspect('+i+')">'+r[0]+'<br>'+r[2].toFixed(2)+'%</button>').join('')+'</div>':'<table><thead><tr>'+labels.map((l,i)=>'<th onclick="direction=order==='+i+'?-direction:-1;order='+i+';grid()">'+l+(order===i?direction>0?' ↑':' ↓':'')+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr data onclick="inspect('+i+')"><td><button onclick="event.stopPropagation();mark('+i+')">'+(watch.includes(r[0])?'★':'☆')+'</button><b>'+r[0]+'</b></td>'+r.slice(1,12).map((v,j)=>'<td>'+(v==null?'—':j===1||j===8?pct(v):j===5?num(v):j>8?v:money(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 $('grid').scrollTop=0
 $('notice').textContent=Object.entries(alerts).map(([s,[v,sign]])=>{let r=universe.find(x=>x[0]===s);return s+' '+(sign>0?'≥':'≤')+' ₹'+v+(r&&(r[1]-v)*sign>=0?' · HIT':'')}).join('   |   ')
}
function mark(i){let s=filtered[start+i][0];watch=watch.includes(s)?watch.filter(a=>a!==s):watch.concat(s);localStorage.orbit=JSON.stringify(watch);let y=$('grid').scrollTop;grid();$('grid').scrollTop=y}
function exportMarket(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[labels.join(','),...filtered.map(r=>r.slice(0,12).join(','))].join('\n')]));a.download='orbit-nse.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
let current,detailBars
async function api(path){let r=await fetch(path);if(!r.ok)throw Error();return r.json()}
function candles(rows,label='NSE daily candles'){
 let r=rows.slice(-65),lo=Math.min(...r.map(x=>x[3])),hi=Math.max(...r.map(x=>x[2])),y=v=>10+165*(hi-v)/(hi-lo||1)
 return '<svg viewBox="0 0 720 205">'+r.map(([d,o,h,l,c],i)=>'<g stroke="'+(c>=o?'#079e81':'#db4763')+'" transform="translate('+(i*10+5)+',0)"><title>'+d+' · O '+o+' H '+h+' L '+l+' C '+c+'</title><path d="M0 '+y(h)+' V'+y(l)+'"/><path stroke-width="6" d="M0 '+y(o)+' V'+(y(c)+.1)+'"/></g>').join('')+'<text x="652" y="15" font-size="12">'+money(hi)+'</text><text x="652" y="175" font-size="12">'+money(lo)+'</text><text y="200" font-size="12">'+r[0][0]+' → '+r.at(-1)[0]+' · '+label+'</text></svg>'
}
async function inspect(i){
 detailBars=null;let r=current=filtered[start+i],s=r[0],ticket=++request
 $('detail').innerHTML='<div class=row><h2>'+s+' · ₹'+money(r[1])+'</h2>'+pct(r[2])+btn('Close','closePanel()')+'</div><small>'+r[11]+' · '+r[10]+' IST</small><p>' +btn('5 min · Angel One','study(1)')+btn('Corporate actions','study(2)')+btn('Stage history','study(3)')+'</p><div id=study></div><div id=bars>Loading NSE history…</div><hr><div class=row>'+field('qty','Paper qty',1)+btn('Paper buy','trade(1)')+btn('Paper sell','trade(-1)')+'</div><p id=msg></p><div class=row>'+field('target','Alert ₹',alerts[s]?.[0]||'')+btn('Set alert','setAlert(true)')+btn('Remove','setAlert(false)')+'</div><p>Alerts update in the open NSE universe tab. Paper fills use the displayed snapshot.</p>'
 $('detail').showModal()
 try{
 let r=await api('/history?s='+encodeURIComponent(s));if(ticket!==request)return
 if(r.length<2)throw Error()
 let x=detailBars=analytics([s,'NSE',r])
 $('bars').innerHTML=candles(r)+'<p>RSI '+money(x.rsi)+' · 50D volume '+money(x.vol)+'× · '+(x.trend?'Stage 2 style':'Trend filter missed')+'</p>'+[20,50,150,200].map(n=>'SMA '+n+' · '+(r.length>=n?money(x.ma(n)):'—')).join(' &nbsp; ')+'<p>'+field('fast','Fast',20)+field('slow','Slow',50)+btn('Backtest','backtest(-1)')+'</p><div id=out></div><small>SMA crossover · next open · 0.1% per side · simulated</small>';backtest(-1)
 }catch{if(ticket===request)$('bars').textContent='NSE history unavailable for this instrument.'}
}
function closePanel(){$('detail').close();request++}
function setAlert(on){if(on&&val('target')>0)alerts[current[0]]=[val('target'),val('target')>=current[1]?1:-1];else delete alerts[current[0]];localStorage.alerts=JSON.stringify(alerts);grid();closePanel()}
function account(){
 let cash=1e6,pos={}
 for(let [s,q,p] of paper){cash-=q*p;pos[s]=(pos[s]||0)+q}
 return {cash,pos}
}
function trade(side){
 let q=val('qty')*side,[s,p]=current,{cash,pos}=account()
 if(!Number.isSafeInteger(q)||q*side<=0||q*p>cash||q+(pos[s]||0)<0||p<=0)return $('msg').textContent='Check quantity, available cash or holdings.'
 paper.push([s,q,p,new Date().toLocaleString(),current[10]])
 localStorage.paper=JSON.stringify(paper);$('msg').textContent='Simulated fill · '+q+' '+s+' · held '+((pos[s]||0)+q)
}
function journal(){
 let {pos,cash}=account(),hold=Object.entries(pos).filter(x=>x[1]),total=cash
 $('body').innerHTML='<section><h2>Virtual account · ₹10 lakh starting cash</h2><p>Available ₹'+money(cash)+'</p>'+hold.map(([s,q])=>{let p=universe.find(x=>x[0]===s)?.[1];total+=p*q;return '<p>'+s+' × '+q+' · ₹'+money(q*p)+'</p>'}).join('')+'<strong>Equity ₹'+(Number.isFinite(total)?money(total):'Awaiting quotes')+'</strong><p>Open a stock in NSE universe to simulate a fill. No commissions or slippage.</p></section><section><h2>Trade journal</h2>'+paper.slice().reverse().map(([s,q,p,d,t])=>'<p>'+d+' · '+(q>0?'BUY':'SELL')+' '+Math.abs(q)+' '+s+' @ ₹'+p+' · quote '+t+'</p>').join('')+'</section>'
}
let chain,legs=[]
async function options(s='NIFTY',expiry=''){
 let ticket=++request;legs=[]
 $('body').innerHTML='<section><div class=row>'+['NIFTY','BANKNIFTY'].map(v=>btn(v,"options('"+v+"')",v===s)).join(' ')+'<div id=exp></div></div><div id=chain>Fetching Angel One contracts…</div></section>'
 try{
 let c=await api('/options?s='+s+'&expiry='+expiry);if(ticket!==request)return
 chain=c
 $('exp').innerHTML='<select onchange="options(&quot;'+s+'&quot;,this.value)">'+c.dates.map(d=>'<option '+(d===c.expiry?'selected':'')+'>'+d+'</option>').join('')+'</select>'
 let strikes=[...new Set(c.rows.map(x=>x[0]))],oi=t=>c.rows.filter(x=>x[1]===t).reduce((n,x)=>n+x[4],0)
 $('chain').innerHTML='<p>Spot ₹'+money(c.spot)+' · PCR for displayed strikes '+(oi('CE')?money(oi('PE')/oi('CE')):'—')+' · '+c.rows[0][5]+' IST</p><div id=legs></div><div class="scroll market"><table><tr><th>Call OI</th><th>Call LTP</th><th>Strike</th><th>Put LTP</th><th>Put OI</th><th>Straddle</th></tr>'+strikes.map(k=>{
 let [a,b]=['CE','PE'].map(t=>c.rows.find(x=>x[0]===k&&x[1]===t))
 let cell=x=>x?btn(money(x[3]),'addLeg('+c.rows.indexOf(x)+')'):'—'
 return '<tr><td>'+num(a?.[4]||0)+'</td><td>'+cell(a)+'</td><td><b>'+k+'</b></td><td>'+cell(b)+'</td><td>'+num(b?.[4]||0)+'</td><td>'+(a&&b?money(a[3]+b[3]):'—')+'</td></tr>'
 }).join('')+'</table></div>';payoff()
 }catch{if(ticket===request)$('chain').textContent='Option feed unavailable. Select the index to retry.'}
}
function addLeg(i){legs.push([chain.rows[i],1]);payoff()}
function payoff(){
 $('legs').innerHTML='<b>Expiry simulator</b> · Click a premium to add one lot. '+legs.map(([[k,t],d],i)=>btn((d>0?'Long ':'Short ')+k+t,'legs['+i+'][1]*=-1;payoff()')).join(' ')+(legs.length?btn('Clear','legs=[];payoff()')+'<p>Click a leg to reverse it. Estimated expiry P&L before fees</p>'+[-5,-2,0,2,5].map(m=>{let v=chain.spot*(1+m/100);return m+'% → ₹'+money(legs.reduce((n,[[k,t,l,p],d])=>n+l*d*(Math.max(0,t==='CE'?v-k:k-v)-p),0))}).join(' · '):'')+'<br><br>'
}
function compare(){
 $('body').innerHTML='<section><h2>Compare NSE stocks</h2><input id=one value=RELIANCE> <input id=two value=TCS> '+btn('Compare','pair()')+'<div class=pair id=pair></div></section>';pair()
}
async function pair(){
 let t=++request;$('pair').textContent='Loading daily history…'
 let vals=await Promise.all(['one','two'].map(async id=>{
 let s=$(id).value.toUpperCase().trim()
 if(!universe.some(r=>r[0]===s))return 'Choose a listed symbol'
 try{let bars=await api('/history?s='+encodeURIComponent(s)),c=bars.map(r=>r[4]).slice(-252);if(c.length<2)throw Error()
 return '<section><h2>'+s+' '+pct(100*(c.at(-1)/c[0]-1))+'</h2>'+c.length+' sessions · '+bars.at(-1)[0]+'<div id=plot>'+chart(c,true)+'</div><h3>Monthly returns</h3>'+Object.entries(Object.fromEntries(bars.map(r=>[r[0].slice(0,7),r[4]]))).map(([m,p],i,a)=>i?'<p>'+m+' '+pct(100*(p/a[i-1][1]-1))+'</p>':'').join('')+'</section>'}catch{return 'History unavailable'}
 }))
 if(t===request)$('pair').innerHTML=vals.join('')
}
function calc(){
 $('body').innerHTML='<section><h2>Position sizing</h2>'+field('capital','Capital',100000)+field('risk','Risk %',1)+field('entry','Entry',500)+field('stop','Stop',490)+'<p id=size></p></section><section><h2>Monthly SIP estimate</h2>'+field('amt','Monthly ₹',5000)+field('rate','Annual %',10)+field('yrs','Years',10)+'<p id=sip></p></section>'
 let update=()=>{let r=val('rate')/1200,n=val('yrs')*12,d=Math.abs(val('entry')-val('stop'))
 $('size').textContent=d&&val('entry')>0?'Units · '+Math.max(0,Math.floor(Math.min(val('capital')/val('entry'),val('capital')*val('risk')/100/d))):'Check entry and stop'
 $('sip').textContent='Projected value at month end ₹'+money(val('amt')*(r?((1+r)**n-1)/r:n))}
 $('body').oninput=update;update()
}
async function snapshot(){
 try{marketInfo=await api('/market');universe=marketInfo.rows.filter(r=>/^[A-Z0-9&-]+$/.test(r[0])&&r[1]>0);live=Object.fromEntries(universe.filter(r=>r[11]==='Angel One').map(r=>[r[0],[r[1],r[10]]]))
 if(page===5&&!$('detail').open){let y=$('grid').scrollTop;grid();$('grid').scrollTop=y}else if(page===7)journal();else if(page<5)list()
 }catch{if(page===5)$('stamp').textContent='Snapshot unavailable · retrying automatically'}
}
desk(5);snapshot();setInterval(snapshot,30000)


async function study(k){
 let target=$('study'),s=current[0],ticket=++study.version
 target.textContent='Loading…'
 try{
 if(k===3){
 if(!detailBars){target.textContent='Wait for daily history and try again.';return}
 let r=detailBars.r
 let tests=r.slice(251).map((v,i)=>[v[0],analytics([s,'',r.slice(0,i+252)]).trend])
 target.textContent='Stage 2 style · last 252 sessions per test · '+tests.filter(x=>x[1]).length+' passing days of '+tests.length+'. Entries during sample: '+(tests.filter((x,i)=>i&&x[1]&&!tests[i-1][1]).map(x=>x[0]).join(', ')||'none')
 return
 }
 let rows=await api((k===1?'/intraday':'/actions')+'?s='+encodeURIComponent(s))
 if(ticket!==study.version)return
 if(k===2){target.textContent=rows.map(x=>x.exDate+' · '+x.purpose).join(' | ')||'No actions returned in two years.';return}
 if(!rows.length)throw Error()
 let sum=0,total=0
 for(let [,o,h,l,c,v] of rows){sum+=v*(h+l+c)/3;total+=v}
 let first=rows.filter(x=>x[0].slice(-5)<'09:30'),hi=Math.max(...first.map(x=>x[2])),lo=Math.min(...first.map(x=>x[3])),last=rows.at(-1)[4]
 target.innerHTML=candles(rows,'5m IST')+'<p>Session VWAP estimate ₹'+(total?money(sum/total):'—')+' · '+(first.length===3?'First 15 min ₹'+money(lo)+' – '+money(hi)+' · '+(last>hi?'Above range':last<lo?'Below range':'In range'):'Opening range incomplete')+'</p>'
 }catch{target.textContent='No data returned for this request.'}
}
study.version=0
async function showIndices(){
 $('body').innerHTML='<section><h2>NSE closing report</h2><div id=ix class=scroll>Loading daily indices…</div></section>'
 let target=$('ix')
 try{
 let rows=await api('/indices')
 target.innerHTML='<p>'+rows[0].date+' · '+rows.length+' indices</p><table><thead><tr><th>Index</th><th>Close</th><th>Change</th><th>P/E</th><th>P/B</th><th>Yield %</th></tr></thead><tbody>'+rows.sort((a,b)=>b.pctChange-a.pctChange).map(x=>'<tr><td>'+x.indexName.replaceAll('<','&lt;')+'</td><td>'+money(x.close)+'</td><td>'+pct(x.pctChange||0)+'</td><td>'+money(x.pe)+'</td><td>'+money(x.pb)+'</td><td>'+money(x.divYield)+'</td></tr>').join('')+'</tbody></table>'
 }catch{target.textContent='NSE report unavailable.'}
}

async function deepScan(){
 let id=++scanRun,items=filtered.slice(),skip=0,done=0
 ranked=[]
 let panel=$('deep');panel.innerHTML='<div class=row><b id=progress></b>'+btn('Stop','scanRun++;this.textContent="Stopped"'.replaceAll('"','&quot;'))+'</div><div class=scroll id=ranked style="max-height:360px"></div>'
 let rule=$('rule').value
 for(let row of items){
  if(id!==scanRun||!panel.isConnected)return
  $('progress').textContent=rule+' · '+done+' / '+items.length+' · '+skip+' unavailable · '+ranked.length+' matches · '+row[0]
  try{
   let bars=await api('/history?s='+encodeURIComponent(row[0]))
   if(id!==scanRun||!panel.isConnected)return
   if(bars.length<({Trend:252,Breakout:56,Breakdown:56,RSI:15,Volume:51,MACD:35,Engulfing:2,Strength:64}[rule]))throw Error()
   let x=analytics([row[0],'',bars]),last=bars.at(-1),prev=bars.at(-2)
   let ema=(a,n)=>{let z=a[0];return a.map(v=>z+=(v-z)*2/(n+1))}
   let slow=ema(x.c,26),macd=ema(x.c,12).map((v,j)=>v-slow[j]),signal=ema(macd,9)
   let rs=100*(x.price/x.c.at(-64)-1)
   let ok={Trend:x.trend,Breakout:x.breakout,Breakdown:x.price<Math.min(...bars.slice(-56,-1).map(r=>r[3])),RSI:x.rsi<30,Volume:x.vol>=2,MACD:macd.at(-1)>signal.at(-1)&&macd.at(-2)<=signal.at(-2),Engulfing:prev[1]>prev[4]&&last[1]<prev[4]&&last[4]>prev[1],Strength:rs>0}[rule]
   if(ok){
    ranked.push([x.s,last[0],x.price,x.rsi,x.vol,rs])
    if(rule==='Strength')ranked.sort((a,b)=>b[5]-a[5])
    $('ranked').innerHTML='<table><tr><th>Symbol</th><th>Date</th><th>Close</th><th>RSI</th><th>Vol ×</th><th>63D</th></tr>'+ranked.map(([s,d,p,r,v,m])=>'<tr><td>'+s+'</td><td>'+d+'</td><td>'+money(p)+'</td><td>'+money(r)+'</td><td>'+money(v)+'</td><td>'+pct(m)+'</td></tr>').join('')+'</table>'
   }
  }catch{skip++}
  done++
  await new Promise(resolve=>setTimeout(resolve,350))
 }
 if(id===scanRun&&panel.isConnected)$('progress').textContent=rule+' complete · '+done+' processed · '+skip+' unavailable · '+ranked.length+' matches'
}
