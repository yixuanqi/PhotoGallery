/* LUYU V0.10 actual-source control regression. Run: node docs/luyu/tests/control-v010.cjs
   No DOM/browser or hardware validation; UI and rendering are excluded. */
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
new Function(script);
const core=script.slice(script.indexOf('const targetT=50'),script.indexOf('function sync(){'));
const defaults={ambient:20,amount:200,material:15,yield:100,cup:'mid',strategy:'smart',sensor:'valid',levelFault:'ok',ecStatus:'valid',ec:150,strength:2.3};
const run=new Function('cfg', 'const $=id=>({value:cfg[id]??'+JSON.stringify(defaults)+'[id]});const cups={mid:{h:95,r:38,max:250},large:{h:125,r:41,max:400}};const stages=Array(10).fill("stage");function sync(){}function renderRecords(){};'+core+';water=600;tea=30;cupOn=true;start();for(let i=0;active&&i<30000;i++){if(cfg.inject&&st===3){if(cfg.inject==="sensor")cfg.sensor="fault";if(cfg.inject==="cup")cupOn=false;}if(cfg.inject==="level"&&st===7)cfg.levelFault="blocked";step(.1)}return {st,rec:records[0],reason,err:error(),powerW,flow}');
let cases=[];
for(const ec of [0,150,350,650,1000])for(const strategy of ['smart','timer'])cases.push({ec,strategy});
cases.push({ecStatus:'unknown'},{strength:2.1},{strength:2.5},{amount:150},{amount:350,cup:'large',ec:650},{yield:55},{yield:135},{inject:'sensor'},{inject:'cup'},{inject:'level'});
let rows=[];
for(const cfg of cases){
 const x=run({...cfg}), r=x.rec;
 assert.ok(r,'missing run record');
 assert.equal(r.water_after_contact_ml,0);
 assert.equal(x.powerW,0);assert.equal(x.flow,0);
 if(cfg.inject||cfg.yield){assert.equal(x.st,9);assert.equal(r.cup_ml,0);}
 else if(cfg.strategy==='timer'){assert.equal(x.st,8);assert.equal(r.brew_target_C,92);assert.ok(Math.abs(r.dose_g-200/58)<.002);}
 else {assert.equal(x.st,8);assert.equal(r.status,'SIM_PASS');assert.ok(Math.abs(r.C_gL-(cfg.strength??2.3))<=.15);assert.ok(Math.abs(r.estimatedCup_C-50)<=1.5);assert.ok(r.soak_s>=15&&r.soak_s<=30);assert.equal(r.cup_ml,cfg.amount??200);}
 rows.push({scenario:JSON.stringify(cfg),state:x.st,C:r.C_gL,T:r.brew_target_C,dose:r.dose_g,volume:r.cup_ml});
}
console.table(rows);
console.log(cases.length+' control scenarios passed their expected outcomes (including safe stops and timer misses).');
