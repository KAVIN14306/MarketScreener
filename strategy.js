function expiryRisk(parts,cost=0){
 if(!parts.length||!Number.isFinite(cost)||cost<0)throw Error('Check costs and legs.')
 let premium=0,slope=0
 for(const [[strike,type,lot,price],n] of parts){
  if(!(strike>0&&lot>0&&price>0&&Number.isFinite(price)&&Number.isSafeInteger(n)&&n&&Math.abs(n)<=1000))throw Error('Each contract needs a positive premium and 1–1,000 lots.')
  premium+=n*lot*price
  if(type==='CE')slope+=n*lot
 }
 const pnl=s=>parts.reduce((v,[[k,t,l],n])=>v+n*l*Math.max(0,t==='CE'?s-k:k-s),-premium-cost)
 const points=[...new Set([0,...parts.map(([[k]])=>k)])].sort((a,b)=>a-b)
 const values=points.map(pnl),roots=[]
 for(let i=0;i<points.length;i++){
  const v=values[i],p=points[i],q=points[i+1]
  if(Math.abs(v)<1e-7)roots.push(p)
  if(q!=null&&v*values[i+1]<0)roots.push(p-v*(q-p)/(values[i+1]-v))
 }
 if(slope*values.at(-1)<0)roots.push(points.at(-1)-values.at(-1)/slope)
 return {premium,pnl,roots,max:slope>0?Infinity:Math.max(...values),min:slope<0?-Infinity:Math.min(...values),points}
}
function riskPanel(parts,spot,cost){
 const r=expiryRisk(parts,cost)
 const low=Math.max(0,Math.min(spot,...r.points.slice(1))*.94),high=Math.max(spot,r.points.at(-1))*1.06
 const grid=Array.from({length:101},(_,i)=>low+(high-low)*i/100).concat(r.points.filter(x=>x>=low)).sort((a,b)=>a-b)
 const vals=grid.map(r.pnl),min=Math.min(0,...vals),max=Math.max(0,...vals)
 const x=s=>50+810*(s-low)/(high-low),y=v=>175-148*(v-min)/(max-min||1)
 const cards=[[r.premium>=0?'Debit':'Credit',money(Math.abs(r.premium))],['Max gain',isFinite(r.max)?money(Math.max(0,r.max)):'Unlimited'],['Max loss',isFinite(r.min)?money(Math.max(0,-r.min)):'Unlimited'],['Break-even prices',r.roots.map(money).join(' / ')||'None']]
 const warning=r.min>1e-6||r.max< -1e-6?'<p role=alert style="color:#b33d23"><b>Inconsistent premiums.</b> These prices imply a strictly one-sided payoff at every settlement. Quotes may be asynchronous. Do not treat this as an executable spread.</p>':''
 return warning+'<div class=row>'+cards.map(([k,v])=>'<div style="flex:1"><small>'+k+'</small><br><strong>'+v+'</strong></div>').join('')+'</div><svg style="max-width:940px;width:100%" viewBox="0 0 920 215"><rect x="50" y="20" width="810" height="'+(y(0)-20)+'" fill="#0cb89018"/><path d="M50 '+y(0)+'H860 M'+x(spot)+' 20V180" stroke="#899aba" stroke-dasharray="5 4"/><polyline fill="none" stroke="#3471cc" stroke-width="3" points="'+grid.map((s,i)=>x(s)+','+y(vals[i])).join(' ')+'"/><g fill="#667894" font-size="13"><text x="50" y="15">₹ '+money(max)+'</text><text x="50" y="193">₹ '+money(min)+'</text><text x="50" y="211">'+money(low)+'</text><text x="'+x(spot)+'" text-anchor="middle" y="211">Spot '+money(spot)+'</text><text x="860" text-anchor="end" y="211">'+money(high)+'</text></g></svg>'+dataTable(['Spot move','−10%','−5%','−2%','Flat','+2%','+5%','+10%'],[['Expiry P&L ₹',...[-10,-5,-2,0,2,5,10].map(v=>money(r.pnl(spot*(1+v/100))))]])
}
function presetParts(rows,spot,name){
 const strikes=[...new Set(rows.map(r=>r[0]))].filter(k=>['CE','PE'].every(t=>rows.some(r=>r[0]===k&&r[1]===t))).sort((a,b)=>a-b)
 if(!strikes.length)throw Error('No paired strikes available.')
 const center=strikes.reduce((a,b)=>Math.abs(a-spot)<=Math.abs(b-spot)?a:b)
 const spec={
 'Long straddle':[[0,'CE',1],[0,'PE',1]],
 'Long strangle':[[1,'CE',1],[-1,'PE',1]],
 'Bull call':[[0,'CE',1],[1,'CE',-1]],
 'Bear put':[[0,'PE',1],[-1,'PE',-1]],
 'Iron condor':[[-2,'PE',1],[-1,'PE',-1],[1,'CE',-1],[2,'CE',1]],
 'Iron fly':[[-1,'PE',1],[0,'PE',-1],[0,'CE',-1],[1,'CE',1]]
 }[name]
 return spec.map(([offset,t,n])=>{
  const k=strikes[strikes.indexOf(center)+offset],i=rows.findIndex(r=>r[0]===k&&r[1]===t)
  if(i<0)throw Error('Not enough paired strikes for that preset.')
  return [i,n]
 })
}
const optionPresets=['Long straddle','Long strangle','Bull call','Bear put','Iron condor','Iron fly']
function liveStrategy(){
 const panel=document.createElement('div')
 $('legs').append(panel)
 panel.innerHTML='<h2>Strategy analytics</h2><div class=row>'+optionPresets.map(n=>'<button>'+n+'</button>').join('')+'</div><p>Presets replace selected legs. Prices in ₹ at expiry, before fees and margin. Change quantities below. Net Greeks follow the chain.</p><div id=liveRisk></div>'
 const box=$('liveRisk')
 panel.onclick=e=>{
  if(e.target.tagName!=='BUTTON')return
  try{
   if(e.target.dataset.remove!=null)legs.splice(+e.target.dataset.remove,1)
   else legs=presetParts(chain.rows,chain.spot,e.target.textContent).map(([i,n])=>[chain.rows[i],n])
   payoff()
  }catch(err){box.textContent=err.message}
 }
 if(!legs.length)return
 box.innerHTML=legs.map(([[k,t],n],i)=>'<label>'+k+' '+t+' '+(n>0?'long':'short')+' lots <input type=number min=1 max=1000 style="width:78px" value="'+Math.abs(n)+'" data-leg="'+i+'"></label><button data-remove="'+i+'">Remove</button> ').join('')+'<div id=payCurve></div>'
 box.onchange=e=>{
  const n=e.target.valueAsNumber,i=+e.target.dataset.leg
  if(Number.isInteger(n)&&n>0&&n<=1000)legs[i][1]=Math.sign(legs[i][1])*n
  payoff()
 }
 try{$('payCurve').innerHTML=riskPanel(legs,chain.spot,0)}catch(e){$('payCurve').textContent=e.message}
}
function basketReplay(data,selections,from,to,expiry,fees,atClose=false){
 if(!from||!to||to<from||selections.length<2)throw Error('Choose at least two legs and aligned dates.')
 const entries=[],sets=[]
 for(const [i,n] of selections){
  const [k,t,bars]=data[i],map=new Map(bars.filter(b=>b[0]>=from&&b[0]<=to).map(b=>[b[0],b]))
  const a=map.get(from)
  if(!a||!map.has(to)||[...map.values()].some(b=>b[5]!==a[5]))throw Error('Entry and exit must trade for each leg with unchanged lots.')
  entries.push([[k,t,a[5],a[atClose?2:1]],n]);sets.push(map)
 }
 const risk=expiryRisk(entries,fees)
 const dates=[...new Set(sets.flatMap(m=>[...m.keys()]))].sort()
 const path=[]
 for(const d of dates){
  if(!sets.every(m=>m.has(d)))continue
  const vals=entries.map(([[k,t,l,p],n],i)=>{
   const b=sets[i].get(d)
   if(d===expiry&&!(b[4]>0))throw Error('No underlying settlement reported.')
   const price=d===expiry?Math.max(0,(b[4]-k)*(t==='CE'?1:-1)):b[2]
   return (price-p)*l*n
  })
  path.push([d,...vals,vals.reduce((a,b)=>a+b,-fees)])
 }
 let peak=0,dd=0
 for(const row of path){peak=Math.max(peak,row.at(-1));dd=Math.min(dd,row.at(-1)-peak)}
 return {path,entries,dd,skipped:dates.length-path.length,risk}
}
function multiArchive(target,data,expiry){
 const el=document.createElement('section')
 target.prepend(el)
 const days=[...new Set(data.flatMap(r=>r[2].map(b=>b[0])))].sort()
 const options=days.map(d=>'<option>'+d+'</option>').join('')
 el.innerHTML='<h2>Multi-leg replay · '+expiry+'</h2><p>Choose up to eight legs or start with a preset. Presets use the first available underlying close and enter from the next session. The universe requires expiry-day trading and can introduce selection bias.</p><div class=row id=mlPresets>'+optionPresets.map(n=>'<button>'+n+'</button>').join('')+'</div><div id=mlRows></div><div class=row><button id=mlAdd>Add leg</button><label>Entry <select id=mlPrice><option>Open</option><option>Close</option></select> <select id=mlStart>'+options+'</select></label><label>Exit close <select id=mlEnd>'+options+'</select></label>'+field('mlFees','All costs ₹',0)+'<button id=mlRun>Backtest legs</button></div><p>Daily prices may be asynchronous. Only shared dates are marked. Expiry uses intrinsic value. Costs deducted once. No margin, slippage or physical delivery modelling.</p><div id=mlReport></div>'
 const report=$('mlReport'),first=data.find(r=>r[2][0][0]===days[0])[2][0][4]
 let picks=[]
 $('mlEnd').value=days.at(-1)
 function draw(){
  report.textContent=''
  const box=$('mlRows')
  box.innerHTML=picks.map(([idx,n],i)=>'<div class=row style="margin:10px 0"><b>Leg '+(i+1)+'</b><select aria-label="Contract '+i+'">'+data.map(([k,t],j)=>'<option '+(idx===j?'selected':'')+'>'+k+' '+t+'</option>').join('')+'</select><select aria-label="Direction '+i+'"><option>Long</option><option '+(n<0?'selected':'')+'>Short</option></select><label>Lots <input type=number min=1 max=1000 value="'+Math.abs(n)+'" style="width:80px"></label><button>Remove</button></div>').join('')
  Array.from(box.children).forEach((row,i)=>{
   const [contract,side,lots,remove]=row.querySelectorAll('select,input,button')
   row.oninput=()=>{picks[i]=[contract.selectedIndex,(side.selectedIndex?-1:1)*lots.valueAsNumber];report.textContent=''}
   remove.onclick=()=>{picks.splice(i,1);draw()}
  })
 }
 function run(){
  try{
   const from=$('mlStart').value,to=$('mlEnd').value,cost=val('mlFees')
   const {path,entries,dd,skipped,risk}=basketReplay(data,picks,from,to,expiry,cost,$('mlPrice').selectedIndex===1)
   if($('mlPrice').selectedIndex&&from===expiry)throw Error('Choose a closing entry before expiry.')
   const ref=data[picks[0][0]][2].find(b=>b[0]===from)[4]
   report.innerHTML=(risk.min>1e-6||risk.max< -1e-6?'<p role=alert><b>Inconsistent entry quotes. Try a different entry date or price. Results are diagnostic only.</b></p>':'')+'<div class=row><strong>Net P&L ₹'+money(path.at(-1).at(-1))+'</strong><b>Drawdown ₹'+money(dd)+'</b><small>'+path.length+' shared sessions · '+skipped+' unmatched dates omitted</small></div>'+dataTable(['Session',...entries.map(([[k,t],n])=>k+t+' × '+n),'Net ₹'],path.map(([d,...v])=>[d,...v.map(money)]))+'<h3>Expiry payoff · reference is entry-day close</h3>'+riskPanel(entries,ref,cost)
  }catch(e){report.textContent=e.message}
 }
 function preset(name){
  try{
   picks=presetParts(data,first,name)
   $('mlStart').value=days[1]
   draw();run()
  }catch(e){report.textContent=e.message}
 }
 $('mlPresets').onclick=e=>{if(e.target.tagName==='BUTTON')preset(e.target.textContent)}
 $('mlAdd').onclick=()=>{if(picks.length<8){picks.push([0,1]);draw()}}
 $('mlRun').onclick=run
 for(const id of ['mlStart','mlEnd','mlFees','mlPrice'])$(id).oninput=()=>report.textContent=''
 preset('Long straddle')
}
if(typeof module!=='undefined')module.exports={expiryRisk,basketReplay,presetParts}
