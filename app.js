
const STORAGE_KEY = "al_malik_auction_league_static_v1";

const DEFAULT_DATA = {
  user: null,
  teams: [
    { id: "t1", name: "Deccan Strikers", purse: 5000000, spent: 0, players: [] },
    { id: "t2", name: "Aurangabad Royals", purse: 5000000, spent: 0, players: [] },
    { id: "t3", name: "Marathwada Mavericks", purse: 5000000, spent: 0, players: [] },
    { id: "t4", name: "Al Malik Titans", purse: 5000000, spent: 0, players: [] }
  ],
  players: [
    { id: "CRK-101", name: "Aarav Deshmukh", sport: "Cricket", role: "All-Rounder", basePrice: 200000, status: "AVAILABLE", soldTo: null, soldPrice: 0 },
    { id: "CRK-102", name: "Zaid Shaikh", sport: "Cricket", role: "Fast Bowler", basePrice: 150000, status: "AVAILABLE", soldTo: null, soldPrice: 0 },
    { id: "FTB-201", name: "Rehan Khan", sport: "Football", role: "Striker", basePrice: 180000, status: "AVAILABLE", soldTo: null, soldPrice: 0 },
    { id: "FTB-202", name: "Kabir Joshi", sport: "Football", role: "Midfielder", basePrice: 120000, status: "AVAILABLE", soldTo: null, soldPrice: 0 },
    { id: "KBD-301", name: "Sameer Patil", sport: "Kabaddi", role: "Raider", basePrice: 160000, status: "AVAILABLE", soldTo: null, soldPrice: 0 },
    { id: "KBD-302", name: "Imran Qureshi", sport: "Kabaddi", role: "Defender", basePrice: 140000, status: "AVAILABLE", soldTo: null, soldPrice: 0 }
  ],
  matches: [
    { id: "m1", sport: "Cricket", home: "Al Malik Titans", away: "Deccan Strikers", score: "148/4 (16.2) vs —", time: "LIVE NOW", venue: "Main Arena", status: "LIVE" },
    { id: "m2", sport: "Football", home: "Aurangabad Royals", away: "Marathwada Mavericks", score: "2 - 1", time: "Today, 7:30 PM", venue: "City Turf", status: "UPCOMING" },
    { id: "m3", sport: "Kabaddi", home: "Deccan Strikers", away: "Al Malik Titans", score: "—", time: "Tomorrow, 6:00 PM", venue: "Indoor Court", status: "UPCOMING" }
  ],
  auction: {
    activePlayerId: "CRK-101",
    currentBid: 200000,
    highestTeamId: null,
    history: []
  }
};

