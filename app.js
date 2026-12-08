const API = 'https://api-web.nhle.com/v1';
const CACHE_KEY = 'leijonat-nhl-points-v1';
const CACHE_TTL = 5 * 60 * 1000;
const MAX_LOOKBACK_DAYS = 90;
const MAX_CONCURRENT = 8;
const el = (id) => document.getElementById(id);
let allPlayers = [];

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function displayDate(key) {
  return new Intl.DateTimeFormat('fi-FI', { day: 'numeric', month: 'numeric' }).format(new Date(`${key}T12:00:00`));
}
function setStatus(message, isError = false) {
  const node = el('status'); node.textContent = message; node.classList.toggle('error', isError); node.hidden = false;
}
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`NHL-rajapinta vastasi virheellä ${response.status}`);
  return response.json();
}
async function mapLimit(items, limit, callback) {
  const out = new Array(items.length); let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) { const i = cursor++; try { out[i] = await callback(items[i], i); } catch { out[i] = null; } }
  }));
  return out;
}
async function loadGameDays() {
  const found = [];
  const today = new Date();
  for (let offset = 0; offset < MAX_LOOKBACK_DAYS && found.length < 15; offset += 7) {
    const dates = Array.from({ length: Math.min(7, MAX_LOOKBACK_DAYS - offset) }, (_, i) => {
      const date = new Date(today); date.setDate(today.getDate() - offset - i); return dateKey(date);
    });
    const batch = await mapLimit(dates, 7, async (date) => {
      const data = await fetchJson(`${API}/score/${date}`);
      const games = Array.isArray(data.games) ? data.games : [];
      return { date, games: games.filter((game) => ['FINAL', 'OFF'].includes(String(game.gameState || '').toUpperCase())) };
    });
    for (const day of batch.filter(Boolean).sort((a, b) => b.date.localeCompare(a.date))) {
      if (day.games.length) found.push(day);
    }
  }
  return found.slice(0, 15);
}
function teamCode(game, side) {
  return game[`${side}Team`]?.abbrev || game[`${side}Team`]?.triCode || '';
}
function getTeamPlayers(boxscore, side) {
  const group = boxscore.playerByGameStats?.[`${side}Team`];
  if (!group) return [];
  return [...(group.forwards || []), ...(group.defense || []), ...(group.goalies || [])];
}
function personName(player) {
  const name = player.name;
  if (typeof name === 'string') return name;
  return name?.default || [player.firstName?.default, player.lastName?.default].filter(Boolean).join(' ') || 'Tuntematon pelaaja';
}
function isFinnish(player) {
  const country = String(player.birthCountry || player.nationalityCode || player.countryCode || '').toUpperCase();
  return country === 'FIN' || country === 'FINLAND';
}
async function getFinnishRosterIds(teams) {
  const rosters = await mapLimit([...teams], 8, (team) => fetchJson(`${API}/roster/${team}/current`));
  const finnishIds = new Set();
  for (const roster of rosters) {
    if (!roster) continue;
    for (const position of ['forwards', 'defensemen', 'goalies']) {
      for (const player of roster[position] || []) if (isFinnish(player)) finnishIds.add(Number(player.id));
    }
  }
  return finnishIds;
}
async function buildLeaderboard(days) {
  const games = days.flatMap((day) => day.games.map((game) => ({ ...game, playedDate: day.date })));
  if (!games.length) return [];
  const teams = new Set(games.flatMap((game) => [teamCode(game, 'home'), teamCode(game, 'away')]).filter(Boolean));
  const finnishIds = await getFinnishRosterIds(teams);
  const boxes = await mapLimit(games, MAX_CONCURRENT, (game) => fetchJson(`${API}/gamecenter/${game.id}/boxscore`));
  const players = new Map();
  boxes.forEach((box, index) => {
    if (!box) return;
    const game = games[index];
    for (const side of ['home', 'away']) {
      const team = teamCode(game, side);
      for (const row of getTeamPlayers(box, side)) {
        const id = Number(row.playerId ?? row.id);
        if (!finnishIds.has(id)) continue;
        const goals = Number(row.goals || 0), assists = Number(row.assists || 0);
        if (!goals && !assists) continue;
        const key = String(id);
        if (!players.has(key)) players.set(key, { id, name: personName(row), team, games: 0, goals: 0, assists: 0, points: 0, dates: new Set() });
        const player = players.get(key);
        player.name = personName(row) || player.name;
        player.team = team || player.team;
        if (!player.dates.has(game.playedDate)) { player.games++; player.dates.add(game.playedDate); }
        player.goals += goals; player.assists += assists; player.points += goals + assists;
      }
    }
  });
  return [...players.values()].map(({ dates, ...player }) => ({ ...player, lastGame: [...dates].sort().at(-1) }))
    .sort((a, b) => b.points - a.points || b.goals - a.goals || a.name.localeCompare(b.name, 'fi'));
}
function render() {
  const term = el('search').value.trim().toLocaleLowerCase('fi');
  const team = el('team-filter').value;
  const filtered = allPlayers.filter((player) => player.name.toLocaleLowerCase('fi').includes(term) && (team === 'all' || player.team === team));
  const body = el('players-table'); body.replaceChildren();
  filtered.forEach((player, index) => {
    const tr = document.createElement('tr');
    const values = [
      { text: String(index + 1), className: 'rank' },
      { text: player.name, className: 'player-name', subtitle: `Viimeksi pisteillä ${displayDate(player.lastGame)}` },
      { text: player.team, className: 'team-cell' },
      { text: String(player.games) }, { text: String(player.goals) }, { text: String(player.assists) }, { text: String(player.points), className: 'points' }
    ];
    for (const value of values) {
      const td = document.createElement('td'); if (value.className) td.className = value.className;
      if (value.subtitle) { td.append(document.createTextNode(value.text)); const small = document.createElement('small'); small.textContent = value.subtitle; td.append(small); }
      else td.textContent = value.text;
      tr.append(td);
    }
    body.append(tr);
  });
  el('table-shell').hidden = !filtered.length;
  el('empty-state').hidden = filtered.length > 0;
}
function showData(days, players) {
  allPlayers = players;
  const goals = players.reduce((sum, player) => sum + player.goals, 0);
  const assists = players.reduce((sum, player) => sum + player.assists, 0);
  el('players-count').textContent = players.length;
  el('goals-count').textContent = goals;
  el('assists-count').textContent = assists;
  el('points-count').textContent = goals + assists;
  const oldest = days.at(-1)?.date, newest = days[0]?.date;
  el('range-label').textContent = oldest && newest ? `${displayDate(oldest)} – ${displayDate(newest)} · ${days.length} pelipäivää` : 'Viimeiset 15 pelipäivää';
  el('updated').textContent = `Päivitetty ${new Intl.DateTimeFormat('fi-FI', { hour: '2-digit', minute: '2-digit' }).format(new Date())}`;
  const teams = [...new Set(players.map((player) => player.team))].sort();
  const select = el('team-filter');
  select.replaceChildren(new Option('Kaikki joukkueet', 'all'), ...teams.map((code) => new Option(code, code)));
  el('status').hidden = true;
  render();
}
async function load({ force = false } = {}) {
  const refresh = el('refresh'); refresh.disabled = true;
  refresh.innerHTML = '<span aria-hidden="true">↻</span> Haetaan…';
  el('table-shell').hidden = true; el('empty-state').hidden = true;
  setStatus('Haetaan NHL:n viimeisimpiä pelipäiviä ja suomalaisten pelaajien tilastoja…');
  try {
    if (!force) {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.savedAt < CACHE_TTL) { showData(cached.days, cached.players); return; }
    }
    const days = await loadGameDays();
    if (!days.length) throw new Error('Viimeisimmiltä 90 päivältä ei löytynyt päättyneitä NHL-otteluita.');
    const players = await buildLeaderboard(days);
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), days, players }));
    showData(days, players);
  } catch (error) {
    console.error(error);
    setStatus('Ottelutietojen hakeminen ei onnistunut. Tarkista verkkoyhteys ja kokeile uudelleen.', true);
  } finally {
    refresh.disabled = false; refresh.innerHTML = '<span aria-hidden="true">↻</span> Päivitä';
  }
}
el('search').addEventListener('input', render);
el('team-filter').addEventListener('change', render);
el('refresh').addEventListener('click', () => load({ force: true }));
load();
