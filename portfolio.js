function simulateBasket(series,{capital,fee,start,end,entry,exit,mode}){
 const symbols=Object.keys(series),unit=capital/symbols.length,rate=fee/10000
 const trades=[],summary=[],dates=new Set(),books=[]
 for(const symbol of symbols){
  const {rows,studies}=series[symbol],signals=Object.fromEntries(studies.map(([name,,a])=>[name,a]))
  let cash=unit,qty=0,cost=0,count=0,wins=0,benchmark,first,last
  const daily=new Map()
  function check([key,op,limit],i){
   const val=(k,j)=>k==='Close'?rows[j]?.[4]:signals[k]?.[j]
   const a=val(key,i),b=typeof limit==='number'?limit:val(limit,i)
   if(a==null||b==null)return false
   if(op==='>')return a>b
   if(op==='<')return a<b
   const prev=val(key,i-1),base=typeof limit==='number'?limit:val(limit,i-1)
   if(prev==null||base==null)return false
   return op==='cross up'?prev<=base&&a>b:prev>=base&&a<b
  }
  for(let i=0;i<rows.length;i++){
   const [date,open,,,close]=rows[i]
   if(date<start||date>end)continue
   if(!first){first=date;benchmark=Math.floor(unit/(open*(1+rate)))}
   last=date
   if(i>0&&rows[i-1][0]>=start){
    if(qty&&exit.some(rule=>check(rule,i-1))){
     const net=qty*open*(1-rate),profit=net-cost
     cash+=net;count++;wins+=profit>0
     trades.push([date,symbol,'Sell',qty,open,profit]);qty=0
    }else if(!qty&&entry[mode](rule=>check(rule,i-1))){
     qty=Math.floor(cash/(open*(1+rate)))
     cost=qty*open*(1+rate);cash-=cost
     if(qty)trades.push([date,symbol,'Buy',qty,open,null])
    }
   }
   if(date===first)benchmark={qty:benchmark,cash:unit-benchmark*open*(1+rate)}
   daily.set(date,[cash+qty*close,benchmark.cash+benchmark.qty*close])
   dates.add(date)
  }
  if(!daily.size)throw Error('No data in selected dates for '+symbol)
  const [value,hold]=daily.get(last)
  books.push({daily,latest:[unit,unit]})
  summary.push([symbol,first,last,value,(value/unit-1)*100,(hold/unit-1)*100,count,wins,qty])
 }
 let peak=capital,drawdown=0
 const curve=[...dates].sort().map(date=>{
  let total=0,hold=0
  for(const book of books){
   book.latest=book.daily.get(date)||book.latest
   total+=book.latest[0];hold+=book.latest[1]
  }
  peak=Math.max(peak,total);drawdown=Math.min(drawdown,100*(total/peak-1))
  return [date,total,hold]
 })
 return {curve,trades:trades.sort((a,b)=>a[0].localeCompare(b[0])),summary,drawdown}
}