function sportImage(sport) {
  if (sport === "Football") return "assets/images/player_football_action.jpg" && "assets/images/football.jpg";
  if (sport === "Kabaddi") return "assets/images/kabaddi.jpg";
  return "assets/images/cricket.jpg";
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : structuredClone(DEFAULT_DATA);
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

let state = loadState();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatINR(n) {
  return "₹" + Number(n || 0).toLocaleString("en-IN");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
}

function isDev() {
  return state.user && state.user.role === "developer";
}

function renderAuth() {
  const badge = document.getElementById("userBadge");
  const btn = document.getElementById("authBtn");
  if (state.user) {
    badge.textContent = `${state.user.name} (${state.user.role === "developer" ? "DEV" : "USER"})`;
    badge.classList.remove("hidden");
    btn.textContent = "Logout";
  } else {
    badge.classList.add("hidden");
    btn.textContent = "Login";
  }
  document.getElementById("addPlayerCard").classList.toggle("hidden", !isDev());
  document.getElementById("addMatchCard").classList.toggle("hidden", !isDev());
  document.getElementById("devAuctionControls").classList.toggle("hidden", !isDev());
}

function renderScoreboard() {
  const soldCount = state.players.filter(p => p.status === "SOLD").length;
  const totalSpent = state.teams.reduce((s, t) => s + t.spent, 0);
  document.getElementById("summaryStats").innerHTML = `
    <div class="card"><span class="label">Total Players</span><div class="stat-value tabular-nums">${state.players.length}</div></div>
    <div class="card"><span class="label">Sold Players</span><div class="stat-value tabular-nums">${soldCount}</div></div>
    <div class="card"><span class="label">Total Spend</span><div class="stat-value mono tabular-nums">${formatINR(totalSpent)}</div></div>
  `;
  document.getElementById("liveMatchesGrid").innerHTML = state.matches.map(m => `
    <div class="card match-card">
      <div>
        <span class="pill ${m.status === "LIVE" ? "live-pill" : ""}">${m.status} &bull; ${m.sport}</span>
        <h3>${m.home} vs ${m.away}</h3>
        <p class="muted small">${m.time} &bull; ${m.venue}</p>
      </div>
      <div class="mono" style="font-weight:700">${m.score}</div>
    </div>
  `).join("");
}

function renderAuction() {
  const active = state.players.find(p => p.id === state.auction.activePlayerId) || state.players[0];
  if (active) state.auction.activePlayerId = active.id;

  const teamSelect = document.getElementById("teamSelect");
  teamSelect.innerHTML = state.teams.map(t =>
    `<option value="${t.id}">${t.name} (${formatINR(t.purse - t.spent)} left)</option>`
  ).join("");

  if (active) {
    document.getElementById("lotStatusPill").textContent = active.status;
    document.getElementById("lotPlayerName").textContent = active.name;
    document.getElementById("lotPlayerMeta").textContent = `${active.id} • ${active.sport} • ${active.role} • Base ${formatINR(active.basePrice)}`;
  } else {
    document.getElementById("lotStatusPill").textContent = "EMPTY";
    document.getElementById("lotPlayerName").textContent = "No players in pool";
    document.getElementById("lotPlayerMeta").textContent = "";
  }

  document.getElementById("currentBidAmount").textContent = formatINR(state.auction.currentBid);
  const hiTeam = state.teams.find(t => t.id === state.auction.highestTeamId);
  document.getElementById("highestBidderName").textContent = hiTeam ? hiTeam.name : "—";

  document.getElementById("lotQueue").innerHTML = state.players.map(p => `
    <div class="lot-item ${active && p.id === active.id ? "selected" : ""}" data-lot="${p.id}">
      <div><strong>${p.name}</strong><div class="small muted">${p.sport} &bull; ${p.role}</div></div>
      <span class="pill">${p.status}</span>
    </div>
  `).join("");

  document.querySelectorAll("[data-lot]").forEach(el => {
    el.onclick = () => {
      const p = state.players.find(x => x.id === el.dataset.lot);
      if (!p) return;
      state.auction.activePlayerId = p.id;
      state.auction.currentBid = p.soldPrice > 0 ? p.soldPrice : p.basePrice;
      state.auction.highestTeamId = p.soldTo || null;
      saveState();
      renderAuction();
    };
  });

  const hist = state.auction.history.slice(0, 20);
  document.getElementById("bidHistoryList").innerHTML = hist.length
    ? hist.map(h => `<li><span><strong>${h.team}</strong> on ${h.player}</span><span class="mono">${formatINR(h.amount)}</span></li>`).join("")
    : `<li class="muted">No bids placed yet.</li>`;
}

function renderPlayers() {
  const filter = document.getElementById("sportFilter").value;
  const q = document.getElementById("playerSearch").value.trim().toLowerCase();
  const list = state.players.filter(p =>
    (filter === "all" || p.sport === filter) &&
    (!q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q))
  );
  document.getElementById("playersGrid").innerHTML = list.map(p => `
    <div class="card player-card">
      <img src="${sportImage(p.sport)}" alt="${p.sport}" />
      <div class="player-body">
        <div class="player-top">
          <span class="mono small muted">${p.id}</span>
          <span class="pill">${p.status}</span>
        </div>
        <h3>${p.name}</h3>
        <div class="small muted">${p.sport} &bull; ${p.role}</div>
        <div class="mono" style="font-weight:700">Base: ${formatINR(p.basePrice)}</div>
        ${p.soldPrice ? `<div class="small" style="color:var(--success)">Sold for ${formatINR(p.soldPrice)}</div>` : ""}
        <div class="player-actions">
          <button class="btn btn-outline" data-send-lot="${p.id}">Auction</button>
          ${isDev() ? `<button class="btn btn-danger" data-del-player="${p.id}">Remove</button>` : ""}
        </div>
      </div>
    </div>
  `).join("");

  document.querySelectorAll("[data-send-lot]").forEach(btn => {
    btn.onclick = () => {
      const p = state.players.find(x => x.id === btn.dataset.sendLot);
      if (!p) return;
      state.auction.activePlayerId = p.id;
      state.auction.currentBid = p.basePrice;
      state.auction.highestTeamId = null;
      saveState();
      switchTab("auction");
      renderAuction();
    };
  });
  document.querySelectorAll("[data-del-player]").forEach(btn => {
    btn.onclick = () => {
      if (!isDev()) return;
      state.players = state.players.filter(x => x.id !== btn.dataset.delPlayer);
      saveState();
      renderAll();
      showToast("Player removed");
    };
  });
}

