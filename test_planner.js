const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const ctx={}
vm.runInNewContext(fs.readFileSync('radar.js','utf8'),ctx)
const plan=ctx.projectPlan
assert.ok(Math.abs(plan(500,100,0,2,.1,2520,0,'Monthly SIP').rows[1][4]-2520)<1e-8)
assert.equal(plan(500,100,0,1,0,1700,0,'Reach a goal').needed,100)
assert.equal(plan(500,100,0,1,0,200,0,'Reach a goal').rows[0][4],500)
assert.equal(plan(500,100,0,1,0,200,.25,'Lump sum').rows[0][6],400)
assert.ok(plan(500,100,-.01,1,0,200,0,'Combined').rows[0][5]<0)
assert.equal(plan(500,100,0,0,0,200,0,'Combined'),undefined)
assert.ok(Math.abs(plan(500,100,.01,20,.07,500000,0,'Reach a goal').rows.at(-1)[4]-500000)<1e-6)
console.log('Goal planner tests passed')
