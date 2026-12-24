const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const scope={}
vm.runInNewContext(fs.readFileSync('heatmap.js','utf8'),scope)
for(const n of [1,2,50,218,500]){
 const items=Array.from({length:n},(_,i)=>({weight:i+1}))
 const rects=scope.mapRects(items,900,600)
 assert.equal(rects.length,n)
 for(const {x,y,w,h,item} of rects){
  assert(x>=0&&y>=0&&x+w<900.001&&y+h<600.001)
  assert(Math.abs(w*h/540000-item.weight*2/n/(n+1))<1e-9)
 }
}
const nodes={marketMap:{replaceChildren(){},style:{},append(){this.n=(this.n||0)+1}},mapStatus:{},mapSize:{value:'cap'},mapInfo:{}}
scope.$=id=>nodes[id]
scope.document={createElement:()=>({style:{},setAttribute(){}})}
scope.drawMarketMap([['Industry',[['NAM-INDIA',1],['BAJAJ-AUTO',2],['Missing',3]]]],0,{caps:{NAM_INDIA:1,BAJAJ_AUTO:2}},()=>{})
assert.equal(nodes.marketMap.n,2)
console.log('Area, bounds, missing data and symbol tests passed')
