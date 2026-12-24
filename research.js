const safeText=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;')
function dataTable(head,rows){
 return '<div class="scroll market"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+safeText(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
async function telegramStatus(){
 const el=$('tg')
 try{
 const t=await api('/telegram')
 el.innerHTML='<b>Telegram alerts</b> · '+(t.paired?safeText(t.status):'Not paired. Run Telegram-Setup.cmd in the Orbit folder with a dedicated BotFather token. Press Start in your private chat and verify the recipient.')+' '+btn('Check status','telegramStatus()')
 }catch{el.textContent='Telegram status unavailable'}
}
async function fundamentals(){
 const cols=['Symbol','P/E','Adj. P/E','Yield %','FY ended','ROE %','ROCE %','Debt / equity','Revenue YoY %','Profit YoY %']
 const inputs=[['roe','Min ROE %'],['roce','Min ROCE %'],['debt','Max debt / equity'],['revenue','Min revenue growth %'],['profit','Min profit growth %']]
 $('body').innerHTML='<section class=hero><div class=row><strong>Company fundamentals</strong><span class=push id=coverage>Loading financials…</span></div><p id=source></p></section><section><div class=row><input id=peSymbol placeholder="Symbol or company" aria-label="Filter symbol"><select id=screen><option>All symbols</option><option>Positive P/E</option><option>P/E under 15</option><option>Below adjusted P/E</option><option>Missing P/E</option></select>'+field('maxPE','Max P/E')+field('minYield','Min earnings yield %')+'</div><div class=row style="margin:18px 0">'+inputs.map(([id,l])=>field(id,l)).join('')+'</div><div class=row><label><input type=checkbox id=complete> All five metrics available</label><button id=quality>Quality</button><button id=growth>Growth</button><button id=clearAll>Clear filters</button><button id=exportAnnual>Export CSV</button><b class=push id=matches></b></div><div class=row style="margin-top:12px"><small id=range></small><button class=push id=prevAnnual>Previous</button><button id=nextAnnual>Next</button></div><details style="margin:16px 0"><summary style="cursor:pointer">How these figures are calculated</summary><p>ROE = net income / average shareholders’ equity. ROCE = EBIT / average (total assets − current liabilities). Debt / equity = fiscal year-end total debt / shareholders’ equity.</p><p>Growth compares operating revenue and net income against the prior fiscal year. Non-positive bases, unmatched periods and missing figures show — and fail active filters. Returns require positive opening and closing capital. Bank ROCE may be unavailable.</p><p>Ratios use unrounded values. Select a company to inspect the annual inputs. Annual data and P/E have separate dates.</p></details><div id=peRows>Fetching results…</div></section>'
 const el=$('peRows')
 let data,stats,sort=5,dir=-1,rows=[],timer,lookup=0,offset=0
 const query=()=>$('peSymbol').value.toUpperCase().trim()
 function draw(){
  if(!el.isConnected||!stats)return
  let search=query(),mode=$('screen').selectedIndex
  let tests=[['maxPE',1,-1],['minYield',3,1],...inputs.map(([id],i)=>[id,i+5,i===2?-1:1])].filter(([id])=>$(id).value!=='').map(([id,i,d])=>[i,d,val(id)])
  let loaded=Object.keys(stats.rows).length
  $('coverage').textContent=loaded+' annual records · '+stats.processed+' / '+stats.total+' checked · '+stats.complete+' with all five · '+stats.missing+' unavailable · '+stats.failed+' failed'
  $('source').textContent='NSE P/E · '+data.date+'   |   Yahoo Finance annual statements · '+stats.status
  rows=[]
  const prices=new Map(data.rows.map(r=>[r[0],r]))
  for(let s of stats.symbols){
   let [,p,a]=prices.get(s)||[s,null,null]
   if(!(s+" "+stats.companies[s][0].toUpperCase()).includes(search)||![true,p,p&&p<15,p&&a&&p<a,!p][mode])continue
   let row=[s,p,a,p?100/p:null,...(stats.rows[s]||Array(6).fill(null))]
   if($('complete').checked&&row.slice(5).includes(null))continue
   if(tests.every(([i,d,v])=>row[i]!=null&&d*(row[i]-v)>=0))rows.push(row)
  }
  rows.sort((a,b)=>a[sort]==null?b[sort]==null?0:1:b[sort]==null?-1:dir*(typeof a[sort]==='string'?a[sort].localeCompare(b[sort]):a[sort]-b[sort]))
  $('matches').textContent=rows.length+' matches · '+rows.filter(r=>r[4]).length+' with statements'
  if(offset>=rows.length)offset=0
  $('range').textContent=rows.length?(offset+1)+' – '+Math.min(rows.length,offset+100)+' of '+rows.length:'No rows'
  $('prevAnnual').disabled=offset===0
  $('nextAnnual').disabled=offset+100>=rows.length
  let y=el.firstChild?.scrollTop||0,x=el.firstChild?.scrollLeft||0
  el.innerHTML='<div class="market scroll"><table><thead><tr>'+cols.map((h,i)=>'<th data-i="'+i+'">'+h+(i===sort?dir===1?' ↑':' ↓':'')+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(offset,offset+100).map((r,i)=>'<tr data data-row="'+(offset+i)+'">'+r.map((v,j)=>'<td>'+(j===0?'<b>'+safeText(v)+'</b>':j===4?safeText(v):v==null?'—':j===7?v.toFixed(3):money(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(!rows.length?'No matches in the data loaded so far.':'')+'</div>'
  el.firstChild.scrollTop=y;el.firstChild.scrollLeft=x
 }
 async function refresh(s=''){
  let ticket=++lookup
  try{
   if(!data?.rows?.length)data=await api('/research?s=PE').then(r=>r.data?.rows?r.data:null).catch(()=>null)||{date:'unavailable',rows:[]}
   let next=await api('/annual?s='+encodeURIComponent(s))
   if(!el.isConnected||ticket!==lookup)return
   stats=next;draw()
  }catch{if(el.isConnected)$('coverage').textContent='Refresh failed · retrying'}
 }
 el.onclick=async e=>{
  let h=e.target.closest('th'),r=e.target.closest('tr[data-row]')
  if(h){let i=+h.dataset.i;dir=i===sort?-dir:-1;sort=i;offset=0;draw();return}
  if(!r)return
  let symbol=rows[+r.dataset.row][0],box=$('detail')
  box.innerHTML='<div class=row><h2>'+safeText(symbol)+' · '+safeText(stats.companies[symbol].join(' · '))+' · Annual inputs</h2><button class=push onclick="this.closest(&quot;dialog&quot;).close()">Close</button></div><div id=values>Checking statements…</div>'
  box.showModal()
  let target=$('values')
  try{
   let d=(await api('/annual?s='+encodeURIComponent(symbol))).detail
   target.innerHTML=d?'<p>Yahoo Finance · ₹ crore</p>'+dataTable(['Statement item',d.prev||'Prior FY',d.date],['OperatingRevenue','NetIncome','StockholdersEquity','EBIT','TotalAssets','CurrentLiabilities','TotalDebt'].map(k=>[k.replace(/([a-z])([A-Z])/g,'$1 $2'),...[d.previous,d.current].map(y=>y[k]==null?'—':money(y[k]/1e7))])):'Annual data pending or missing. Reopen to check after the next update.'
  }catch{target.textContent='No statement response.'}
 }
 $('prevAnnual').onclick=()=>{offset-=100;draw();el.firstChild.scrollTop=0}
 $('nextAnnual').onclick=()=>{offset+=100;draw();el.firstChild.scrollTop=0}
 let controls=['peSymbol','screen','maxPE','minYield','complete',...inputs.map(a=>a[0])]
 for(let id of controls)$(id).oninput=()=>{offset=0;draw();if(id==='peSymbol'){clearTimeout(timer);timer=setTimeout(()=>{if(el.isConnected)refresh(query())},400)}}
 $('clearAll').onclick=()=>{for(let id of controls)$(id).value='';$('screen').selectedIndex=0;$('complete').checked=false;sort=5;dir=-1;offset=0;draw()}
 for(const [id,values] of [['quality',[15,15,0.5]],['growth',['','','',15,20]]]){
  $(id).onclick=()=>{$('clearAll').click();values.forEach((v,i)=>$(inputs[i][0]).value=v);draw()}
 }
 $('exportAnnual').onclick=()=>{let a=document.createElement('a');a.download='orbit-fundamentals.csv';a.href=URL.createObjectURL(new Blob([ [cols,...rows].map(r=>r.join(',')).join('\n') ]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 await refresh()
 let poll=setInterval(()=>{if(!el.isConnected)clearInterval(poll);else if(!document.hidden)refresh(query())},15000)
}
async function surveillance(k){
 $('body').innerHTML='<section><div class=row>'+['Ban','ASM','GSM'].map(v=>btn(v==='Ban'?'F&O ban':v,"surveillance('"+v+"')",k===v)).join(' ')+'<input id=regQuery placeholder="Filter securities"></div><div id=regs>Checking NSE report…</div></section>'
 let el=$('regs')
 if(k==='Ban')mwplDesk(el)
 el.insertAdjacentHTML('afterend','<details><summary>Membership changes · saved reports</summary><div id=regHistory></div></details>')
 const log=$('regHistory')
 api('/exchange-changes?s='+k).then(x=>{
  if(!log.isConnected)return
  log.innerHTML='<p>'+x.dates.length+' reports · '+(k==='Ban'?'NSE ban trade dates':'Local observation dates, compared by symbol and surveillance code')+'. Changes compare consecutive available reports. Missing dates may hide intermediate changes.</p>'+(x.dates.length<2?'Waiting for a second dated report.':dataTable(['Observed','Compared with','Symbol','Code','Change'],x.events))+dataTable(['Date','Records'],x.dates)
 }).catch(()=>log.textContent='History unavailable.')
 try{
 let {data,ts}=await api('/research?s='+k)
 if(!el.isConnected)return
 let rows=k==='Ban'?data.symbols.map(s=>[s,data.date]):data
 function draw(){
 let query=$('regQuery').value.trim().toUpperCase(),matches=rows.filter(r=>r.join(' ').toUpperCase().includes(query))
 el.innerHTML='<p>'+matches.length+' of '+rows.length+' records · fetched '+ist(ts*1000)+' IST · check the exchange date before use</p>'+dataTable(k==='Ban'?['Symbol','Ban trade date']:['Symbol','Company','Code','Measure','Exchange date'],matches)
 }
 $('regQuery').oninput=draw;draw()
 }catch{el.textContent='Report unavailable. No ban or surveillance status can be inferred.'}
}
let archive=[]
function archiveView(){
 $('body').innerHTML='<section><h2>Expired option backtest</h2><div class=row><input aria-label="Underlying symbol" id=under value=NIFTY><label>Expiry <input id=expiryDay type=date min=2024-07-08 value=2026-12-15></label>'+field('days','Calendar days (2–15)',7)+btn('Load series','loadSeries()',true)+'</div><p>Daily NSE derivatives files · choose an actual expired contract date. Only traded contracts with at least two available sessions appear.</p><div id=archive></div></section>'
 loadSeries()
}
async function loadSeries(){
 const target=$('archive'),symbol=$('under').value.toUpperCase().trim(),expiry=$('expiryDay').value,days=val('days'),ticket=++request
 if(!Number.isInteger(days)||days<2||days>15||!expiry||!symbol){target.textContent='Check symbol, expiry and days.';return}
 target.textContent='Reading daily NSE archives…'
 try{
 let d=await api('/expired?s='+encodeURIComponent(symbol)+'&expiry='+expiry+'&days='+days)
 if(ticket!==request)return
 archive=d
 if(!d.length){target.textContent='No traded series for this symbol and expiry. Check the date.';return}
 let spot=d[0][2].at(-1)[4]
 let nearest=d.reduce((i,c,j)=>Math.abs(c[0]-spot)<Math.abs(d[i][0]-spot)?j:i,0)
 target.innerHTML='<h2>'+safeText(symbol)+' · '+expiry+' · '+d.length+' contracts</h2><div class=row><select id=pick>'+d.map(([k,t],j)=>'<option value="'+j+'" '+(j===nearest?'selected':'')+'>'+k+' '+t+'</option>').join('')+'</select><select id=side><option>Long</option><option>Short</option></select>'+field('lots','Lots',1)+field('fees','Total costs ₹',0)+'</div><p id=dates></p><div id=bt></div>'
 const minute=document.createElement('button')
 minute.textContent='Replay selected contract by minute'
 minute.onclick=()=>{const [strike,kind,bars]=d[val('pick')],date=bars[val('date0')][0];desk(30,{symbol,expiry,strike,kind,date,lot:bars[0][5]})}
 $('dates').before(minute)
 $('pick').onchange=chooseSeries
 for(let id of ['side','lots','fees'])$(id).oninput=simulate
 chooseSeries()
 multiArchive(target,d,expiry,spot)
 }catch{if(ticket===request)target.textContent='Unable to load the archive. Verify expiry, symbol and connection.'}
}
function chooseSeries(){
 let bars=archive[val('pick')][2]
 $('dates').innerHTML=['Entry open','Exit close / expiry'].map((label,j)=>label+' <select id="date'+j+'">'+bars.map(([d],i)=>'<option value="'+i+'" '+(i===(j?bars.length-1:0)?'selected':'')+'>'+d+'</option>').join('')+'</select> ').join('')
 $('date0').onchange=$('date1').onchange=simulate
 simulate()
}
function simulate(){
 let [strike,type,bars]=archive[val('pick')],a=val('date0'),b=val('date1'),n=val('lots'),fee=val('fees'),side=$('side').selectedIndex?-1:1,entry=bars[a][1],units=bars[a][5]*n
 if(b<a||!Number.isSafeInteger(n)||n<=0||fee<0||entry<=0||!units||bars.slice(a,b+1).some(r=>r[5]!==bars[a][5])){$('bt').textContent='Check dates, positive integer lots, opening price, costs and unchanged lot size.';return}
 let path=bars.slice(a,b+1).map((r,j)=>{
 let expiry=a+j===bars.length-1
 let exit=expiry?Math.max(0,(r[3]-strike)*(type==='CE'?1:-1)):r[2]
 return [r[0],money(r[1]),money(r[2]),expiry?money(r[3]):'—',num(r[6]),money(exit),side*(exit-entry)*units-fee]
 })
 let pnl=path.at(-1)[6]
 $('bt').innerHTML='<section class=hero><small>Simulated net P&L · '+units+' units</small><br><strong>₹'+money(pnl)+'</strong><p>Entry at reported open. Exit at close or intrinsic value using final underlying settlement. Includes entered costs only. No margin or delivery modelling.</p></section>'+dataTable(['Traded date','Open','Close','Final settlement','Volume','Exit value','Net P&L ₹'],path.map(r=>[...r.slice(0,6),money(r[6])]))
}
async function mwplDesk(host){
 const card=document.createElement('section')
 host.before(card)
 card.textContent='Reading NSE combined open interest…'
 try{
  const d=await api('/mwpl')
  if(!card.isConnected)return
  if(!d.rows.length)throw Error()
  const restricted=r=>r[3]==='No Fresh Positions'
  card.innerHTML=`<div class=row><h2>Position limits · MWPL</h2><button class=push>Export CSV</button></div>
  <p>NSE combined report ${d.date} · Change in percentage points vs ${d.prior||'unavailable'}. Usage is futures-equivalent OI divided by MWPL. The next-day limit comes directly from NSE.</p>
  <div id=limitTabs></div><p><input type=search placeholder="Find symbol" aria-label="MWPL symbol"> <select aria-label="Sort MWPL"><option>Highest usage</option><option>Largest increase</option><option>Largest decrease</option></select></p><div id=limitRows></div>`
  const groups=[['All stocks',()=>true],['No fresh positions',restricted],['Usage ≥ 80%',r=>r[1]>=80],['Rising usage',r=>r[2]>0]]
  const head=['Symbol','Used %','Change pp','Next day limit','MWPL','Futures-equivalent OI','Raw OI']
  const input=card.querySelector('input'),sort=card.querySelector('select')
  let active=0
  const tabs=$('limitTabs'),table=$('limitRows')
  function draw(){
   tabs.innerHTML=groups.map(([name,test],i)=>'<button aria-pressed="'+(i===active)+'">'+name+'<strong>'+d.rows.filter(test).length+'</strong></button>').join('')
   const rows=d.rows.filter(r=>groups[active][1](r)&&r[0].includes(input.value.toUpperCase().trim()))
   if(sort.selectedIndex)rows.sort((a,b)=>a[2]==null?1:b[2]==null?-1:(a[2]-b[2])*(sort.selectedIndex===1?-1:1))
   table.innerHTML=rows.length?dataTable(head,prettyRows(rows)):'No matches'
   table.querySelectorAll('tbody tr').forEach((tr,i)=>{
    const r=rows[i]
    tr.cells[1].style.backgroundImage='linear-gradient(to right,'+(restricted(r)?'#ed657144':'#13bd9b35')+' '+Math.min(100,r[1])+'%, transparent 0)'
    if(restricted(r))tr.cells[3].className='down'
   })
   card.querySelector('button').onclick=()=>wideCSV('orbit-mwpl-'+d.date,head,rows)
  }
  tabs.onclick=e=>{const i=[...tabs.children].indexOf(e.target.closest('button'));if(i>=0){active=i;draw()}}
  input.oninput=sort.onchange=draw;draw()
 }catch{card.textContent='NSE combined report unavailable.'}
}
