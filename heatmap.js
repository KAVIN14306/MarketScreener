function mapRects(items,w,h,x=0,y=0){
 if(!items.length)return []
 if(items.length===1)return [{item:items[0],x,y,w,h}]
 const total=items.reduce((s,r)=>s+r.weight,0)
 let a=0,i=0
 while(i<items.length-1&&a<total/2)a+=items[i++].weight
 const f=a/total,left=items.slice(0,i),right=items.slice(i)
 return w>=h?[...mapRects(left,w*f,h,x,y),...mapRects(right,w*(1-f),h,x+w*f,y)]:
 [...mapRects(left,w,h*f,x,y),...mapRects(right,w,h*(1-f),x,y+h*f)]
}

function drawMarketMap(groups,period,source,select){
 const area=$('marketMap'),status=$('mapStatus'),weighted=$('mapSize').value==='cap'
 const items=[]
 let count=0
 for(const [industry,rows] of groups)for(const row of rows){
  count++
  const alias={'BAJAJ-AUTO':'BAJAJ_AUTO','NAM-INDIA':'NAM_INDIA'}[row[0]]
  const weight=weighted?(source?.caps[row[0]]??source?.caps[alias]):1
  if(weight>0)items.push({symbol:row[0],industry,weight,value:row[period+1]})
 }
 area.replaceChildren()
 status.textContent=items.length+' / '+count+' stocks · '+(weighted?(source?source.note:'Loading market caps…'):'Equal area')+' · Select a tile to inspect its industry.'
 if(!items.length)return
 const w=area.clientWidth||900,h=items.length>150?640:380
 area.style.height=h+'px'
 const info=$('mapInfo')
 info.textContent='Green indicates gains, red indicates losses and grey indicates flat or unavailable returns.'
 for(const r of mapRects(items.sort((a,b)=>b.weight-a.weight),w,h)){
  const {symbol,industry,value,weight}=r.item
  const label=symbol+' '+(Number.isFinite(value)?value.toFixed(2)+'%':'—')
  const tip=label+' · '+industry+(weighted?' · ₹'+Math.round(weight/1e7).toLocaleString('en-IN')+' cr':'')
  const b=document.createElement('button')
  b.title=tip
  b.setAttribute('aria-label',tip)
  b.style.cssText='position:absolute;overflow:hidden;border:1px solid #122035;border-radius:2px;padding:0;min-width:0;min-height:0;color:white;line-height:1.2;font-size:11px;left:'+100*r.x/w+'%;top:'+r.y+'px;width:'+100*r.w/w+'%;height:'+r.h+'px;background:'+(value?'hsl('+(value>0?162:347)+' 66% '+(21+Math.min(20,Math.abs(value)*4))+'%)':'#53647b')
  if(r.w>symbol.length*7&&r.h>15)b.textContent=r.h>30?label:symbol
  b.onmouseenter=b.onfocus=()=>info.textContent=tip
  b.onclick=()=>{select(industry);$('sectorDetail').scrollIntoView({block:'start'})}
  area.append(b)
 }
}
