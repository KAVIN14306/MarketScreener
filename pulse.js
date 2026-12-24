function pulseTime(t){return new Date(t*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'}
function pulseCards(items){
 return '<div class=row>'+items.map(([k,v])=>'<div style="flex:1;min-width:110px"><small>'+safeText(k)+'</small><br><strong>'+safeText(v)+'</strong></div>').join('')+'</div>'
}
async function issueTracker(){
 $('body').innerHTML='<section class=hero id=issueMeta>Checking NSE issues…</section><section><div class=row><input placeholder="Company or symbol" id=issueQuery><select id=issueFilter><option>All tracked</option><option>Open by date</option><option>Upcoming</option><option>Closed</option><option>Saved</option></select><button id=issueRefresh>Refresh</button></div><p id=issueStatus></p><div id=issueRows></div></section>'
 const box=$('issueRows'),saved=new Set(JSON.parse(localStorage.orbitIssues||'[]'))
 $('issueRefresh').onclick=issueTracker
 const get=k=>api('/pulse?s='+k).catch(()=>null)
 const current=await get('issues')
 if(!box.isConnected)return
 const records=new Map()
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'})
 function date(s){const t=Date.parse(s+' 12:00:00 GMT+0530');return Number.isFinite(t)?new Date(t).toISOString().slice(0,10):''}
 const stage=r=>date(r[4])&&date(r[4])<today?'Closed':date(r[3])>today?'Upcoming':date(r[3])&&date(r[4])?'Open by date':r[9]
 function merge(feed){
  for(const r of feed?.rows||[])records.set(r[1]+' '+r[3],r)
 }
 function draw(){
  const all=[...records],q=$('issueQuery').value.toLowerCase(),mode=$('issueFilter').value
  const matches=all.filter(([k,r])=>(!q||r.join(' ').toLowerCase().includes(q))&&(mode==='All tracked'||(mode==='Saved'?saved.has(k):stage(r)===mode)))
  $('issueMeta').innerHTML=pulseCards(['Open by date','Upcoming','Closed'].map(n=>[n,all.filter(([,r])=>stage(r)===n).length]).concat([['Saved',saved.size]]))
  box.innerHTML=matches.map(([key,r],i)=>'<section><div class=row><h2>'+safeText(r[1])+'</h2><b>'+safeText(r[0])+' · '+safeText(r[2])+'</b><button class=push data-i="'+i+'">'+(saved.has(key)?'★ Saved':'☆ Save')+'</button></div><p>'+safeText(stage(r))+' · '+safeText(r[3])+' — '+safeText(r[4])+' · '+safeText(r[10])+'</p>'+pulseCards([['Price',r[5]],['Issue size',r[6]==null?'—':num(r[6])],['NSE bids / offered',r[7]==null?'—':money(r[7])+'×'],['Consolidated',r[8]==null?'—':money(r[8])+'×']])+'</section>').join('')||'No matching issues in available feeds.'
  box.onclick=e=>{
   if(e.target.dataset.i==null)return
   const k=matches[+e.target.dataset.i][0]
   if(saved.has(k))saved.delete(k);else saved.add(k)
   localStorage.orbitIssues=JSON.stringify([...saved]);draw()
  }
 }
 merge(current);draw()
 $('issueFilter').onchange=$('issueQuery').oninput=draw
 $('issueStatus').textContent=(current?'NSE '+(current.stale?'cached ':'')+pulseTime(current.timestamp):'Current issues unavailable')+' · Checking upcoming issues…'
 const upcoming=await get('upcoming')
 if(!box.isConnected)return
 merge(upcoming);merge(current);draw()
 $('issueStatus').textContent=(current?'NSE '+(current.stale?'cached ':'')+pulseTime(current.timestamp):'Current issues unavailable')+' · '+(upcoming?(upcoming.stale?'Cached · ':'')+upcoming.rows.length+' upcoming rows returned':'Upcoming feed unavailable')+'. Closed issues are locally retained snapshots. Dates do not confirm bidding availability.'
}
async function auctionView(){
 $('body').innerHTML='<section class=hero id=auctionMeta>Reading NSE pre-open auction…</section><section><div class=row><input id=auctionFind placeholder="Symbol"><select id=auctionMode><option>All series</option><option>EQ only</option><option>Gap up</option><option>Gap down</option><option>Buy imbalance ≥ 50%</option><option>Sell imbalance ≥ 50%</option></select>'+field('minGap','Min absolute gap %',0)+field('minTurn','Min turnover ₹',0)+'<button id=auctionRefresh>Refresh</button></div><p id=auctionAsOf></p><div class=row><b id=auctionCount></b><button id=auctionPrev>Previous</button><button id=auctionNext>Next</button></div><div id=auctionRows></div></section>'
 const box=$('auctionRows')
 $('auctionRefresh').onclick=auctionView
 try{
  const d=await api('/pulse?s=auction')
  if(!box.isConnected)return
  const cols=['Symbol','Series','Previous ₹','Auction ₹','Gap %','Final qty','Turnover ₹','Buy qty','Sell qty','Imbalance %','As of IST']
  $('auctionMeta').innerHTML=pulseCards([['NSE symbols',d.rows.length],['Gap up',d.rows.filter(r=>r[4]>0).length],['Gap down',d.rows.filter(r=>r[4]<0).length],['No price gap data',d.rows.filter(r=>r[4]==null).length]])
  $('auctionAsOf').textContent=(d.stale?'Cached · ':'')+'NSE auction '+(d.asof||pulseTime(d.timestamp))+' · Final or indicative price versus previous close. Imbalance = (buy − sell) / (buy + sell). Click a column to sort.'
  let sort=6,dir=-1,offset=0
  function draw(){
   const q=$('auctionFind').value.trim().toUpperCase(),mode=$('auctionMode').selectedIndex
   const rows=d.rows.filter(r=>r[0].includes(q)&&[true,r[1]==='EQ',r[4]>0,r[4]<0,r[9]>=50,r[9]<=-50][mode]&&(!val('minGap')||r[4]!=null&&Math.abs(r[4])>=val('minGap'))&&(!val('minTurn')||r[6]!=null&&r[6]>=val('minTurn')))
   rows.sort((a,b)=>a[sort]==null?b[sort]==null?0:1:b[sort]==null?-1:dir*(typeof a[sort]==='string'?a[sort].localeCompare(b[sort]):a[sort]-b[sort]))
   $('auctionCount').textContent=rows.length?(offset+1)+' – '+Math.min(offset+100,rows.length)+' of '+rows.length:'No matches'
   $('auctionPrev').disabled=!offset;$('auctionNext').disabled=offset+100>=rows.length
   box.innerHTML=dataTable(cols.map((k,i)=>k+(i===sort?(dir>0?' ↑':' ↓'):'')),rows.slice(offset,offset+100).map(r=>r.map(v=>typeof v==='number'?num(v):v)))
  }
  for(const id of ['auctionMode','auctionFind','minGap','minTurn'])$(id).oninput=()=>{offset=0;draw()}
  box.onclick=e=>{const h=e.target.closest('th');if(h){dir=h.cellIndex===sort?-dir:-1;sort=h.cellIndex;offset=0;draw()}}
  $('auctionPrev').onclick=()=>{offset-=100;draw()};$('auctionNext').onclick=()=>{offset+=100;draw()};draw()
 }catch{if(box.isConnected)$('auctionMeta').textContent='NSE auction unavailable. Use Refresh to retry.'}
}
async function sentiment(){
 $('body').innerHTML='<section id=mood class=hero>Loading market breadth…</section><div class=pair><section id=distribution></section><section id=institution>Checking cash flows…</section></div><section id=movers></section>'
 const mood=$('mood')
 api('/flows').then(d=>{
  if(!mood.isConnected)return
  const day=Object.keys(d).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]
  const a=d[day]['FII/FPI'][2],b=d[day].DII[2]
  $('institution').innerHTML='<h2>Institutional flows</h2><p>NSE provisional · '+safeText(day)+' · ₹ crore</p>'+pulseCards([['FII / FPI',money(a)],['DII',money(b)],['Combined',money(a+b)]])
 }).catch(()=>{if(mood.isConnected)$('institution').textContent='Cash flows unavailable'})
 async function refresh(){
  try{
   const d=await api('/market')
   if(!mood.isConnected)return
   const rows=d.rows.filter(r=>r[1]>0&&r[6]>0&&Number.isFinite(r[2])).sort((a,b)=>b[2]-a[2])
   if(!rows.length)throw Error()
   const count=f=>rows.filter(f).length,up=count(r=>r[2]>0),down=count(r=>r[2]<0),flat=rows.length-up-down
   const ratio=up+down?100*up/(up+down):50
   const mid=Math.floor(rows.length/2)
   mood.innerHTML='<div class=row><h2>'+(ratio>55?'Advances lead':ratio<45?'Declines lead':'Balanced breadth')+'</h2><span class=push>'+pulseTime(d.updated)+'</span></div>'+pulseCards([['Advancing',up],['Declining',down],['Flat',flat],['Median move',money((rows[mid][2]+rows[Math.floor((rows.length-1)/2)][2])/2)+'%'],['Near 52W high',count(r=>r[7]>0&&r[1]>=.98*r[7])],['Near 52W low',count(r=>r[8]>0&&r[1]<=1.02*r[8])]])+'<div style="height:10px;border-radius:8px;margin:16px 0;background:linear-gradient(to right,#13bb91 '+100*up/rows.length+'%,#c1cbd8 0 '+100*(up+flat)/rows.length+'%,#dc5572 0)"></div><small>Angel One + NSE rolling snapshot · traded symbols incl. ETFs · lead requires over 55% of moving names. Near means within 2%. Checks every 30s.</small>'
   const bins=[['≥ +5%',x=>x>=5],['+2 to <5%',x=>x>=2&&x<5],['0 to <2%',x=>x>0&&x<2],['Flat',x=>x===0],['−2 to <0%',x=>x>=-2&&x<0],['−5 to <−2%',x=>x>=-5&&x< -2],['< −5%',x=>x< -5]]
   $('distribution').innerHTML='<h2>Daily returns</h2>'+bins.map(([label,f],i)=>{const n=count(r=>f(r[2]));return '<div style="display:grid;grid-template-columns:95px 1fr 60px;align-items:center;margin:9px"><span>'+safeText(label)+'</span><div style="height:9px;background:'+['#0ab48b','#91a1bd','#e2647e'][Math.sign(i-3)+1]+';width:'+100*n/rows.length+'%"></div><b>'+n+'</b></div>'}).join('')
   const table=a=>dataTable(['Symbol','Price ₹','Move %','Volume'],a.map(r=>[r[0],money(r[1]),money(r[2]),num(r[6])]))
   $('movers').innerHTML='<div class=pair><div><h2>Top advances</h2>'+table(rows.filter(r=>r[2]>0).slice(0,10))+'</div><div><h2>Top declines</h2>'+table(rows.filter(r=>r[2]<0).slice(-10).reverse())+'</div></div>'
  }catch{if(mood.isConnected)mood.textContent='Snapshot unavailable. Retrying in 30 seconds.'}
  if(mood.isConnected)setTimeout(()=>{if(mood.isConnected)refresh()},30000)
 }
 refresh()
}
