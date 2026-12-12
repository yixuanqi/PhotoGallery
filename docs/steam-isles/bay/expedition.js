// One obstacle list feeds rendering, movement, sight lines and ball impacts.
const paired = (x,z,r) => [{x,z,r},{x:-x,z:-z,r}];
export const arenas = {
  bay: {name:'风铃湾', note:'中路开阔',
    cover:[-5.7,5.7].flatMap(x=>[-4.25,4.25].map(z=>({x,z,r:1.45})))},
  orchard: {name:'杏糖果园', note:'绕行两翼',
    cover:[{x:0,z:0,r:1.72},...paired(5.4,5.5,1.3),...paired(-5.4,5.5,1.3)]},
  snow: {name:'雪绒湖', note:'弯道穿行',
    cover:[...paired(5.4,1.1,1.38),...paired(4.85,-5.8,1.16),...paired(0,7,1.06)]},
};

// Shared footprints keep the narrowest routes open to all three vehicles.
export const models = {
  standard:{name:'豆豆号',note:'均衡',hp:100,speed:6.4,turn:2.8,dash:2.5,delay:.45,power:10},
  swift:{name:'飞燕号',note:'轻快连发',hp:80,speed:8.3,turn:3.5,dash:1.9,delay:.36,power:8},
  heavy:{name:'栗壳号',note:'厚甲重击',hp:140,speed:4.95,turn:2.2,dash:3.35,delay:.70,power:14},
};

// Clockwise coordinates in screen space. The first two IDs also identify
// the original head-to-head teams in the small arenas.
export const factions = {
  duck: {name:'鸭鸭队',fort:'风车水乡号',region:'风铃海湾',color:'#e9472e',crew:['豆豆','花花','芽芽'],x:1,z:0},
  bear: {name:'熊熊队',fort:'蜂蜜堡垒号',region:'蜂蜜山谷',color:'#206dbc',crew:['栗栗','蜜蜜','松松'],x:-1,z:0},
  rabbit: {name:'兔兔队',fort:'胡萝卜列车号',region:'樱花牧场',color:'#c34487',crew:['桃桃','团团','绒绒'],x:0,z:1},
  squirrel: {name:'松鼠队',fort:'松果树屋号',region:'松果森林',color:'#138561',crew:['果果','榛榛','橡橡'],x:0,z:-1},
};
export const sides = Object.keys(factions);
export const modes = {brawl:'四阵营混战',castle:'移动城堡战',relay:'经典接力赛',survival:'生存挑战'};
export const campDepth=25.5;
const around = (x,z,r,kind) => [[x,z],[-z,x],[-x,-z],[z,-x]].map(([x,z])=>({x,z,r,kind}));
export const isles = {
  name:'风铃群岛',bounds:{x:36,z:36},
  // Two passes between neighbouring camps, plus a fast loop behind the hills.
  cover:[{x:0,z:0,r:2.1,kind:'light'},
    ...around(15.5,9.8,1.8,'bluff'),...around(9.8,15.5,1.8,'grove'),
    ...around(21.5,14.2,1.8,'grove'),...around(14.2,21.5,1.8,'bluff'),
    ...around(24.5,24.5,1.65,'bluff'),
    ...around(30.8,18.5,1.6,'orchard'),...around(18.5,30.8,1.6,'orchard')],
};
export const ferryField = {
  name:'风车渡口',bounds:isles.bounds,
  cover:[{x:0,z:0,r:2.1,kind:'light'},
    // Mill and cliff foundations sit flush against opposite banks. No narrow
    // gap between a bank and solid scenery can strand a driver on the edge.
    ...around(20.2,13.3,1.7,'mill'),...around(13.3,20.2,1.7,'bluff'),
    ...around(30.7,19.1,1.8,'farm'),...around(19.1,30.7,1.8,'grove'),
    ...around(31.3,8.5,1.4,'orchard'),...around(8.5,31.3,1.4,'orchard')],
};
export const islands = {isles,ferry:ferryField};
export const fields = {...arenas,...islands};
export function cycle(list,value,direction=1) {
  const choices = Object.keys(list);
  return choices[(choices.indexOf(value)+direction+choices.length)%choices.length];
}
