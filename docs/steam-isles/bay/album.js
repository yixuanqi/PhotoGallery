import {sides,islands} from './expedition.js?v=0.12.0';
import {standings,nextRound} from './cup.js?v=0.12.0';

const key='steam-isles.album.v1';
export const awards={
  finish:{name:'航迹旗',rank:4,goal:'完成三局'},
  podium:{name:'风帆旗',rank:3,goal:'总分前三'},
  champion:{name:'星冠旗',rank:1,goal:'赢得总冠军'},
};
export const unlocked=(book,type)=>Object.hasOwn(awards,type) && book.best<=awards[type].rank;
const fresh=()=>({played:0,best:5,flag:'none',cards:[]});
const validRank=n=>Number.isInteger(n) && n>0 && n<=4;

export function loadAlbum() {
  try {
    const data=JSON.parse(localStorage.getItem(key));
    if (!data || !Number.isSafeInteger(data.played) || data.played<1 || !validRank(data.best) ||
        !Array.isArray(data.cards) || data.cards.length!==Math.min(3,data.played)) return fresh();
    const book=fresh();
    for (const card of data.cards) {
      if (!card || !sides.includes(card.team) || !validRank(card.rank) || card.rank<data.best ||
          !Object.hasOwn(islands,card.mapId) || typeof card.mapId!=='string' ||
          !Array.isArray(card.points) || card.points.length!==3 ||
          !card.points.every(n=>[5,3,2,1].includes(n))) return fresh();
      book.cards.push({team:card.team,rank:card.rank,points:card.points,mapId:card.mapId});
    }
    book.best=data.best;
    book.played=data.played;
    if (typeof data.flag==='string' && unlocked(book,data.flag)) book.flag=data.flag;
    return book;
  } catch { return fresh(); }
}

export function saveAlbum(book) {
  try { localStorage.setItem(key,JSON.stringify(book)); return true; }
  catch { return false; }
}

// Only the transition from two to three results awards a postcard.
// It contains the three scores so the album never needs to reopen a game.
export function souvenir(book,cup) {
  if (nextRound(cup)!==3) return;
  const {team,rounds}=cup;
  const {rank}=standings(cup).find(row=>row.team===team);
  const points=rounds.map(r=>r.result.rows.find(row=>row.team===team).points);
  book.played++;
  book.best=Math.min(book.best,rank);
  book.cards.unshift({team,rank,points,mapId:rounds[0].mapId});
  book.cards.length=Math.min(book.cards.length,3);
  return rank===1 ? 'champion' : rank<=3 ? 'podium' : 'finish';
}