function renderSchedule() {
  document.getElementById("scheduleList").innerHTML = state.matches.map(m => `
    <div class="card match-card">
      <div>
        <span class="pill ${m.status === "LIVE" ? "live-pill" : ""}">${m.status} &bull; ${m.sport}</span>
        <h3>${m.home} vs ${m.away}</h3>
        <p class="muted small">${m.time} &bull; ${m.venue}</p>
      </div>
      <div style="display:flex;align-items:center;gap:.75rem">
        <span class="mono" style="font-weight:700">${m.score}</span>
        ${isDev() ? `<button class="btn btn-danger" data-del-match="${m.id}">Remove</button>` : ""}
      </div>
    </div>
  `).join("");

  document.querySelectorAll("[data-del-match]").forEach(btn => {
    btn.onclick = () => {
      if (!isDev()) return;
      state.matches = state.matches.filter(x => x.id !== btn.dataset.delMatch);
      saveState();
      renderAll();
      showToast("Fixture removed");
    };
  });
}

function renderDashboard() {
  document.getElementById("teamsGrid").innerHTML = state.teams.map(t => {
    const pct = Math.min(100, Math.round((t.spent / t.purse) * 100));
    const rem = t.purse - t.spent;
    return `
      <div class="card">
        <h3>${t.name}</h3>
        <p class="muted small">${t.players.length} players signed</p>
        <div class="mono" style="font-weight:700">Remaining: ${formatINR(rem)} / ${formatINR(t.purse)}</div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="small muted" style="margin-top:.5rem">${t.players.length ? t.players.join(", ") : "No players signed yet"}</div>
      </div>
    `;
  }).join("");
}

function renderAll() {
  renderAuth();
  renderScoreboard();
  renderAuction();
  renderPlayers();
  renderSchedule();
  renderDashboard();
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === name));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + name));
}

function placeBid(amount) {
  const active = state.players.find(p => p.id === state.auction.activePlayerId);
  if (!active || active.status !== "AVAILABLE") return showToast("Select an AVAILABLE player first");
  const team = state.teams.find(t => t.id === document.getElementById("teamSelect").value);
  if (!team) return;
  if (amount <= state.auction.currentBid) return showToast("Bid must exceed current bid");
  if (amount > team.purse - team.spent) return showToast(`${team.name} does not have enough purse left`);

  state.auction.currentBid = amount;
  state.auction.highestTeamId = team.id;
  state.auction.history.unshift({ player: active.name, team: team.name, amount });
  saveState();
  renderAuction();
  showToast(`Bid placed: ${formatINR(amount)} by ${team.name}`);
}

document.querySelectorAll(".tab").forEach(btn => btn.onclick = () => switchTab(btn.dataset.tab));
document.querySelectorAll("[data-jump]").forEach(btn => btn.onclick = () => switchTab(btn.dataset.jump));