function portfolioLab(){
 const host=$('body')
 const metrics=['Close','EMA:20','SMA:50','SMA:200','RSI:14','ADX:14']
 const presets=[['Close','>','SMA:200'],['EMA:20','cross up','SMA:50'],['RSI:14','>',55],['RSI:14','<',35],['ADX:14','>',25],['Close','<','EMA:20'],['EMA:20','cross down','SMA:50'],['RSI:14','>',70]]
 let rules={entry:[presets[0].slice(),presets[2].slice()],exit:[presets[5].slice()]}
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'})
 host.innerHTML=`<section class=hero><div class=row><strong>Portfolio Lab</strong><small class=push>Daily · long only · simulation</small></div><p>Drag a signal into Entry or Exit, or use the + buttons. Each stock gets an equal share of the starting cash.</p>
 <div class=row><label>NSE symbols <input id=pfSymbols style="width:280px" value="RELIANCE, INFY, TCS"></label><label>From <input id=pfStart type=date value="${+today.slice(0,4)-3}-01-01"></label><label>Through <input id=pfEnd type=date value="${today}"></label>${field('pfCash','Capital ₹',300000)}${field('pfCost','Cost per side (bps)',10)}</div></section>
 <section><h2>Signal library</h2><div id=pfLibrary class=row></div></section>
 <div class=pair><section id=pfEntry><div class=row><h2>Entry</h2><select id=pfMode><option value=every>All conditions</option><option value=some>Any condition</option></select></div><div id=pfIn></div></section><section id=pfExit><h2>Exit · any condition</h2><div id=pfOut></div></section></div>
 <section><div class=row><button id=pfRun style="background:#076e60;color:white">Run portfolio backtest</button><button id=pfSave>Save setup</button><button id=pfRestore>Restore setup</button><span id=pfMsg role=status></span></div><p>Yahoo Finance daily prices. Signals use closing values and fill at the next available open. Whole shares, no leverage, no dividends or slippage. Costs apply to each fill. Open holdings use final close. Missing days carry the last value. Warm-up uses earlier bars. Current session may be incomplete.</p></section><div id=pfResults></div>`
 const out=$('pfResults'),msg=$('pfMsg')
 const config=['pfSymbols','pfStart','pfEnd','pfCash','pfCost','pfMode']
 let revision=0
 function stale(){revision++;out.innerHTML='';msg.textContent=''}
 function add(side,i){
  if(!presets[i]||rules[side].length>=8)return
  rules[side].push(presets[i].slice());draw();stale()
 }
 $('pfLibrary').innerHTML=presets.map((p,i)=>'<div draggable=true data-p="'+i+'" style="cursor:grab;padding:9px;border:1px solid #bbcedb;border-radius:10px"><b>'+safeText(p.join(' '))+'</b> <button data-side="entry">+ Entry</button><button data-side="exit">+ Exit</button></div>').join('')
 $('pfLibrary').ondragstart=e=>e.dataTransfer.setData('text/plain',e.target.closest('[data-p]').dataset.p)
 $('pfLibrary').onclick=e=>{if(e.target.dataset.side)add(e.target.dataset.side,+e.target.closest('[data-p]').dataset.p)}
 for(const [side,id] of [['entry','pfEntry'],['exit','pfExit']]){
  $(id).ondragover=e=>{e.preventDefault();$(id).style.outline='2px dashed #17a990'}
  $(id).ondragleave=()=>$(id).style.outline=''
  $(id).ondrop=e=>{e.preventDefault();$(id).style.outline='';const p=e.dataTransfer.getData('text/plain');if(/^[0-7]$/.test(p))add(side,+p)}
 }
 function draw(){
  for(const [side,id] of [['entry','pfIn'],['exit','pfOut']]){
   const box=$(id)
   box.replaceChildren()
   rules[side].forEach((r,i)=>{
    const row=document.createElement('div')
    row.className='row';row.style.margin='10px 0'
    const numeric=typeof r[2]==='number'
    ;[metrics,['>','<','cross up','cross down'],[...metrics,'Number']].forEach((items,k)=>{
     const el=document.createElement('select')
     el.setAttribute('aria-label',side+' '+(i+1)+' '+['study','comparison','reference'][k])
     for(const item of items)el.add(new Option(item,item))
     el.value=k===2&&numeric?'Number':r[k]
     el.onchange=()=>{r[k]=el.value==='Number'?50:el.value;stale();draw()}
     row.append(el)
    })
    if(numeric){
     const input=document.createElement('input')
     input.type='number';input.step='any';input.style.width='80px';input.value=r[2];input.setAttribute('aria-label','Threshold')
     input.oninput=()=>{r[2]=input.valueAsNumber;stale()}
     row.append(input)
    }
    const remove=document.createElement('button')
    remove.textContent='Remove';remove.onclick=()=>{rules[side].splice(i,1);draw();stale()}
    row.append(remove);box.append(row)
   })
   if(!rules[side].length)box.textContent='Drop a signal here'
  }
 }
 config.forEach(id=>$(id).oninput=stale)
 $('pfSave').onclick=()=>{localStorage.orbitBasket=JSON.stringify([rules,config.map(id=>$(id).value)]);msg.textContent='Setup saved in this browser'}
 $('pfRestore').onclick=()=>{
  if(!localStorage.orbitBasket){msg.textContent='No saved setup';return}
  const [saved,values]=JSON.parse(localStorage.orbitBasket)
  rules=saved;config.forEach((id,i)=>$(id).value=values[i]);draw();stale()
 }
 draw()
 $('pfRun').onclick=async()=>{
  stale()
  const ticket=revision,run=$('pfRun')
  const symbols=[...new Set($('pfSymbols').value.toUpperCase().split(/[\s,]+/).filter(Boolean))]
  const cfg={...rules,capital:val('pfCash'),fee:val('pfCost'),start:$('pfStart').value,end:$('pfEnd').value,mode:$('pfMode').value}
  if(!symbols.length||symbols.length>10||symbols.some(s=>!/^[A-Z0-9&-]{1,25}$/.test(s))||!cfg.start||!cfg.end||cfg.end<=cfg.start||!(cfg.capital>0&&cfg.capital<=1e12)||cfg.fee<0||cfg.fee>=10000||!rules.entry.length||!rules.exit.length||[...rules.entry,...rules.exit].some(r=>!metrics.includes(r[2])&&!Number.isFinite(r[2]))){
   msg.textContent='Check 1–10 symbols, dates, costs, capital and both rule groups.';return
  }
  const series={}
  run.disabled=true
  try{
   for(const s of symbols){
    msg.textContent='Loading '+s+'…'
    try{series[s]=await api('/studio?s='+encodeURIComponent(s)+'&ind='+metrics.slice(1).join(','))}
    catch{throw Error('History or indicator warm-up unavailable for '+s+'. No partial portfolio calculated.')}
    if(!out.isConnected||ticket!==revision)return
   }
   const {curve,trades,summary,drawdown}=simulateBasket(series,cfg)
   const [last,value,hold]=curve.at(-1)
   const ret=v=>money((v/cfg.capital-1)*100)+'%'
   const cards=[['Ending equity','₹'+money(value)],['Strategy',ret(value)],['Buy & hold',ret(hold)],['Max drawdown',money(drawdown)+'%'],['Fills',trades.length]]
   const ledger=trades.map(([date,s,side,n,p,profit])=>[date,s,side,n,money(p),money(profit)])
   out.innerHTML='<section class=hero><div class=row>'+cards.map(([k,v])=>'<div style="flex:1"><small>'+k+'</small><br><strong>'+v+'</strong></div>').join('')+'</div></section><section><div class=row><h2>Equity curve</h2><select id=pfChart><option>Strategy</option><option>Buy & hold</option></select><button class=push id=pfCsv>Export fills</button></div><div id=pfGraph style="max-width:880px"></div><p>'+curve[0][0]+' — '+last+' · '+curve.length+' sessions</p>'+dataTable(['Symbol','First','Last','Equity ₹','Return %','Hold %','Closed','Wins','Open qty'],summary.map(r=>r.map((v,i)=>i>=3&&i<=5?money(v):v)))+'</section><section><h2>Execution ledger</h2>'+dataTable(['Date','Symbol','Side','Qty','Open ₹','Net P&L ₹'],ledger)+'</section>'
   $('pfChart').onchange=()=>{$('pfGraph').innerHTML=chart([cfg.capital,...curve.map(r=>r[1+$('pfChart').selectedIndex])],true)}
   $('pfChart').onchange()
   $('pfCsv').onclick=()=>{
    const a=document.createElement('a')
    a.download='orbit-fills.csv'
    a.href=URL.createObjectURL(new Blob([['Date,Symbol,Side,Qty,Open,Net PnL',...trades.map(r=>r.join(','))].join('\n')]))
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
   }
   msg.textContent=symbols.length+' stocks · '+(summary.some(r=>r[1]!==curve[0][0]||r[2]!==last)?'Different coverage dates. Check each stock below.':'Backtest complete')
  }catch(e){if(ticket===revision)msg.textContent=e.message}
  finally{run.disabled=false}
 }
}
if(typeof module!=='undefined')module.exports=simulateBasket
