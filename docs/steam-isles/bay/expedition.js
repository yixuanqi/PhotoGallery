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

export const modes = {castle:'移动城堡战',relay:'经典接力赛',survival:'生存挑战'};
export function cycle(list,value,direction=1) {
  const choices = Object.keys(list);
  return choices[(choices.indexOf(value)+direction+choices.length)%choices.length];
}
