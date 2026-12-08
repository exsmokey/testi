const API = 'https://api-web.nhle.com/v1';
const CACHE_KEY = 'finnish-nhl-v2';
let allPlayers = [];
const el = id => document.getElementById(id);

function key(date) { return date.toISOString().slice(0, 10); }
function fiDate(value) { return new Intl.DateTimeFormat('fi-FI',{day:'numeric',month:'numeric'}).format(new Date(value+'T12:00:00')); }
function status(text, error=false) { const n=el('status'); n.textContent=text; n.className='status'+(error?' error':''); n.hidden=false; }
async function get(url) { const r=await fetch(url,{cache:'no-store'}); if(!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); }
async function pool(items, fn, limit=6) { const result=new Array(items.length); let i=0; await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length){const n=i++;try{result[n]=await fn(items[n],n)}catch(e){result[n]=null}}})); return result; }

async function getGameDays() {
  // Lokaalisessa ajankohdassa “eilen” ei ole aina UTC:n kanssa sama päivä.
  // Haetaan 60 päivää taaksepäin ja valitaan 15 viimeistä pelipäivää.
  const now = new Date();
  const dates=[];
  for(let i=0;i<60;i++){const d=new Date(now); d.setDate(d.getDate()-i); dates.push(key(d));}
  const found=[];
  const batches=await pool(dates,async date=>{try{const data=await get(`${API}/schedule/${date}`); return (data.gameWeek||[]).flatMap(w=>w.games||[]).filter(g=>g&&g.gameType!=null);}catch{return null}},6);
  // schedule/:date ei ole NHL:n luotettavin historian endpoint; käytä score/:date suoraan.
  for(let i=0;i<60 && found.length<15;i++){const d=new Date(now);d.setDate(d.getDate()-i);const date=key(d);try{const data=await get(`${API}/score/${date}`);const games=(data.games||[]).filter(g=>g.id);if(games.length)found.push({date,games})}catch(e){console.warn(date,e)}}
  return found;
}

async function findFinnishIds() {
  // Hae kaikkien NHL-joukkueiden nykyinen rosteri ja etsi Finnish (FIN) -maalat.
  const teams=await get(`${API}/standings/now`);
  const codes=(teams.standings||[]).map(t=>t.teamAbbrev?.default||t.teamAbbrev).filter(Boolean);
  const rosters=await pool([...new Set(codes)],code=>get(`${API}/roster/${code}/current`),8);
  const ids=new Set();
  for(const roster of rosters){if(!roster)continue;for(const group of ['forwards','defensemen','goalies'])for(const p of roster[group]||[])if(String(p.birthCountry||'').toUpperCase()==='FIN'||String(p.nationality||'').toUpperCase()==='FIN')ids.add(Number(p.id));}
  return ids;
}

function playerName(p){const n=p.name||p.fullName||p.firstName?.default&&p.lastName?.default&&`${p.firstName.default} ${p.lastName.default}`;return typeof n==='string'?n:n?.default||'Tuntematon pelaaja'}
async function build(days){
  const finnish=await findFinnishIds();
  if(!finnish.size) throw new Error('Suomalaisten pelaajien listaa ei saatu NHL:n roster-rajapinnasta.');
  const games=days.flatMap(d=>d.games.map(g=>({...g,playedDate:d.date})));
  const boxes=await pool(games,g=>get(`${API}/gamecenter/${g.id}/boxscore`).then(b=>({b,g})),8);
  const map=new Map();
  for(const item of boxes){if(!item)continue;const {b,g}=item;for(const side of ['awayTeam','homeTeam']){const team=b[side]?.abbrev||b[side]?.teamAbbrev?.default||g[side]?.abbrev||'';for(const group of ['forwards','defense','goalies']){const players=b.playerByGameStats?.[side]?.[group]||[];for(const p of players){const id=Number(p.playerId||p.id);if(!finnish.has(id))continue;const goals=Number(p.goals||0),assists=Number(p.assists||0);if(!goals&&!assists)continue;if(!map.has(id))map.set(id,{id,name:playerName(p),team,games:new Set(),goals:0,assists:0,points:0});const x=map.get(id);x.name=playerName(p)||x.name;x.team=team||x.team;x.games.add(g.playedDate);x.goals+=goals;x.assists+=assists;x.points+=goals+assists}}}}
  return [...map.values()].map(p=>({id:p.id,name:p.name,team:p.team,games:p.games.size,goals:p.goals,assists:p.assists,points:p.points})).sort((a,b)=>b.points-a.points||b.goals-a.goals||a.name.localeCompare(b.name,'fi'));
}
function render(){const term=el('search').value.toLowerCase();const team=el('team-filter').value;const rows=allPlayers.filter(p=>p.name.toLowerCase().includes(term)&&(team==='all'||p.team===team));const tb=el('players-table');tb.replaceChildren();rows.forEach((p,i)=>{const tr=document.createElement('tr');tr.innerHTML=`<td>${i+1}</td><td class="name">${p.name}</td><td>${p.team}</td><td>${p.games}</td><td>${p.goals}</td><td>${p.assists}</td><td class="points">${p.points}</td>`;tb.append(tr)});el('table-shell').hidden=!rows.length;el('empty-state').hidden=!!rows.length}
function show(days,players){allPlayers=players;el('players-count').textContent=players.length;el('goals-count').textContent=players.reduce((n,p)=>n+p.goals,0);el('assists-count').textContent=players.reduce((n,p)=>n+p.assists,0);el('points-count').textContent=players.reduce((n,p)=>n+p.points,0);el('range-label').textContent=days.length?`${fiDate(days.at(-1).date)}–${fiDate(days[0].date)} · ${days.length} pv`:'15 pelipäivää';const teams=[...new Set(players.map(p=>p.team))].sort();el('team-filter').innerHTML='<option value="all">Kaikki joukkueet</option>'+teams.map(t=>`<option value="${t}">${t}</option>`).join('');el('status').hidden=true;render()}
async function load(force=false){const button=el('refresh');button.disabled=true;status('Haetaan pelipäiviä ja suomalaisten rosteritietoja…');try{if(!force){const c=JSON.parse(sessionStorage.getItem(CACHE_KEY)||'null');if(c&&Date.now()-c.time<10*60*1000){show(c.days,c.players);return}}const days=await getGameDays();if(!days.length)throw new Error('Viimeisen 60 päivän aikana ei löytynyt päättyneitä otteluita.');const players=await build(days);sessionStorage.setItem(CACHE_KEY,JSON.stringify({time:Date.now(),days,players}));show(days,players)}catch(e){console.error(e);status('Tietoja ei saatu ladattua: '+e.message,true)}finally{button.disabled=false}}
el('search').addEventListener('input',render);el('team-filter').addEventListener('change',render);el('refresh').addEventListener('click',()=>load(true));load();