document.querySelectorAll("[data-inc]").forEach(btn => {
  btn.onclick = () => placeBid(state.auction.currentBid + Number(btn.dataset.inc));
});
document.getElementById("placeBidBtn").onclick = () => {
  const val = Number(document.getElementById("customBidInput").value);
  if (val > 0) placeBid(val);
};

document.getElementById("markSoldBtn").onclick = () => {
  if (!isDev()) return;
  const active = state.players.find(p => p.id === state.auction.activePlayerId);
  const team = state.teams.find(t => t.id === state.auction.highestTeamId);
  if (!active || !team) return showToast("Place a valid bid before marking SOLD");
  active.status = "SOLD";
  active.soldTo = team.id;
  active.soldPrice = state.auction.currentBid;
  team.spent += active.soldPrice;
  if (!team.players.includes(active.name)) team.players.push(active.name);
  saveState();
  renderAll();
  showToast(`${active.name} SOLD to ${team.name}!`);
};

document.getElementById("markUnsoldBtn").onclick = () => {
  if (!isDev()) return;
  const active = state.players.find(p => p.id === state.auction.activePlayerId);
  if (!active) return;
  active.status = "UNSOLD";
  saveState();
  renderAll();
  showToast(`${active.name} marked UNSOLD`);
};

document.getElementById("nextLotBtn").onclick = () => {
  const next = state.players.find(p => p.status === "AVAILABLE" && p.id !== state.auction.activePlayerId);
  if (!next) return showToast("No more available players");
  state.auction.activePlayerId = next.id;
  state.auction.currentBid = next.basePrice;
  state.auction.highestTeamId = null;
  saveState();
  renderAuction();
};

document.getElementById("sportFilter").onchange = renderPlayers;
document.getElementById("playerSearch").oninput = renderPlayers;

document.getElementById("addPlayerForm").onsubmit = e => {
  e.preventDefault();
  if (!isDev()) return;
  const fd = new FormData(e.target);
  const sport = fd.get("sport");
  const prefix = sport === "Cricket" ? "CRK" : sport === "Football" ? "FTB" : "KBD";
  const id = `${prefix}-${Math.floor(100 + Math.random() * 900)}`;
  state.players.unshift({
    id,
    name: fd.get("name"),
    sport,
    role: fd.get("role"),
    basePrice: Number(fd.get("basePrice")),
    status: "AVAILABLE",
    soldTo: null,
    soldPrice: 0
  });
  e.target.reset();
  saveState();
  renderAll();
  showToast("Player added to pool");
};

document.getElementById("addMatchForm").onsubmit = e => {
  e.preventDefault();
  if (!isDev()) return;
  const fd = new FormData(e.target);
  state.matches.unshift({
    id: "m" + Date.now(),
    sport: fd.get("sport"),
    home: fd.get("home"),
    away: fd.get("away"),
    score: "—",
    time: fd.get("time"),
    venue: fd.get("venue"),
    status: "UPCOMING"
  });
  e.target.reset();
  saveState();
  renderAll();
  showToast("Match fixture added");
};

document.getElementById("authBtn").onclick = () => {
  if (state.user) {
    state.user = null;
    saveState();
    renderAll();
    showToast("Logged out");
  } else {
    document.getElementById("authModal").classList.remove("hidden");
  }
};
document.getElementById("closeAuthBtn").onclick = () => document.getElementById("authModal").classList.add("hidden");
document.getElementById("authForm").onsubmit = e => {
  e.preventDefault();
  state.user = {
    name: document.getElementById("authName").value.trim(),
    role: document.getElementById("authRole").value
  };
  document.getElementById("authModal").classList.add("hidden");
  saveState();
  renderAll();
  showToast(`Signed in as ${state.user.name}`);
};

document.getElementById("resetDataBtn").onclick = () => {
  localStorage.removeItem(STORAGE_KEY);
  state = structuredClone(DEFAULT_DATA);
  saveState();
  renderAll();
  showToast("Demo data reset");
};

renderAll();
