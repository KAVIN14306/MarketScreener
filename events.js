async function eventDesk(){
 $('body').innerHTML='<section class=hero><h2>Market calendar</h2><p id=eventState>Loading exchange events and market headlines…</p></section>'
 const state=$('eventState')
 let d
 try{d=await api('/market-events')}catch{state.textContent='Calendar unavailable. Reopen to retry.';return}
 if(!state.isConnected)return
 state.textContent='IST · '+d.status.join('  /  ')
 state.insertAdjacentHTML('afterend','<div class=row><select aria-label="Category" id=eventKind><option value="">All events</option></select><input id=eventQuery placeholder="Symbol or keyword"><label>From <input type=date id=eventFrom></label><label>To <input type=date id=eventTo></label><button id=eventNews>Latest news</button><button id=eventExport>Export CSV</button></div><p id=eventCount></p><div id=eventList></div>')
 const kind=$('eventKind'),query=$('eventQuery'),start=$('eventFrom'),end=$('eventTo')
 for(const name of new Set(d.rows.map(r=>r[1])))kind.add(new Option(name,name))
 start.value=d.today
 const headers=['Date','Category','Symbol / time','Event','Source']
 let rows=[]
 function draw(){
  rows=d.rows.filter(([date,type,symbol,detail])=>
   (!kind.value||kind.value===type)&&(!start.value||date>=start.value)&&(!end.value||date<=end.value)&&
   (symbol+' '+detail).toLowerCase().includes(query.value.trim().toLowerCase()))
  if(kind.value==='News')rows.reverse()
  $('eventCount').textContent=rows.length+' events · News via Economic Times · Exchange snapshots via NSE and Angel One · Policy dates are scheduled and may change.'
  const list=$('eventList')
  list.innerHTML=dataTable(headers,rows.map(r=>[...r.slice(0,4),'']))
  list.querySelectorAll('tbody tr').forEach((tr,i)=>{
   tr.cells[3].style.cssText='white-space:normal;min-width:260px;text-align:left'
   const url=rows[i][4]
   if(!url)return
   const a=document.createElement('a')
   a.href=url
   a.rel='noopener noreferrer'
   a.target='_blank'
   a.textContent='Open ↗'
   tr.cells[4].append(a)
  })
 }
 for(const control of [kind,query,start,end])control.oninput=draw
 $('eventNews').onclick=()=>{kind.value='News';start.value=end.value=query.value='';draw()}
 $('eventExport').onclick=()=>wideCSV('orbit-calendar',headers,rows)
 draw()
}
