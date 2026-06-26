const homePanel = document.querySelector("#homePanel");
const startMenu = document.querySelector("#startMenu");
const roomSummary = document.querySelector("#roomSummary");
const localForm = document.querySelector("#localForm");
const onlinePanel = document.querySelector("#onlinePanel");
const createForm = document.querySelector("#createForm");
const joinForm = document.querySelector("#joinForm");
const resumePanel = document.querySelector("#resumePanel");
const gameView = document.querySelector("#gameView");
const topMenu = document.querySelector("#topMenu");
const phaseLabel = document.querySelector("#phaseLabel");
const screenTitle = document.querySelector("#screenTitle");
const clockValue = document.querySelector("#clockValue");
const clockLabel = document.querySelector("#clockLabel");
const alertRegion = document.querySelector("#alertRegion");

const storageKey = "onze-manager-online.sessions";
const savedTacticsStorageKey = "onze-manager-online.saved-tactics";
let sessions = loadSessions();
let savedTacticsByTeam = loadSavedTactics();
let active = sessions.active || null;
let state = null;
let pollTimer = null;
let clockTimer = null;
let selectedTeamId = "";
let selectedCompetitionGoals = {};
let localScreen = "team";
let agendaOpen = false;
let selectedJobTeamId = "";
let selectedFriendlyTeamId = "";
let selectedMarketTeamId = "";
let selectedMarketPlayerId = "";
let selectedYouthPlayerId = "";
let selectedCompetitionId = "";
let selectedCompetitionFamilyId = "brasileirao";
let coachView = "humans";
let homeMode = "";
let resumeVisible = false;
let resumeModeFilter = "";
let hasUnsavedChanges = false;
let liveScrollLockUntil = 0;
let liveInspectionMatchIndex = null;
let liveInspectionMode = "inspect";
let marketFilters = defaultMarketFilters();
let editorData = null;
let editorTeamId = "";
let editorPlayerId = "";
let editorCountryFilter = "Todos";

const rejectedYouthIds = new Set();
const stadiumEdits = {};
const lineupSlotsByTeam = {};
const emptyLineupSlotsByTeam = {};
const lineupFormationByTeam = {};
const lineupPositionsByTeam = {};
const lineupBenchByTeam = {};
const lineupPlanByTeam = {};
const lineupPenaltyTakerByTeam = {};
const setupDivisionTeams = {};
const selectedJobCompetitionGoals = {};

const menuScreens = new Set([
  "calendar",
  "friendlies",
  "jobs",
  "tabelas",
  "estadio",
  "juniores",
  "procura",
  "tecnicos",
  "historia",
  "opcoes"
]);

const labels = {
  formation: {
    "433": "4-3-3",
    "433d": "4-3-3 defensivo",
    "433o": "4-3-3 ofensivo",
    "442": "4-4-2",
    "442d": "4-4-2 losango",
    "352": "3-5-2",
    "343": "3-4-3",
    "4231": "4-2-3-1",
    "4141": "4-1-4-1",
    "451": "4-5-1",
    "532": "5-3-2",
    "541": "5-4-1",
    "424": "4-2-4",
    "3421": "3-4-2-1",
    "3412": "3-4-1-2",
    "4312": "4-3-1-2",
    "4222": "4-2-2-2",
    "4132": "4-1-3-2",
    "523": "5-2-3",
    "5212": "5-2-1-2",
    "361": "3-6-1",
    "attack10": "Livre - 10 no ataque"
  },
  style: {
    possession: "Posse",
    direct: "Direto",
    counter: "Contra-ataque",
    pressure: "Pressao"
  },
  focus: {
    attack: "Ataque",
    balance: "Equilibrio",
    defense: "Defesa"
  }
};

document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-mode]").forEach((item) => item.classList.toggle("is-active", item === button));
    localForm.classList.toggle("is-hidden", button.dataset.mode !== "local");
    onlinePanel.classList.toggle("is-hidden", button.dataset.mode !== "online");
  });
});

document.querySelectorAll("[data-online-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-online-tab]").forEach((item) => item.classList.toggle("is-active", item === button));
    createForm.classList.toggle("is-hidden", button.dataset.onlineTab !== "host");
    joinForm.classList.toggle("is-hidden", button.dataset.onlineTab !== "join");
  });
});

document.querySelectorAll("[data-start-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    homeMode = button.dataset.startMode;
    resumeVisible = false;
    showHomeChoice();
  });
});

document.querySelectorAll("[data-home-action]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.homeAction === "editor") {
      openEditor();
      return;
    }
    if (button.dataset.homeAction === "new") {
      showNewGameForm(homeMode || "local");
      return;
    }
    resumeVisible = true;
    resumeModeFilter = homeMode || "";
    showSavedGames();
  });
});

document.querySelectorAll("[data-back-home]").forEach((button) => {
  button.addEventListener("click", () => {
    showStartMenu();
  });
});

document.querySelectorAll("[data-config-notice]").forEach((button) => {
  button.addEventListener("click", () => {
    showNotice(button.dataset.configNotice || "Opcao registrada.");
  });
});

topMenu?.querySelectorAll("[data-menu]").forEach((button) => {
  button.addEventListener("click", async () => {
    if (!state) {
      return;
    }
    const menu = button.dataset.menu;
    if (menu === "agenda") {
      agendaOpen = !agendaOpen;
      renderAgendaDropdown();
      return;
    }

    hideAgendaDropdown();
    localScreen = menu === "times" ? "lineup" : menuScreens.has(menu) ? menu : "team";
    if (localScreen === "procura") {
      gameView.innerHTML = `<div class="empty-state"><p>Carregando mercado...</p></div>`;
      await refreshState();
      renderSearchWindow();
      return;
    }
    render();
  });
});

document.addEventListener("click", (event) => {
  if (!agendaOpen || event.target.closest("[data-menu='agenda']") || event.target.closest(".agenda-menu")) {
    return;
  }
  hideAgendaDropdown();
});

window.addEventListener("beforeunload", (event) => {
  if (!hasUnsavedChanges) {
    return;
  }
  event.preventDefault();
  event.returnValue = "";
});

localForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(localForm);
  await requestAndEnter("/api/local-careers", {
    managerName: form.get("managerName"),
    saveName: form.get("saveName"),
    matchSpeed: form.get("matchSpeed"),
    seasonStart: form.get("seasonStart"),
    salarySystem: form.get("salarySystem"),
    strengthSystem: form.get("strengthSystem"),
    coachChanges: form.get("coachChanges"),
    marketMode: form.get("marketMode"),
    transferWindowCount: Number(form.get("transferWindowCount") || 3)
  });
});

createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(createForm);
  await requestAndEnter("/api/rooms", {
    managerName: form.get("managerName"),
    saveName: form.get("saveName"),
    maxPlayers: Number(form.get("maxPlayers")),
    privateRoom: form.get("privateRoom"),
    requireSameManagers: "yes",
    showNoHumanLeagues: "no"
  });
});

joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(joinForm);
  const roomCode = String(form.get("roomCode") || "").toUpperCase().trim();
  await requestAndEnter(`/api/rooms/${roomCode}/join`, {
    managerName: form.get("managerName"),
    managerId: sessions.rooms?.[roomCode]?.managerId || ""
  });
});

renderResumePanel();
renderEmpty();
bindTransferWindowCountToggle(document);

async function requestAndEnter(url, payload) {
  try {
    const data = await api(url, payload);
    enterRoom(data.room.code, data.managerId, data.room);
  } catch (error) {
    showError(error.message);
  }
}

function enterRoom(code, managerId, room) {
  const viewerTeamInfo = (room.availableTeams || []).find((team) => team.id === room.viewer?.teamId || team.id === room.viewer?.previousTeamId);
  sessions.rooms = sessions.rooms || {};
  sessions.rooms[code] = {
    code,
    managerId,
    mode: room.settings?.mode || "online",
    saveName: room.saveName || "",
    coachName: room.viewer?.coachName || room.viewer?.managerName || "",
    teamName: viewerTeamInfo?.name || "Sem clube",
    teamColors: viewerTeamInfo?.colors || [],
    seasonYear: room.seasonYear || room.settings?.seasonStart || "",
    division: viewerTeamInfo?.division || "",
    budget: viewerTeamInfo?.budget || 0,
    titles: room.seasonSummaries?.reduce((total, summary) => (
      total + (summary.competitions || []).filter((competition) => competition.champion?.teamId === viewerTeamInfo?.id).length
    ), 0) || 0,
    updatedAt: room.updatedAt || "",
    manualSavedAt: room.manualSavedAt || "",
    enteredAt: new Date().toISOString()
  };
  sessions.active = { code, managerId };
  sessions = { ...sessions };
  saveSessions();
  active = sessions.active;
  state = room;
  hasUnsavedChanges = Boolean(room.unsavedChanges);
  selectedTeamId = room.viewer?.teamId || "";
  homePanel.classList.add("is-hidden");
  roomSummary.classList.remove("is-hidden");
  startPolling();
  render();
}

function showStartMenu() {
  homeMode = "";
  resumeVisible = false;
  resumeModeFilter = "";
  startMenu?.classList.remove("is-hidden");
  localForm?.classList.add("is-hidden");
  onlinePanel?.classList.add("is-hidden");
  resumePanel?.classList.add("is-hidden");
  document.querySelector("[data-start-step='mode']")?.classList.remove("is-hidden");
  document.querySelector("[data-start-step='choice']")?.classList.add("is-hidden");
  renderResumePanel();
}

function showHomeChoice() {
  startMenu?.classList.remove("is-hidden");
  localForm?.classList.add("is-hidden");
  onlinePanel?.classList.add("is-hidden");
  resumePanel?.classList.add("is-hidden");
  document.querySelector("[data-start-step='mode']")?.classList.add("is-hidden");
  document.querySelector("[data-start-step='choice']")?.classList.remove("is-hidden");
}

function showNewGameForm(mode) {
  startMenu?.classList.add("is-hidden");
  resumeVisible = false;
  localForm?.classList.toggle("is-hidden", mode !== "local");
  onlinePanel?.classList.toggle("is-hidden", mode !== "online");
  resumePanel?.classList.add("is-hidden");
}

function showSavedGames() {
  startMenu?.classList.add("is-hidden");
  localForm?.classList.add("is-hidden");
  onlinePanel?.classList.add("is-hidden");
  renderResumePanel();
}

async function connect(code, managerId) {
  try {
    const data = await api(`/api/rooms/${code}/join`, { managerId });
    enterRoom(data.room.code, data.managerId, data.room);
  } catch (error) {
    if (handleMissingSession(error, code)) {
      return;
    }
    showError(error.message);
    active = null;
    sessions.active = null;
    saveSessions();
    renderEmpty();
  }
}

async function resumeSavedGame(code, managerId) {
  if (!isLocalStoredSession(code)) {
    await connect(code, managerId);
    return;
  }

  try {
    const view = encodeURIComponent(localScreen || "");
    const data = await fetchJson(`/api/rooms/${code}/state?managerId=${encodeURIComponent(managerId)}&view=${view}`);
    enterRoom(data.room.code, managerId, data.room);
  } catch (error) {
    if (handleMissingSession(error, code)) {
      return;
    }
    showError(error.message);
  }
}

function startPolling() {
  clearTimeout(pollTimer);
  clearInterval(clockTimer);
  clockTimer = setInterval(updateClock, 250);
  refreshState().finally(schedulePolling);
}

function schedulePolling() {
  clearTimeout(pollTimer);
  const delay = state?.phase === "live" ? 500 : 1000;
  pollTimer = setTimeout(async () => {
    await refreshState();
    schedulePolling();
  }, delay);
}

async function refreshState() {
  if (!active?.code || !active?.managerId) {
    return;
  }
  try {
    const view = encodeURIComponent(localScreen || "");
    const data = await fetchJson(`/api/rooms/${active.code}/state?managerId=${encodeURIComponent(active.managerId)}&view=${view}`);
    const previous = state;
    state = data.room;
    hasUnsavedChanges = Boolean(state.unsavedChanges);
    selectedTeamId = state.viewer?.teamId || selectedTeamId;
    if (shouldRenderAfterRefresh(previous, state)) {
      render();
    } else {
      updateClock();
    }
  } catch (error) {
    if (handleMissingSession(error, active.code)) {
      return;
    }
    showError(error.message);
  }
}

function shouldRenderAfterRefresh(previous, next) {
  if (!previous) {
    return true;
  }
  if (
    previous.livePaused !== next.livePaused
    || previous.livePauseMatchIndex !== next.livePauseMatchIndex
    || previous.viewer?.livePauseReady !== next.viewer?.livePauseReady
    || previous.viewer?.livePauseEditing !== next.viewer?.livePauseEditing
  ) {
    return true;
  }
  if (isFormInteractionActive()) {
    return false;
  }
  if (previous.phase !== next.phase || previous.currentRound !== next.currentRound || previous.viewer?.teamId !== next.viewer?.teamId) {
    return true;
  }
  if ((next.phase === "live" || next.phase === "halftime") && Date.now() < liveScrollLockUntil) {
    return false;
  }
  if (next.phase === "live" || next.phase === "halftime" || next.phase === "results" || next.paused !== previous.paused) {
    return true;
  }
  if (!isLocalCareer()) {
    return true;
  }
  return false;
}

function isFormInteractionActive() {
  const activeElement = document.activeElement;
  if (!activeElement || activeElement === document.body) {
    return false;
  }
  return Boolean(activeElement.closest("form") || activeElement.closest("[data-pitch]") || activeElement.closest(".setup-coach-window") || activeElement.closest(".live-match-modal"));
}

function render() {
  if (!state) {
    renderEmpty();
    return;
  }

  document.body.classList.remove("is-home");
  document.body.classList.remove("is-editor");
  document.body.classList.add("is-career");
  document.body.classList.toggle("is-live-full", state.phase === "live" || state.phase === "halftime");
  document.body.classList.toggle("is-setup-only", state.phase === "setup");
  hasUnsavedChanges = Boolean(state.unsavedChanges);
  const showTopMenu = shouldShowTopMenu();
  topMenu?.classList.toggle("is-hidden", !showTopMenu);
  if (!showTopMenu) {
    hideAgendaDropdown();
  }
  homePanel.classList.add("is-hidden");
  roomSummary.classList.remove("is-hidden");
  phaseLabel.textContent = state.phaseLabel;
  screenTitle.textContent = titleForPhase(state);
  renderRoomSummary();
  updateClock();

  if (state.paused) {
    const names = state.missingManagers.map((manager) => manager.managerName).join(", ");
    showNotice(`Partida pausada aguardando: ${names}.`);
  } else {
    clearNotice();
  }

  if (menuScreens.has(localScreen) && state.phase !== "live" && state.phase !== "setup" && state.phase !== "lobby" && state.phase !== "market") {
    renderAgendaScreen(localScreen);
    return;
  }

  if (state.phase === "lobby") {
    renderLobby();
  } else if (state.phase === "setup") {
    renderSetup();
  } else if (state.phase === "planning") {
    liveInspectionMatchIndex = null;
    renderPlanning();
  } else if (state.phase === "market") {
    liveInspectionMatchIndex = null;
    localScreen = "procura";
    renderSearchWindow();
  } else if (state.phase === "halftime") {
    renderLiveMatch();
  } else if (state.phase === "live") {
    renderLiveMatch();
  } else if (state.phase === "results") {
    liveInspectionMatchIndex = null;
    renderResults();
  } else if (state.phase === "seasonSummary") {
    renderSeasonSummary();
  } else if (state.phase === "finished") {
    renderFinished();
  }
}

function shouldShowTopMenu() {
  return Boolean(state && state.phase === "planning" && (localScreen === "team" || localScreen === "lineup"));
}

function renderAgendaDropdown() {
  if (!topMenu) {
    return;
  }

  let menu = topMenu.querySelector(".agenda-menu");
  if (!agendaOpen) {
    menu?.remove();
    return;
  }

  if (!menu) {
    menu = document.createElement("div");
    menu.className = "agenda-menu";
    topMenu.append(menu);
  }

  menu.innerHTML = `
    <button type="button" data-agenda-target="calendar">Jogos do seu time <span>F4</span></button>
    <button type="button" data-agenda-target="friendlies">Jogos Amistosos <span>F9</span></button>
    <button type="button" data-agenda-target="jobs">Central de Empregos</button>
  `;

  menu.querySelectorAll("[data-agenda-target]").forEach((button) => {
    button.addEventListener("click", () => {
      localScreen = button.dataset.agendaTarget;
      selectedJobTeamId = "";
      hideAgendaDropdown();
      render();
    });
  });
}

function hideAgendaDropdown() {
  agendaOpen = false;
  topMenu?.querySelector(".agenda-menu")?.remove();
}

function renderEmpty() {
  document.body.classList.add("is-home");
  document.body.classList.remove("is-editor");
  document.body.classList.remove("is-career");
  document.body.classList.remove("is-live-full");
  document.body.classList.remove("is-setup-only");
  topMenu?.classList.add("is-hidden");
  phaseLabel.textContent = "Sem sala";
  screenTitle.textContent = "Escolha como quer jogar";
  clockValue.textContent = "--:--";
  clockLabel.textContent = "tempo";
  homePanel.classList.remove("is-hidden");
  roomSummary.classList.add("is-hidden");
  showStartMenu();
  gameView.innerHTML = `
    <div class="empty-state">
      <div>
        <h3>Comece uma nova carreira ou entre online</h3>
        <p>No modo local voce joga uma carreira direta. No modo online, um jogador hospeda a sala e os outros entram por codigo.</p>
      </div>
    </div>
  `;
}

function bindTransferWindowCountToggle(scope = document) {
  const marketSelect = scope.querySelector("[name='marketMode']");
  const countField = scope.querySelector("[data-transfer-window-count]");
  if (!marketSelect || !countField) {
    return;
  }
  const countInput = countField.querySelector("input");
  const update = () => {
    const hidden = marketSelect.value === "free";
    countField.hidden = hidden;
    countField.classList.toggle("is-hidden", hidden);
    if (countInput) {
      countInput.disabled = hidden;
    }
  };
  marketSelect.addEventListener("change", update);
  update();
}

function renderRoomSummary() {
  const viewerIsHost = state.viewer?.id === state.hostManagerId;
  const local = isLocalCareer();
  const useCareerSidebar = local || (state.phase !== "lobby" && state.phase !== "setup");
  const shownManagers = visibleManagers();
  const playerLines = shownManagers.map((manager) => `
    <div class="manager-item">
      <div class="manager-name">
        <strong>${escapeHtml(manager.managerName)}${manager.id === state.hostManagerId && !local ? " - dono" : ""}</strong>
        <span>${escapeHtml(manager.teamName || "Sem time")} ${manager.coachName ? `com ${escapeHtml(manager.coachName)}` : ""}</span>
      </div>
      <span class="status-pill ${manager.online ? "online" : "offline"}">${manager.online ? "online" : "offline"}</span>
    </div>
  `).join("");

  roomSummary.innerHTML = `
    ${useCareerSidebar ? `
    ${careerSidebar()}
    ${!local ? `
    <div class="online-compact-status">
      <strong>Online</strong>
      <span>Sala ${escapeHtml(state.code)} - ${playerCountLabel()}</span>
      <div class="button-row">
        <button class="ghost-button" type="button" data-copy-code>Copiar codigo</button>
        <button class="ghost-button" type="button" data-save-game>Salvar</button>
      </div>
    </div>
    ` : ""}
    ` : `
    <div class="section-header">
      <div>
        <h3>Sala ${state.code}</h3>
        <p>${playerCountLabel()} - antes da escolha dos times</p>
      </div>
      <div class="button-row">
        <button class="ghost-button" type="button" data-copy-code>Copiar</button>
        <button class="ghost-button" type="button" data-save-game>Salvar</button>
        <button class="ghost-button" type="button" data-return-menu>Menu inicial</button>
      </div>
    </div>
    <div class="manager-list">${playerLines}</div>
    ${state.phase === "lobby" ? onlineSettingsForm(viewerIsHost) : ""}
    `}
  `;

  roomSummary.querySelector("[data-copy-code]")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.code);
    } catch {
      joinForm.elements.roomCode.value = state.code;
    }
  });

  roomSummary.querySelector("[data-leave-room]")?.addEventListener("click", () => {
    returnToMenu();
  });

  roomSummary.querySelector("[data-return-menu]")?.addEventListener("click", () => {
    returnToMenu();
  });

  roomSummary.querySelector("[data-save-game]")?.addEventListener("click", async () => {
    await saveGame();
  });

  roomSummary.querySelector("[data-open-lineup]")?.addEventListener("click", () => {
    localScreen = "lineup";
    render();
  });

  roomSummary.querySelector("[data-open-team]")?.addEventListener("click", () => {
    localScreen = "team";
    render();
  });

  roomSummary.querySelector("[data-jobs-shortcut]")?.addEventListener("click", () => {
    localScreen = "jobs";
    render();
  });

  roomSummary.querySelectorAll("[data-open-notification-jobs]").forEach((button) => {
    button.addEventListener("click", () => {
      localScreen = "jobs";
      render();
    });
  });

  roomSummary.querySelector("[data-start-room]")?.addEventListener("click", async () => {
    await postAction("start", {});
  });

  if (viewerIsHost) {
    roomSummary.querySelector("[data-settings-form]")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      await postAction("settings", {
        setupSeconds: secondsFromForm(form, "setupSeconds"),
        goalSeconds: secondsFromForm(form, "goalSeconds"),
        planningSeconds: secondsFromForm(form, "planningSeconds"),
        halftimeSeconds: secondsFromForm(form, "halftimeSeconds"),
        resultsSeconds: secondsFromForm(form, "resultsSeconds"),
        tacticalPauseSeconds: secondsFromForm(form, "tacticalPauseSeconds"),
        marketSeconds: secondsFromForm(form, "marketSeconds"),
        transferWindowCount: Number(form.get("transferWindowCount")),
        pauseCount: Number(form.get("pauseCount")),
        matchSpeed: form.get("matchSpeed"),
        showNoHumanLeagues: form.get("showNoHumanLeagues"),
        requireSameManagers: form.get("requireSameManagers")
      });
    });
  }
}

function renderLobby() {
  const managers = visibleManagers();
  const viewerIsHost = state.viewer?.id === state.hostManagerId;
  const startDisabled = state.canStart ? "" : "disabled";
  gameView.innerHTML = `
    <section class="online-lobby-screen">
      <div class="online-lobby-hero">
        <div>
          <span>Sala</span>
          <strong>${escapeHtml(state.code)}</strong>
          <p>${playerCountLabel()} conectados - ${viewerIsHost ? "voce controla o inicio da sala" : "aguardando o dono iniciar a escolha"}</p>
        </div>
        <div class="online-lobby-code">
          <span>Etapa</span>
          <strong>${escapeHtml(state.phaseLabel || "Sala aberta")}</strong>
        </div>
        <div class="online-lobby-actions">
          ${viewerIsHost
            ? `<button class="primary-button" type="button" data-start-room ${startDisabled}>Iniciar escolha</button>
               <small>${state.canStart ? "Leva todos para a escolha de time." : "Aguardando jogadores suficientes para abrir a escolha."}</small>`
            : `<span>Aguardando o dono</span><small>A escolha de times abre para todos ao mesmo tempo.</small>`}
        </div>
      </div>
      <div class="online-lobby-columns">
        <section class="online-lobby-card">
          <div class="section-header">
            <div>
              <h3>Jogadores na sala</h3>
              <p>Os nomes ficam visiveis para todos antes da escolha.</p>
            </div>
          </div>
          <div class="online-player-grid">
            ${managers.map(onlineLobbyPlayerCard).join("")}
          </div>
        </section>
        <section class="online-lobby-card">
          <div class="section-header">
            <div>
              <h3>Regras sincronizadas</h3>
              <p>Somente o dono pode alterar na lateral.</p>
            </div>
          </div>
          ${onlineSettingsSummary()}
        </section>
        <section class="online-lobby-card online-lobby-card-wide">
          <div class="section-header">
            <div>
              <h3>Linha do tempo</h3>
              <p>Eventos da sala</p>
            </div>
          </div>
          ${eventList()}
        </section>
      </div>
    </section>
  `;

  gameView.querySelector("[data-start-room]")?.addEventListener("click", async () => {
    await postAction("start", {});
  });
}

function onlineLobbyPlayerCard(manager) {
  const team = teamByIdClient(manager.teamId);
  const isHost = manager.id === state.hostManagerId;
  const status = manager.ready ? "ready" : manager.online ? "online" : "offline";
  const text = manager.ready ? "pronto" : manager.online ? "online" : "offline";
  return `
    <article class="online-player-card ${manager.ready ? "is-ready" : ""}">
      ${teamMark(team, 38)}
      <div>
        <strong>${escapeHtml(manager.managerName)}${isHost ? " - dono" : ""}</strong>
        <span>${escapeHtml(manager.teamName || "Sem time")}</span>
      </div>
      <em class="status-pill ${status}">${text}</em>
    </article>
  `;
}

function onlineSettingsSummary() {
  const settings = state.settings || {};
  const items = [
    ["Escolha", "setupSeconds", settings.setupSeconds],
    ["Metas", "goalSeconds", settings.goalSeconds],
    ["Escalacao", "planningSeconds", settings.planningSeconds],
    ["Intervalo", "halftimeSeconds", settings.halftimeSeconds],
    ["Resultados", "resultsSeconds", settings.resultsSeconds],
    ["Pausa", "tacticalPauseSeconds", settings.tacticalPauseSeconds],
    ["Mercado", "marketSeconds", settings.marketSeconds]
  ];
  return `
    <div class="online-settings-summary">
      ${items.map(([label, key, seconds]) => `
        <span>
          <small>${label}</small>
          <strong>${formatSeconds(normalizeSecondsValue(seconds, defaultOnlineSeconds(key)))}</strong>
        </span>
      `).join("")}
      <span>
        <small>Paradas</small>
        <strong>${Number(settings.pauseCount || 3)}</strong>
      </span>
      ${settings.marketMode === "free" ? "" : `
        <span>
          <small>Janelas</small>
          <strong>${Number(settings.transferWindowCount || 3)}</strong>
        </span>
      `}
      <span>
        <small>Velocidade</small>
        <strong>${escapeHtml(matchSpeedLabel(settings.matchSpeed))}</strong>
      </span>
    </div>
  `;
}

function matchSpeedLabel(speed) {
  return {
    slow: "Lento",
    normal: "Normal",
    fast: "Rapido",
    ultra: "Ultra"
  }[speed] || "Normal";
}

function renderSetup() {
  const chosen = state.viewer?.teamId || selectedTeamId;
  const teams = state.availableTeams || [];
  const local = isLocalCareer();
  const viewerIsHost = state.viewer?.id === state.hostManagerId;
  const readyManagers = visibleManagers().filter((manager) => manager.ready && manager.teamId);
  const setupReadyLabel = `${readyManagers.length}/${visibleManagers().length || 1} prontos`;
  const chosenTeam = teamByIdClient(chosen);
  const selectedTeam = chosenTeam && (chosenTeam.available || chosenTeam.id === state.viewer?.teamId)
    ? chosenTeam
    : teams.find((team) => team.available) || teams[0];
  if (selectedTeam && (!selectedTeamId || selectedTeamId !== selectedTeam.id)) {
    selectedTeamId = selectedTeam.id;
    selectedCompetitionGoals = normalizeCompetitionGoalsClient(selectedTeam, state.viewer?.competitionGoals || {});
  }
  const currentCompetitionGoals = normalizeCompetitionGoalsClient(
    selectedTeam,
    Object.keys(selectedCompetitionGoals || {}).length ? selectedCompetitionGoals : state.viewer?.competitionGoals || {}
  );
  for (const division of ["A", "B", "C", "D"]) {
    const divisionTeams = teams.filter((team) => (team.division || "A") === division);
    if (!setupDivisionTeams[division] || !divisionTeams.some((team) => team.id === setupDivisionTeams[division])) {
      setupDivisionTeams[division] = divisionTeams.find((team) => team.available)?.id || divisionTeams[0]?.id || "";
    }
  }

  gameView.innerHTML = `
    <section class="setup-coach-stage">
      <form class="setup-coach-window" id="teamForm">
        <h2>Onze Manager Online</h2>
        <h3>Adicionar tecnico humano</h3>
        ${onlinePhaseStatus()}
        <label class="setup-country">
          <span>Treinar time do pais:</span>
          <select><option>Brasil</option></select>
        </label>
        <div class="setup-line"></div>
        <div class="division-selects">
          ${["A", "B", "C", "D"].map((division, index) => setupDivisionSelect(division, index + 1, selectedTeamId)).join("")}
        </div>
        <label class="setup-random">
          <input type="checkbox" name="randomTeam" />
          Escolher um time aleatorio
        </label>
        <div class="setup-line"></div>
        <label class="setup-name">
          <span>Nome:</span>
          <input name="coachName" maxlength="28" value="${escapeAttr(state.viewer?.coachName || state.viewer?.managerName || "")}" />
        </label>
        <label class="setup-name">
          <span>Nacionalidade:</span>
          <select><option>Brasil</option></select>
        </label>
        <div class="selected-team-line">
          <span>Time selecionado:</span>
          ${teamMark(teamByIdClient(selectedTeamId), 28)}
          <strong>${escapeHtml(teamByIdClient(selectedTeamId)?.name || "A definir")}</strong>
        </div>
        ${competitionGoalsForm(selectedTeam, currentCompetitionGoals)}
        <div class="setup-line"></div>
        <div class="setup-actions">
          <button class="classic-button" type="button" data-random-team>Escolher aleatorio</button>
          <button class="classic-button" type="submit" ${selectedTeamId && !state.viewer?.ready ? "" : "disabled"}>${local ? "Iniciar Jogo >>" : state.viewer?.ready ? "Pronto enviado" : "Pronto"}</button>
          ${!local && viewerIsHost ? `<button class="classic-button" type="button" data-start-setup ${state.canStart ? "" : "disabled"}>Iniciar campeonato &gt;&gt;</button>` : ""}
        </div>
        ${!local ? `
          <div class="setup-ready-list">
            ${visibleManagers().map((manager) => `
              <span class="${manager.ready && manager.teamId ? "is-ready" : ""}">
                ${escapeHtml(manager.managerName)}: ${manager.ready && manager.teamName ? escapeHtml(manager.teamName) : "aguardando"}
              </span>
            `).join("")}
          </div>
        ` : ""}
      </form>
    </section>
  `;

  gameView.querySelectorAll("[data-division-select]").forEach((select) => {
    select.addEventListener("change", () => {
      setupDivisionTeams[select.dataset.divisionSelect] = select.value;
      selectedTeamId = select.value;
      selectedCompetitionGoals = normalizeCompetitionGoalsClient(teamByIdClient(selectedTeamId), {});
      renderSetup();
    });
  });
  gameView.querySelectorAll("[data-competition-goal]").forEach((select) => {
    select.addEventListener("change", () => {
      selectedCompetitionGoals = collectCompetitionGoals(gameView.querySelector("#teamForm"));
    });
  });
  gameView.querySelector("[data-random-team]")?.addEventListener("click", () => {
    const available = teams.filter((team) => team.available);
    selectedTeamId = available[Math.floor(Math.random() * available.length)]?.id || selectedTeamId;
    selectedCompetitionGoals = normalizeCompetitionGoalsClient(teamByIdClient(selectedTeamId), {});
    renderSetup();
  });

  gameView.querySelector("[data-start-setup]")?.addEventListener("click", async () => {
    await postAction("start", {});
  });

  gameView.querySelector("#teamForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("randomTeam")) {
      const available = teams.filter((team) => team.available);
      selectedTeamId = available[Math.floor(Math.random() * available.length)]?.id || selectedTeamId;
    }
    const selectedTeamForGoals = teamByIdClient(selectedTeamId);
    const competitionGoals = collectCompetitionGoals(event.currentTarget);
    await postAction("select", {
      teamId: selectedTeamId,
      coachName: form.get("coachName"),
      seasonGoal: primarySeasonGoalFromCompetitionGoals(selectedTeamForGoals, competitionGoals),
      competitionGoals
    });
  });
}

function defaultSeasonGoalClient(team) {
  const division = String(team?.division || "A").toUpperCase();
  const strength = Number(team?.strength || ((Number(team?.attack || 0) + Number(team?.midfield || 0) + Number(team?.defense || 0)) / 12));
  if (division === "A") {
    if (strength >= 21) return "title_fight";
    if (strength >= 18) return "top_half";
    if (strength >= 16) return "avoid_relegation";
    return "survive";
  }
  if (division === "B") {
    if (strength >= 14) return "title_fight";
    if (strength >= 12) return "top_half";
    return "avoid_relegation";
  }
  if (division === "C") {
    if (strength >= 8) return "title_fight";
    if (strength >= 7) return "top_half";
    return "avoid_relegation";
  }
  return strength >= 5 ? "title_fight" : strength >= 3 ? "top_half" : "avoid_relegation";
}

function primarySeasonGoalFromCompetitionGoals(team, goals = {}) {
  const entries = competitionGoalEntriesClient(team);
  const division = String(team?.division || "A").toLowerCase();
  const mainLeague = entries.find((entry) => entry.id === `brasileirao-${division}`) || entries[0];
  return goals?.[mainLeague?.id] || defaultSeasonGoalClient(team);
}

const clientNortheastUfs = new Set(["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"]);
const clientCopaVerdeUfs = new Set(["AC", "AM", "AP", "DF", "ES", "GO", "MT", "MS", "PA", "RO", "RR", "TO"]);

const clientStateNames = {
  AC: "Acreano",
  AL: "Alagoano",
  AM: "Amazonense",
  AP: "Amapaense",
  BA: "Baiano",
  CE: "Cearense",
  DF: "Candango",
  ES: "Capixaba",
  GO: "Goiano",
  MA: "Maranhense",
  MG: "Mineiro",
  MS: "Sul-Mato-Grossense",
  MT: "Mato-Grossense",
  PA: "Paraense",
  PB: "Paraibano",
  PE: "Pernambucano",
  PI: "Piauiense",
  PR: "Paranaense",
  RJ: "Carioca",
  RN: "Potiguar",
  RO: "Rondoniense",
  RR: "Roraimense",
  RS: "Gaucho",
  SC: "Catarinense",
  SE: "Sergipano",
  SP: "Paulistao",
  TO: "Tocantinense"
};

function competitionGoalEntriesClient(team) {
  if (!team) {
    return [];
  }
  const division = String(team.division || "A").toUpperCase();
  const uf = String(team.uf || "").toUpperCase();
  const entries = [];
  const pushEntry = (entry) => {
    if (!entry?.id || entries.some((item) => item.id === entry.id)) {
      return;
    }
    entries.push(entry);
  };
  pushEntry(
    {
      id: `brasileirao-${division.toLowerCase()}`,
      name: `Brasileirao Serie ${division}`,
      type: "league"
    }
  );
  pushEntry(
    {
      id: "copa-brasil",
      name: "Copa do Brasil",
      type: "cup"
    }
  );
  if (uf) {
    pushEntry({
      id: `estadual-${uf.toLowerCase()}-a`,
      name: `${clientStateNames[uf] || `Estadual ${uf}`} Serie A`,
      type: "state"
    });
  }
  if (clientNortheastUfs.has(uf)) {
    pushEntry({ id: "copa-nordeste", name: "Copa do Nordeste", type: "cup" });
  }
  if (clientCopaVerdeUfs.has(uf)) {
    pushEntry({ id: "copa-verde", name: "Copa Verde", type: "cup" });
  }
  const strength = Number(team.strength || 0);
  if (division === "A" && strength >= 21) {
    pushEntry({ id: "supercopa-brasil", name: "Supercopa do Brasil", type: "cup" });
  }
  (state.competitions || []).forEach((competition) => {
    const competitionId = String(competition.id || "");
    if (!competitionId) {
      return;
    }
    const teamIds = new Set([
      ...(Array.isArray(competition.teamIds) ? competition.teamIds : []),
      ...(Array.isArray(competition.groups) ? competition.groups.flatMap((group) => group.teamIds || []) : [])
    ]);
    const ownLeague = competitionId === `brasileirao-${division.toLowerCase()}`;
    if (!ownLeague && !teamIds.has(team.id)) {
      return;
    }
    pushEntry({
      id: competitionId,
      name: competition.name || competition.shortName || competitionId,
      type: competition.familyId === "estaduais"
        ? "state"
        : competition.type === "league" || competition.type === "mixed" || competition.type === "group-knockout" && competitionId.startsWith("brasileirao-")
          ? "league"
          : "cup"
    });
  });
  return entries;
}

function defaultCompetitionGoalClient(team, entry) {
  const division = String(team?.division || "A").toUpperCase();
  const strength = Number(team?.strength || 0);
  if (entry?.id === "supercopa-brasil") return "champion";
  if (entry?.type === "cup") {
    if (strength >= 22) return "title_fight";
    if (strength >= 17) return "top_half";
    return "survive";
  }
  if (entry?.type === "state") {
    if (strength >= 21 || ["A", "B"].includes(division) && strength >= 18) return "title_fight";
    if (strength >= 11) return "top_half";
    return "survive";
  }
  return defaultSeasonGoalClient(team);
}

function normalizeCompetitionGoalsClient(team, goals = {}) {
  const entries = competitionGoalEntriesClient(team);
  const normalized = {};
  const allowed = new Set(["champion", "title_fight", "top_half", "avoid_relegation", "survive"]);
  for (const entry of entries) {
    const value = String(goals?.[entry.id] || "").trim();
    normalized[entry.id] = allowed.has(value) ? value : defaultCompetitionGoalClient(team, entry);
  }
  return normalized;
}

function competitionGoalsForm(team, goals) {
  const entries = competitionGoalEntriesClient(team);
  if (!entries.length) {
    return "";
  }
  return `
    <section class="setup-competition-goals" aria-label="Metas por competicao">
      <h4>Metas por competicao</h4>
      <p>Quanto mais ousada a promessa, maior a pressao durante a temporada.</p>
      ${entries.map((entry) => `
        <label>
          <span>${escapeHtml(entry.name)}</span>
          <select data-competition-goal="${escapeAttr(entry.id)}">
            ${competitionGoalOptionsClient(entry, goals?.[entry.id] || defaultCompetitionGoalClient(team, entry))}
          </select>
        </label>
      `).join("")}
    </section>
  `;
}

function competitionGoalOptionsClient(entry, current) {
  const labelsByType = entry?.type === "cup" || entry?.type === "state"
    ? {
        champion: "Ser campeao",
        title_fight: "Chegar na decisao",
        top_half: "Boa campanha",
        avoid_relegation: "Cumprir objetivo minimo",
        survive: "Participar sem pressao"
      }
    : {
        champion: "Ser campeao",
        title_fight: "Brigar pelo titulo",
        top_half: "Parte de cima",
        avoid_relegation: "Evitar rebaixamento",
        survive: "Apenas permanecer"
      };
  return Object.entries(labelsByType)
    .map(([id, label]) => `<option value="${id}" ${id === current ? "selected" : ""}>${label}</option>`)
    .join("");
}

function collectCompetitionGoals(form) {
  const goals = {};
  form?.querySelectorAll?.("[data-competition-goal]")?.forEach((select) => {
    goals[select.dataset.competitionGoal] = select.value;
  });
  return goals;
}

function setupDivisionSelect(division, number, selectedId) {
  const teams = (state.availableTeams || []).filter((team) => (team.division || "A") === division);
  const selected = selectedId && teams.some((team) => team.id === selectedId)
    ? selectedId
    : setupDivisionTeams[division] || teams[0]?.id || "";
  return `
    <label class="division-select-row ${selectedId === selected ? "is-active" : ""}">
      <span>${number}a divisao:</span>
      <select data-division-select="${division}">
        ${teams.map((team) => `<option value="${escapeAttr(team.id)}" ${team.id === selected ? "selected" : ""} ${!team.available && team.id !== state.viewer?.teamId ? "disabled" : ""}>${escapeHtml(team.name)}</option>`).join("")}
      </select>
    </label>
  `;
}

function planningSubmitLabel() {
  if (isLocalCareer()) {
    return state?.phase === "halftime" ? "Confirmar intervalo >>" : "Jogar >>";
  }
  if (state?.phase === "halftime") {
    return state?.viewer?.adjustReady ? "Pronto enviado" : "Pronto";
  }
  return state?.viewer?.ready ? "Pronto enviado" : "Pronto";
}

function phaseTimerTotalMs(phase = state?.phase) {
  const settings = state?.settings || {};
  const seconds = phase === "setup"
    ? Number(settings.setupSeconds || 0) + Number(settings.goalSeconds || 0)
    : phase === "planning"
      ? settings.planningSeconds
      : phase === "halftime"
        ? settings.halftimeSeconds
        : phase === "results"
          ? settings.resultsSeconds
          : phase === "market"
            ? settings.marketSeconds
            : 60;
  return Math.max(1, Number(seconds || 60) * 1000);
}

function onlinePhaseStatus() {
  if (!state || isLocalCareer() || !["setup", "planning", "market", "halftime", "results"].includes(state.phase)) {
    return "";
  }

  const managers = visibleManagers();
  const total = managers.length || 1;
  const readyField = state.phase === "halftime"
    ? "adjustReady"
    : state.phase === "results"
      ? "acknowledgedResults"
      : state.phase === "market"
        ? "marketReady"
        : "ready";
  const readyManagers = managers.filter((manager) => (
    state.phase === "setup"
      ? manager.ready && manager.teamId
      : Boolean(manager[readyField])
  ));
  const seconds = Math.max(0, Math.ceil(Number(state.remainingMs || 0) / 1000));
  const totalMs = phaseTimerTotalMs(state.phase);
  const percent = Math.max(0, Math.min(100, Math.round((Number(state.remainingMs || 0) / totalMs) * 100)));
  const titleByPhase = {
    setup: "Escolha de times",
    planning: "Preparacao da rodada",
    market: "Janela de transferencias",
    halftime: "Intervalo",
    results: "Resultados da rodada"
  };
  const textByPhase = {
    setup: "O dono inicia quando todos estiverem prontos. Se o tempo acabar, quem faltar recebe um time automaticamente.",
    planning: "Quando todos clicarem em pronto, a rodada comeca automaticamente. Se o tempo acabar, o jogo completa o que faltar.",
    market: "A janela fecha quando todos ficarem prontos ou quando o tempo acabar. Fora dela, ofertas ficam bloqueadas.",
    halftime: "A partida volta quando todos ficarem prontos ou quando o tempo acabar.",
    results: "Todos veem os resultados e clicam em pronto para seguir."
  };

  return `
    <div class="online-phase-status">
      <div>
        <span>Sala ${escapeHtml(state.code)} - ${escapeHtml(titleByPhase[state.phase] || state.phaseLabel)}</span>
        <strong>${readyManagers.length}/${total} prontos</strong>
      </div>
      <div class="online-phase-clock">
        <span>Tempo</span>
        <strong data-phase-clock>${formatSeconds(seconds)}</strong>
      </div>
      <div class="online-phase-bar"><span data-phase-bar style="width:${percent}%"></span></div>
      <p>${escapeHtml(textByPhase[state.phase] || "")}</p>
      <div class="online-ready-strip">
        ${managers.map((manager) => {
          const ready = state.phase === "setup"
            ? manager.ready && manager.teamId
            : Boolean(manager[readyField]);
          return `<span class="${ready ? "is-ready" : ""}">${escapeHtml(manager.managerName)}${manager.teamName ? ` - ${escapeHtml(manager.teamName)}` : ""}</span>`;
        }).join("")}
      </div>
    </div>
  `;
}

async function openEditor() {
  try {
    document.body.classList.add("is-editor");
    document.body.classList.remove("is-home", "is-career", "is-live-full", "is-setup-only");
    topMenu?.classList.add("is-hidden");
    phaseLabel.textContent = "Editor";
    screenTitle.textContent = "Editor de dados";
    clockValue.textContent = "--:--";
    clockLabel.textContent = "offline";
    startMenu?.classList.add("is-hidden");
    localForm?.classList.add("is-hidden");
    onlinePanel?.classList.add("is-hidden");
    resumePanel?.classList.add("is-hidden");
    homePanel.classList.remove("is-hidden");
    roomSummary.classList.add("is-hidden");
    gameView.innerHTML = `<div class="empty-state"><p>Carregando editor...</p></div>`;
    editorData = await fetchJson("/api/editor");
    editorTeamId = editorTeamId || editorData.teams?.[0]?.id || "";
    editorPlayerId = "";
    renderEditor();
  } catch (error) {
    showError(error.message);
  }
}

function renderEditor() {
  const teamsList = editorData?.teams || [];
  const countries = ["Todos", ...new Set(teamsList.map((team) => team.country || "Brasil").filter(Boolean))];
  const visibleTeams = editorCountryFilter === "Todos"
    ? teamsList
    : teamsList.filter((item) => (item.country || "Brasil") === editorCountryFilter);
  const team = editorTeam() || visibleTeams[0] || teamsList[0] || null;
  if (team && team.id !== editorTeamId) {
    editorTeamId = team.id;
  }
  const player = editorPlayer(team);
  gameView.innerHTML = `
    <section class="editor-window">
      <div class="editor-title">
        <div>
          <h3>Editor</h3>
          <p>Times, jogadores, forcas e escudo simples.</p>
        </div>
        <button class="classic-button" type="button" data-editor-close>X</button>
      </div>
      <div class="editor-layout">
        <aside class="editor-team-list">
          <label>
            Pais
            <select data-editor-country-filter>
              ${countries.map((country) => `<option value="${escapeAttr(country)}" ${country === editorCountryFilter ? "selected" : ""}>${escapeHtml(country)}</option>`).join("")}
            </select>
          </label>
          <div class="editor-team-rows">
            ${visibleTeams.map((item) => `
              <button class="${item.id === team?.id ? "is-selected" : ""}" type="button" data-editor-team="${escapeAttr(item.id)}">
                ${teamMark(item, 22)}
                <span>${escapeHtml(item.shortName || item.name)}</span>
                <small>${escapeHtml(item.country || "Brasil")}</small>
              </button>
            `).join("")}
          </div>
        </aside>
        <form class="editor-form" data-editor-team-form>
          <div class="editor-section-title">${teamMark(team, 44)} <strong>${escapeHtml(team?.name || "Clube")}</strong></div>
          <div class="editor-crest-preview">
            ${teamMark(team, 72)}
            <span>Escudo simples: sigla e cores do clube</span>
          </div>
          <div class="editor-grid">
            ${editorInput("Nome", "name", team?.name || "")}
            ${editorInput("Nome curto", "shortName", team?.shortName || "")}
            ${editorInput("Sigla do escudo", "badgeText", team?.badgeText || teamInitials(team))}
            ${editorInput("Pais", "country", team?.country || "Brasil")}
            ${editorInput("Cidade", "city", team?.city || "")}
            ${editorInput("Estadio", "stadium", team?.stadium || "")}
            ${editorNumber("Capacidade", "capacity", team?.capacity || 10000, 500, 120000)}
            ${editorNumber("Forca", "strength", team?.strength || 12, 1, 30)}
            ${editorInput("Cor 1", "color1", team?.colors?.[0] || "#111111", "color")}
            ${editorInput("Cor 2", "color2", team?.colors?.[1] || "#ffffff", "color")}
          </div>
          <button class="classic-button" type="submit">Salvar time</button>
        </form>
        <section class="editor-players">
          <div class="editor-section-title">
            <strong>Jogadores</strong>
            <small>${(team?.squad || []).filter((item) => item.starter).length}/16 titulares</small>
            <button class="classic-button" type="button" data-editor-new-player>Novo jogador</button>
          </div>
          <div class="editor-player-list">
            ${(team?.squad || []).map((item) => `
              <button class="${item.id === player?.id ? "is-selected" : ""}" type="button" data-editor-player="${escapeAttr(item.id)}">
                <span>${escapeHtml(playerRole(item.position))}</span>
                <strong>${escapeHtml(item.name)}</strong>
                <small>${item.starter ? "Titular " : ""}F:${Number(item.quality || 0)} ${escapeHtml((item.traits || []).join("/"))}</small>
              </button>
            `).join("")}
          </div>
          ${editorPlayerForm(player)}
        </section>
      </div>
    </section>
  `;
  bindEditorEvents();
}

function bindEditorEvents() {
  gameView.querySelector("[data-editor-close]")?.addEventListener("click", renderEmpty);
  gameView.querySelector("[data-editor-country-filter]")?.addEventListener("change", (event) => {
    editorCountryFilter = event.currentTarget.value || "Todos";
    const current = editorTeam();
    if (current && editorCountryFilter !== "Todos" && (current.country || "Brasil") !== editorCountryFilter) {
      editorTeamId = "";
      editorPlayerId = "";
    }
    renderEditor();
  });
  gameView.querySelectorAll("[data-editor-team]").forEach((button) => {
    button.addEventListener("click", () => {
      editorTeamId = button.dataset.editorTeam || "";
      editorPlayerId = "";
      renderEditor();
    });
  });
  gameView.querySelector("[data-editor-new-player]")?.addEventListener("click", () => {
    editorPlayerId = "";
    renderEditor();
  });
  gameView.querySelectorAll("[data-editor-player]").forEach((button) => {
    button.addEventListener("click", () => {
      editorPlayerId = button.dataset.editorPlayer || "";
      renderEditor();
    });
  });
  gameView.querySelector("[data-editor-team-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: form.get("name"),
      shortName: form.get("shortName"),
      badgeText: form.get("badgeText"),
      country: form.get("country"),
      city: form.get("city"),
      stadium: form.get("stadium"),
      capacity: Number(form.get("capacity")),
      strength: Number(form.get("strength")),
      colors: [form.get("color1"), form.get("color2")]
    };
    const data = await api("/api/editor/team", { teamId: editorTeamId, team: payload });
    editorData = { teams: data.teams };
    showNotice("Time salvo no editor.");
    renderEditor();
  });
  gameView.querySelector("[data-editor-player-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      id: form.get("id") || "",
      name: form.get("name"),
      number: Number(form.get("number")),
      position: form.get("position"),
      side: form.get("side"),
      age: Number(form.get("age")),
      quality: Number(form.get("quality")),
      salary: Number(form.get("salary")),
      fitness: Number(form.get("fitness")),
      starter: form.get("starter") === "on",
      traits: [form.get("trait1"), form.get("trait2"), form.get("trait3")],
      market: {
        listed: form.get("listed") === "on",
        star: form.get("star") === "on",
        topWorld: form.get("topWorld") === "on",
        loan: form.get("loan") === "on"
      }
    };
    const data = await api("/api/editor/player", { teamId: editorTeamId, player: payload });
    editorData = { teams: data.teams };
    editorPlayerId = data.player?.id || "";
    showNotice("Jogador salvo no editor.");
    renderEditor();
  });
  gameView.querySelector("[data-editor-delete-player]")?.addEventListener("click", async () => {
    if (!editorPlayerId || !window.confirm("Remover este jogador do elenco?")) {
      return;
    }
    const data = await api("/api/editor/player/delete", { teamId: editorTeamId, playerId: editorPlayerId });
    editorData = { teams: data.teams };
    editorPlayerId = "";
    showNotice("Jogador removido.");
    renderEditor();
  });
}

function editorTeam() {
  return (editorData?.teams || []).find((team) => team.id === editorTeamId) || null;
}

function editorPlayer(team) {
  return (team?.squad || []).find((player) => player.id === editorPlayerId) || null;
}

function editorPlayerForm(player) {
  const current = player || {
    id: "",
    name: "",
    number: 99,
    position: "MC",
    side: "",
    age: 18,
    quality: 55,
    salary: 20,
    fitness: 100,
    morale: 70,
    starter: false,
    traits: ["Pas", "Fis", "Mov"],
    market: {}
  };
  return `
    <form class="editor-player-form" data-editor-player-form>
      <input type="hidden" name="id" value="${escapeAttr(current.id || "")}" />
      <div class="editor-grid">
        ${editorInput("Nome", "name", current.name || "")}
        ${editorNumber("Numero", "number", current.number || 1, 1, 99)}
        <label>Posicao${editorSelect("position", ["GOL", "ZAG", "LD", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA"], current.position || "MC")}</label>
        <label>Lado${editorSelect("side", ["", "E", "D"], current.side || "")}</label>
        ${editorNumber("Idade", "age", current.age || 18, 15, 45)}
        ${editorNumber("Forca", "quality", current.quality || 55, 0, 99)}
        ${editorNumber("Salario mil", "salary", current.salary || 20, 0, 1000)}
        ${editorNumber("Energia", "fitness", current.fitness || 100, 1, 100)}
        <label>Caracteristica 1${editorSelect("trait1", editorTraits(), current.traits?.[0] || "Pas")}</label>
        <label>Caracteristica 2${editorSelect("trait2", editorTraits(), current.traits?.[1] || "Fis")}</label>
        <label>Caracteristica 3${editorSelect("trait3", editorTraits(), current.traits?.[2] || "Mov")}</label>
      </div>
      <div class="editor-flags">
        ${editorCheck("Titular", "starter", current.starter)}
        ${editorCheck("A venda", "listed", current.market?.listed)}
        ${editorCheck("Estrela", "star", current.market?.star)}
        ${editorCheck("Top mundial", "topWorld", current.market?.topWorld)}
        ${editorCheck("Emprestimo", "loan", current.market?.loan)}
      </div>
      <div class="button-row">
        <button class="classic-button" type="submit">Salvar jogador</button>
        <button class="ghost-button" type="button" data-editor-delete-player ${current.id ? "" : "disabled"}>Excluir</button>
      </div>
    </form>
  `;
}

function editorInput(label, name, value, type = "text") {
  return `<label>${escapeHtml(label)}<input type="${escapeAttr(type)}" name="${escapeAttr(name)}" value="${escapeAttr(value)}" /></label>`;
}

function editorNumber(label, name, value, min, max, step = "1") {
  return `<label>${escapeHtml(label)}<input type="number" name="${escapeAttr(name)}" value="${escapeAttr(value)}" min="${min}" max="${max}" step="${escapeAttr(step)}" /></label>`;
}

function editorSelect(name, options, value) {
  return `<select name="${escapeAttr(name)}">${options.map((option) => `<option value="${escapeAttr(option)}" ${String(option) === String(value) ? "selected" : ""}>${escapeHtml(option || "Qualquer")}</option>`).join("")}</select>`;
}

function editorCheck(label, name, checked) {
  return `<label class="inline-check"><input type="checkbox" name="${escapeAttr(name)}" ${checked ? "checked" : ""} /> ${escapeHtml(label)}</label>`;
}

function editorTraits() {
  return ["Ref", "Col", "Sai", "Pen", "Des", "Mar", "Cab", "For", "Vel", "Cru", "Fis", "Pas", "Vis", "Fin", "Rit", "Arm", "Dri", "Mov", "Tec"];
}

function renderPlanning() {
  if (!viewerTeam()) {
    localScreen = "jobs";
    renderAgendaScreen("jobs");
    return;
  }

  if (isLocalCareer() && localScreen !== "lineup") {
    renderTeamDashboard();
    return;
  }

  renderClassicLineup();
}

function renderTeamDashboard() {
  const team = viewerTeam();
  if (!team) {
    renderSetup();
    return;
  }

  const fixture = state.currentFixture;
  const match = userMatch(fixture);
  const opponent = opponentForMatch(match);
  gameView.innerHTML = `
    <section class="classic-team-screen">
      <div class="roster-sheet">
        ${rosterTable(team)}
      </div>
      <div class="team-news">
        <h3>Proximo Jogo - ${match?.homeTeamId === team.id ? "Casa" : "Fora"}</h3>
        <div class="next-match-card">
          ${teamMark(opponent, 52)}
          <div>
            <strong>${escapeHtml(opponent?.name || "A definir")}</strong>
            <span>${escapeHtml(matchCompetitionLine(fixture, match))}</span>
          </div>
        </div>
      </div>
    </section>
  `;

}

function renderClassicLineup() {
  const team = viewerTeam();
  if (!team) {
    renderSetup();
    return;
  }

  const slots = lineupSlots(team);
  const selected = new Set(slots.filter(Boolean));
  const reserves = team.squad.filter((player) => !selected.has(player.id));
  const benchPlayers = orderedBenchPlayers(team, reserves);
  const inMatchEdit = state.phase === "live" || state.phase === "halftime";
  const relatedBench = new Set(inMatchEdit ? (state.viewer?.matchBench || []) : []);
  const availablePlayers = inMatchEdit
    ? team.squad.filter((player) => selected.has(player.id) || relatedBench.has(player.id))
    : team.squad;
  const formation = lineupFormation(team);
  const pendingPlan = lineupPlanByTeam[team.id] || state.viewer?.halftimePlan || state.viewer?.plan || {};
  const selectedPenaltyTakerId = lineupPenaltyTakerByTeam[team.id] || state.viewer?.penaltyTakerId || "";
  const match = userMatch(state.currentFixture);
  const opponent = opponentForMatch(match);

  gameView.innerHTML = `
    <form class="classic-lineup-screen" id="planForm">
      <div class="lineup-left-table">
        ${rosterTable(team, 18)}
      </div>
      <div class="pitch-panel">
        <div class="pitch" data-pitch>
          ${pitchSlots(slots, team, formation)}
        </div>
        <label class="default-check">
          <input type="checkbox" checked />
          escalacao padrao
        </label>
        <div class="match-context">
          ${teamMark(opponent, 40)}
          <span>Adversario:<strong>${escapeHtml(opponent?.shortName || opponent?.name || "A definir")}</strong></span>
          <span>Condicao do gramado:<strong>Boa</strong></span>
          ${teamMark(team, 34)}
        </div>
        ${onlinePhaseStatus()}
      </div>
      <div class="lineup-right-panel">
        <div class="bench-area">
          <h3>Banco de reservas</h3>
          <div class="shirt-row">${benchPlayers.map((player) => playerDragCard(player, "reserve")).join("")}</div>
        </div>
        <fieldset class="available-area lineup-field">
          <legend>Jogadores disponiveis</legend>
          <div class="available-grid">
            ${availablePlayers.map((player) => playerDragCard(player, selected.has(player.id) ? "selected" : "available")).join("")}
          </div>
          <div class="lineup-count"><span data-lineup-count>${selected.size}</span>/11 titulares</div>
        </fieldset>
        <div class="tactics-strip">
          ${classicSelect("formation", "Formacao", labels.formation, formation)}
          ${classicSelect("style", "Estilo de jogo", labels.style, pendingPlan.style || "possession")}
          ${classicSelect("focus", "Marcacao", labels.focus, pendingPlan.focus || "balance")}
          ${penaltyTakerSelect(team, slots, selectedPenaltyTakerId)}
          <label>
            Intensidade
            <input type="range" name="intensity" min="1" max="5" step="1" value="${Number(pendingPlan.intensity || 3)}" />
          </label>
          <button class="classic-button" type="button" data-open-saved-tactics>taticas salvas</button>
          <button class="classic-button" type="button" data-open-team>&lt;&lt; Voltar ao time</button>
          <button class="classic-button" type="submit">${planningSubmitLabel()}</button>
        </div>
      </div>
    </form>
  `;

  bindLineupDrag(gameView, team);
  gameView.querySelector("[data-open-team]")?.addEventListener("click", () => {
    localScreen = "team";
    render();
  });
  gameView.querySelector("[data-open-saved-tactics]")?.addEventListener("click", () => openSavedTacticsDialog(team));
  gameView.querySelector("[name='formation']")?.addEventListener("change", (event) => {
    lineupPlanByTeam[team.id] = {
      ...currentLineupPlanFromForm(team),
      formation: event.currentTarget.value
    };
    clearLineupEmptySlots(team.id);
    lineupFormationByTeam[team.id] = event.currentTarget.value;
    lineupSlotsByTeam[team.id] = preferredLineup(team, event.currentTarget.value);
    resetLineupPositions(team, lineupSlotsByTeam[team.id], event.currentTarget.value);
    renderClassicLineup();
  });
  ["style", "focus", "intensity"].forEach((name) => {
    gameView.querySelector(`[name='${name}']`)?.addEventListener("change", () => {
      lineupPlanByTeam[team.id] = currentLineupPlanFromForm(team);
    });
  });
  gameView.querySelector("[name='penaltyTakerId']")?.addEventListener("change", (event) => {
    lineupPenaltyTakerByTeam[team.id] = event.currentTarget.value;
  });
  gameView.querySelector("#planForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const lineup = lineupSlots(team).filter(Boolean);
    if (lineup.length < 11) {
      showError("Complete os 11 titulares antes de jogar.");
      return;
    }
    const starters = lineup.map((id) => team.squad.find((player) => player.id === id)).filter(Boolean);
    if (starters.filter((player) => player.position === "GOL").length !== 1) {
      showError("Escolha exatamente 1 goleiro titular.");
      return;
    }
    await postAction(state.phase === "halftime" ? "halftime" : "plan", {
      lineup,
      lineupPositions: currentLineupPositions(team, lineup, form.get("formation")),
      plan: {
        formation: form.get("formation"),
        style: form.get("style"),
        focus: form.get("focus"),
        intensity: Number(form.get("intensity"))
      },
      penaltyTakerId: form.get("penaltyTakerId")
    });
  });
}

function orderedBenchPlayers(team, reserves = []) {
  const preferredIds = Array.isArray(lineupBenchByTeam[team?.id]) ? lineupBenchByTeam[team.id] : [];
  if (!preferredIds.length) {
    return reserves.slice(0, 11);
  }
  const byId = new Map(reserves.map((player) => [player.id, player]));
  const seen = new Set();
  const ordered = [];
  for (const id of preferredIds) {
    const player = byId.get(id);
    if (player && !seen.has(player.id)) {
      seen.add(player.id);
      ordered.push(player);
    }
  }
  for (const player of reserves) {
    if (!seen.has(player.id)) {
      seen.add(player.id);
      ordered.push(player);
    }
  }
  return ordered.slice(0, 11);
}

function currentLineupPlanFromForm(team) {
  const form = gameView.querySelector("#planForm");
  if (!form) {
    return lineupPlanByTeam[team?.id] || {};
  }
  const data = new FormData(form);
  return {
    formation: data.get("formation") || lineupFormation(team),
    style: data.get("style") || "possession",
    focus: data.get("focus") || "balance",
    intensity: Number(data.get("intensity") || 3)
  };
}

function openSavedTacticsDialog(team) {
  gameView.querySelector("[data-saved-tactics-modal]")?.remove();
  gameView.insertAdjacentHTML("beforeend", savedTacticsDialog(team));
  const modal = gameView.querySelector("[data-saved-tactics-modal]");
  bindSavedTacticsDialog(modal, team);
}

function savedTacticsDialog(team) {
  const tactics = savedTacticsForTeam(team.id);
  const options = tactics.length
    ? tactics.map((tactic) => `
        <option value="${escapeAttr(tactic.id)}">
          ${escapeHtml(tactic.name)} (${escapeHtml(tacticFormationLabel(tactic.formation))})
        </option>
      `).join("")
    : `<option value="">Nenhuma tatica salva</option>`;
  return `
    <div class="saved-tactics-stage" data-saved-tactics-modal>
      <section class="saved-tactics-dialog">
        <div class="saved-tactics-title">
          <strong>Taticas salvas</strong>
          <button class="window-close" type="button" data-close-saved-tactics>X</button>
        </div>
        <div class="saved-tactics-body">
          <label>
            <span>Taticas salvas:</span>
            <select data-saved-tactics-select ${tactics.length ? "" : "disabled"}>
              ${options}
            </select>
          </label>
          <div class="saved-tactics-actions">
            <button class="classic-button" type="button" data-load-saved-tactic ${tactics.length ? "" : "disabled"}>Carregar</button>
            <button class="classic-button" type="button" data-delete-saved-tactic ${tactics.length ? "" : "disabled"}>Apagar</button>
          </div>
          <div class="saved-tactics-separator"></div>
          <label>
            <span>Nome:</span>
            <input type="text" data-saved-tactic-name maxlength="32" placeholder="Nome da tatica" />
          </label>
          <button class="classic-button save-current-tactic" type="button" data-save-current-tactic>salvar</button>
        </div>
      </section>
    </div>
  `;
}

function bindSavedTacticsDialog(modal, team) {
  if (!modal) {
    return;
  }
  const close = () => modal.remove();
  modal.querySelector("[data-close-saved-tactics]")?.addEventListener("click", close);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      close();
    }
  });
  modal.querySelector("[data-save-current-tactic]")?.addEventListener("click", () => {
    const input = modal.querySelector("[data-saved-tactic-name]");
    const name = input?.value.trim();
    if (!name) {
      showError("Digite um nome para salvar a tatica.");
      return;
    }
    const list = savedTacticsForTeam(team.id);
    const existingIndex = list.findIndex((tactic) => tactic.name.toLowerCase() === name.toLowerCase());
    const existing = existingIndex >= 0 ? list[existingIndex] : null;
    const tactic = buildCurrentSavedTactic(team, name, existing?.id);
    if (existingIndex >= 0) {
      list[existingIndex] = tactic;
    } else {
      list.push(tactic);
    }
    persistSavedTactics();
    showNotice(`Tatica "${name}" salva.`);
    openSavedTacticsDialog(team);
  });
  modal.querySelector("[data-load-saved-tactic]")?.addEventListener("click", () => {
    const tactic = selectedSavedTactic(team, modal);
    if (!tactic) {
      showError("Escolha uma tatica salva para carregar.");
      return;
    }
    applySavedTactic(team, tactic);
    close();
    showNotice(`Tatica "${tactic.name}" carregada.`);
    renderClassicLineup();
  });
  modal.querySelector("[data-delete-saved-tactic]")?.addEventListener("click", () => {
    const tactic = selectedSavedTactic(team, modal);
    if (!tactic) {
      showError("Escolha uma tatica salva para apagar.");
      return;
    }
    savedTacticsByTeam[team.id] = savedTacticsForTeam(team.id).filter((item) => item.id !== tactic.id);
    persistSavedTactics();
    showNotice(`Tatica "${tactic.name}" apagada.`);
    openSavedTacticsDialog(team);
  });
}

function selectedSavedTactic(team, modal) {
  const selectedId = modal.querySelector("[data-saved-tactics-select]")?.value;
  return savedTacticsForTeam(team.id).find((tactic) => tactic.id === selectedId) || null;
}

function savedTacticsForTeam(teamId) {
  if (!Array.isArray(savedTacticsByTeam[teamId])) {
    savedTacticsByTeam[teamId] = [];
  }
  return savedTacticsByTeam[teamId];
}

function buildCurrentSavedTactic(team, name, existingId = "") {
  const form = gameView.querySelector("#planForm");
  const data = form ? new FormData(form) : new FormData();
  const formation = data.get("formation") || lineupFormation(team);
  const lineup = lineupSlots(team).filter(Boolean);
  const selected = new Set(lineup);
  const reserves = team.squad.filter((player) => !selected.has(player.id));
  const positions = currentLineupPositions(team, lineup, formation);
  return {
    id: existingId || `tatica-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    formation,
    style: data.get("style") || "possession",
    focus: data.get("focus") || "balance",
    intensity: Number(data.get("intensity") || 3),
    penaltyTakerId: data.get("penaltyTakerId") || "",
    lineup,
    bench: orderedBenchPlayers(team, reserves).map((player) => player.id),
    positions: Object.fromEntries(Object.entries(positions).map(([playerId, point]) => [
      playerId,
      { x: point.x, y: point.y }
    ])),
    savedAt: Date.now()
  };
}

function applySavedTactic(team, tactic) {
  const validIds = new Set(team.squad.filter(clientPlayerAvailable).map((player) => player.id));
  const formation = tactic.formation || "433";
  const next = [];
  for (const id of Array.isArray(tactic.lineup) ? tactic.lineup : []) {
    if (validIds.has(id) && !next.includes(id)) {
      next.push(id);
    }
  }
  for (const id of preferredLineup(team, formation, next)) {
    if (next.length >= 11) {
      break;
    }
    if (validIds.has(id) && !next.includes(id)) {
      next.push(id);
    }
  }
  while (next.length < 11) {
    next.push(null);
  }

  clearLineupEmptySlots(team.id);
  lineupFormationByTeam[team.id] = formation;
  lineupSlotsByTeam[team.id] = next.slice(0, 11);
  lineupPlanByTeam[team.id] = {
    formation,
    style: tactic.style || "possession",
    focus: tactic.focus || "balance",
    intensity: Number(tactic.intensity || 3)
  };
  const starterIds = new Set(lineupSlotsByTeam[team.id].filter(Boolean));
  lineupBenchByTeam[team.id] = [...new Set(Array.isArray(tactic.bench) ? tactic.bench : [])]
    .filter((id) => validIds.has(id) && !starterIds.has(id))
    .slice(0, 11);
  lineupPenaltyTakerByTeam[team.id] = tactic.penaltyTakerId || "";
  const savedPositions = normalizeClientLineupPositions(tactic.positions);
  const nextPositions = {};
  for (const playerId of starterIds) {
    const player = team.squad.find((item) => item.id === playerId);
    const point = savedPositions[playerId];
    if (point) {
      nextPositions[playerId] = normalizePitchPosition(player, point.x, point.y);
    }
  }
  lineupPositionsByTeam[team.id] = nextPositions;
  currentLineupPositions(team, lineupSlotsByTeam[team.id], formation);
}

function tacticFormationLabel(formation) {
  return labels.formation[formation] || formation || "sem formacao";
}

function penaltyTakerSelect(team, slots, selectedPenaltyId = "") {
  const starters = slots
    .map((id) => team.squad.find((player) => player.id === id))
    .filter(Boolean);
  const hasSelected = selectedPenaltyId && starters.some((player) => player.id === selectedPenaltyId);
  const defaultId = hasSelected ? selectedPenaltyId : state.viewer?.penaltyTakerId || starters
    .filter((player) => ["ATA", "PD", "PE", "MEI", "MC"].includes(player.position))
    .sort((a, b) => b.quality - a.quality)[0]?.id || starters[0]?.id || "";
  return `
    <label>
      Penalti
      <select name="penaltyTakerId">
        ${starters.map((player) => `<option value="${escapeAttr(player.id)}" ${player.id === defaultId ? "selected" : ""}>${escapeHtml(player.name)}</option>`).join("")}
      </select>
    </label>
  `;
}

function renderAgendaScreen(screen) {
  switch (screen) {
    case "calendar":
      renderTeamCalendar();
      return;
    case "friendlies":
      renderFriendlies();
      return;
    case "jobs":
      renderJobsCenter();
      return;
    case "tabelas":
      renderTablesWindow();
      return;
    case "estadio":
      renderStadiumWindow();
      return;
    case "juniores":
      renderYouthWindow();
      return;
    case "procura":
      renderSearchWindow();
      return;
    case "tecnicos":
      renderCoachesWindow();
      return;
    case "historia":
      renderHistoryWindow();
      return;
    case "opcoes":
      renderOptionsWindow();
      return;
    default:
      renderTeamDashboard();
  }
}

function renderTeamCalendar() {
  const team = viewerTeam() || rememberedTeam();
  const schedule = state.schedule || [];
  gameView.innerHTML = `
    <section class="agenda-window calendar-window">
      <div class="window-title">
        <h3>${teamMark(team, 22)} Calendario - ${escapeHtml(team?.shortName || team?.name || "Sem clube")}</h3>
        <select><option>Todas as competicoes</option></select>
        <button class="classic-button" type="button" data-open-team>X</button>
      </div>
      <div class="calendar-table-wrap">
        <table class="calendar-table">
          <thead>
            <tr>
              <th>Data</th>
              <th></th>
              <th></th>
              <th>Competicao</th>
              <th>Publico</th>
              <th>Renda</th>
            </tr>
          </thead>
          <tbody>
            ${schedule.map(calendarRow).join("") || `<tr><td colspan="6">Calendario ainda nao gerado.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>
  `;

  gameView.querySelector("[data-open-team]")?.addEventListener("click", () => {
    localScreen = "team";
    render();
  });
}

function renderFriendlies() {
  const team = viewerTeam() || rememberedTeam();
  const opponents = (state.availableTeams || []).filter((item) => item.id !== team?.id).slice(0, 18);
  if (!opponents.some((item) => item.id === selectedFriendlyTeamId)) {
    selectedFriendlyTeamId = opponents[0]?.id || "";
  }
  const selected = teamByIdClient(selectedFriendlyTeamId);
  const nextOpenDate = (state.schedule || []).find((item) => item.score === "x")?.date || new Date().toISOString();

  gameView.innerHTML = `
    <section class="classic-dialog-stage">
      <div class="classic-dialog friendly-dialog">
        <div class="classic-dialog-title">
          <h3>${teamMark(team, 18)} ${escapeHtml(team?.shortName || team?.name || "Clube")} - marcar amistoso</h3>
          <button class="classic-button" type="button" data-open-team>X</button>
        </div>
        <div class="friendly-form">
          <label>
            Escolha uma data disponivel:
            <select>
              <option>${formatDate(nextOpenDate)}</option>
              <option>${formatDate(addDays(nextOpenDate, 3))}</option>
              <option>${formatDate(addDays(nextOpenDate, 10))}</option>
            </select>
          </label>
          <label>
            Escolha um adversario:
            <div class="tree-box">
              <strong>Times</strong>
              <button type="button" class="tree-node" data-friendly-root>Brasil</button>
              ${opponents.map((opponent) => `
                <button type="button" class="tree-node team-node ${opponent.id === selectedFriendlyTeamId ? "is-selected" : ""}" data-friendly-team="${escapeAttr(opponent.id)}">
                  ${teamMark(opponent, 16)} ${escapeHtml(opponent.name)}
                </button>
              `).join("")}
            </div>
          </label>
          <div class="selected-line">
            Time selecionado: ${selected ? `${teamMark(selected, 20)} <strong>${escapeHtml(selected.name)}</strong>` : "<strong>Nenhum</strong>"}
          </div>
          <label>
            Local do jogo:
            <select><option>Fora</option><option>Casa</option><option>Neutro</option></select>
          </label>
          <button class="classic-button propose-friendly" type="button" data-propose-friendly>Propor amistoso</button>
        </div>
      </div>
    </section>
  `;
  gameView.querySelectorAll("[data-friendly-team]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedFriendlyTeamId = button.dataset.friendlyTeam;
      renderFriendlies();
    });
  });
  gameView.querySelector("[data-friendly-root]")?.addEventListener("click", () => {
    showNotice("Lista de clubes brasileiros aberta.");
  });
  gameView.querySelector("[data-propose-friendly]")?.addEventListener("click", () => {
    showNotice(selected ? `Amistoso proposto contra ${selected.name}.` : "Escolha um adversario para propor o amistoso.");
  });
  gameView.querySelector("[data-open-team]")?.addEventListener("click", () => {
    localScreen = "team";
    render();
  });
}

function renderJobsCenter() {
  const offers = state.jobOffers || [];
  const selected = offers.find((offer) => offer.teamId === selectedJobTeamId) || offers[0] || null;
  selectedJobTeamId = selected?.teamId || "";
  const selectedJobTeam = teamByIdClient(selectedJobTeamId);
  const selectedJobCompetitionGoalSet = normalizeCompetitionGoalsClient(
    selectedJobTeam,
    selectedJobCompetitionGoals[selectedJobTeamId] || {}
  );
  const unemployed = !state.viewer?.teamId;
  const waitingOffer = unemployed && !offers.length && Number(state.viewer?.nextOfferRound || 0) > Number(state.currentRound || 0);

  gameView.innerHTML = `
    <section class="jobs-window">
      <div class="jobs-title">
        <div>
          <h3>Central de Empregos</h3>
          <p>${waitingOffer ? "Voce esta aguardando contatos de clubes. As propostas chegam por email." : unemployed ? "Voce esta sem clube e pode assumir uma vaga disponivel." : "Clubes interessados no seu trabalho aparecem nesta lista."}</p>
        </div>
        <button class="classic-button" type="button" data-open-team>X</button>
      </div>
      <div class="jobs-layout">
        <div class="jobs-list">
          <div class="jobs-tabs"><strong>Times</strong><span>Selecoes</span></div>
          <div class="jobs-rows">
            ${offers.map((offer, index) => jobOfferRow(offer, index, selected?.teamId)).join("") || `<div class="job-row empty">${waitingOffer ? "Nenhum email de proposta chegou ainda. Continue as rodadas." : "Nenhuma proposta no momento"}</div>`}
          </div>
        </div>
        <aside class="job-details">
          <div class="job-icons">
            <span></span><span></span><span></span>
          </div>
          <div class="job-selected">
            ${selected ? teamMark(teamByIdClient(selected.teamId), 26) : ""}
            <strong>${escapeHtml(selected?.teamName || "Sem proposta")}</strong>
            ${selected ? `<p>${escapeHtml(selected.reason)}${selected.currentManagerIsHuman ? ` - tecnico atual: ${escapeHtml(selected.currentManagerName)}` : ""}</p>` : ""}
          </div>
          ${selected ? `
            ${competitionGoalsForm(selectedJobTeam, selectedJobCompetitionGoalSet)}
          ` : ""}
          <button class="classic-button assume-button" type="button" data-assume-job ${selected ? "" : "disabled"}>Assumir time</button>
        </aside>
      </div>
    </section>
  `;

  gameView.querySelectorAll("[data-job-team]").forEach((row) => {
    row.addEventListener("click", () => {
      selectedJobTeamId = row.dataset.jobTeam;
      renderJobsCenter();
    });
  });
  gameView.querySelector("[data-open-team]")?.addEventListener("click", () => {
    localScreen = "team";
    render();
  });
  gameView.querySelectorAll("[data-competition-goal]").forEach((select) => {
    select.addEventListener("change", () => {
      selectedJobCompetitionGoals[selectedJobTeamId] = collectCompetitionGoals(gameView.querySelector(".job-details"));
    });
  });
  gameView.querySelector("[data-assume-job]")?.addEventListener("click", async () => {
    if (!selectedJobTeamId) {
      return;
    }
    localScreen = "team";
    const selectedJobTeamForGoals = teamByIdClient(selectedJobTeamId);
    const competitionGoals = selectedJobCompetitionGoals[selectedJobTeamId] || collectCompetitionGoals(gameView.querySelector(".job-details"));
    await postAction("job", {
      teamId: selectedJobTeamId,
      seasonGoal: primarySeasonGoalFromCompetitionGoals(selectedJobTeamForGoals, competitionGoals),
      competitionGoals
    });
  });
}

function renderTablesWindow() {
  const competitions = competitionOptions();
  const families = competitionFamilies(competitions);
  if (!families.some((family) => family.id === selectedCompetitionFamilyId)) {
    selectedCompetitionFamilyId = families[0]?.id || "brasileirao";
  }
  const visibleCompetitions = competitionsForSelectedFamily(competitions, selectedCompetitionFamilyId);
  const defaultCompetitionId = `brasileirao-${String(state.viewerDivision || "A").toLowerCase()}`;
  if (!selectedCompetitionId || !visibleCompetitions.some((competition) => competition.id === selectedCompetitionId)) {
    selectedCompetitionId = visibleCompetitions.some((competition) => competition.id === defaultCompetitionId)
      ? defaultCompetitionId
      : visibleCompetitions[0]?.id || "";
  }
  const selected = visibleCompetitions.find((competition) => competition.id === selectedCompetitionId) || visibleCompetitions[0] || null;

  gameView.innerHTML = `
    <section class="agenda-window classic-table-window">
      <div class="window-title league-window-title">
        <h3>Ligas</h3>
        <select data-competition-family aria-label="Ligas">
          ${families.map((family) => `<option value="${escapeAttr(family.id)}" ${family.id === selectedCompetitionFamilyId ? "selected" : ""}>${escapeHtml(family.name)}</option>`).join("")}
        </select>
        <button class="classic-button" type="button" data-open-team>X</button>
      </div>
      <div class="table-dialog league-browser">
        <div class="league-tabs">
          ${visibleCompetitions.map((competition) => `
            <button class="league-tab ${competition.id === selected?.id ? "is-selected" : ""}" type="button" data-competition-id="${escapeAttr(competition.id)}">
              ${escapeHtml(competition.shortName || competition.name)}
            </button>
          `).join("")}
        </div>
        <div class="league-panel">
          ${selected ? competitionClassificationView(selected) : `<div class="empty-state"><p>Nenhuma liga disponivel.</p></div>`}
        </div>
      </div>
    </section>
  `;
  gameView.querySelector("[data-competition-family]")?.addEventListener("change", (event) => {
    selectedCompetitionFamilyId = event.currentTarget.value;
    selectedCompetitionId = "";
    renderTablesWindow();
  });
  gameView.querySelectorAll("[data-competition-id]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedCompetitionId = button.dataset.competitionId || "";
      renderTablesWindow();
    });
  });
  bindCloseToTeam();
}

function competitionFamilies(competitions = []) {
  const families = new Map();
  competitions.forEach((competition) => {
    const id = competition.familyId || competition.id;
    if (!families.has(id)) {
      families.set(id, {
        id,
        name: competition.familyName || competition.name
      });
    }
  });
  return [...families.values()];
}

function competitionsForSelectedFamily(competitions = [], familyId = "brasileirao") {
  const list = competitions.filter((competition) => competition.familyId === familyId);
  if (familyId !== "estaduais") {
    return list;
  }
  return groupStateCompetitions(list);
}

function groupStateCompetitions(competitions = []) {
  const groups = new Map();
  for (const competition of competitions) {
    const match = String(competition.id || "").match(/^estadual-([a-z]{2})-([ab])$/i);
    const baseId = match ? `estadual-${match[1].toLowerCase()}` : competition.id;
    const level = match ? match[2].toUpperCase() : "";
    const baseName = stateCompetitionBaseName(competition, level);
    if (!groups.has(baseId)) {
      groups.set(baseId, {
        ...competition,
        id: baseId,
        name: baseName,
        shortName: baseName,
        type: "state-group",
        standingsKey: "",
        series: [],
        teamIds: []
      });
    }
    const grouped = groups.get(baseId);
    grouped.series.push({
      ...competition,
      stateLevel: level || competition.stateLevel || ""
    });
    grouped.teamIds.push(...(competition.teamIds || []));
  }
  return [...groups.values()]
    .map((competition) => ({
      ...competition,
      teamIds: [...new Set(competition.teamIds)],
      series: competition.series.sort((a, b) => stateSeriesOrder(a) - stateSeriesOrder(b) || a.name.localeCompare(b.name))
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function stateCompetitionBaseName(competition, level = "") {
  const shortName = competition.shortName || competition.name || "Estadual";
  if (level) {
    return shortName.replace(new RegExp(`\\s+${level}$`, "i"), "").trim() || shortName;
  }
  return shortName
    .replace(/\s+Serie\s+[AB]\d?$/i, "")
    .replace(/\s+Divisao\s+de\s+Acesso$/i, "")
    .replace(/\s+Modulo\s+[I]{1,3}$/i, "")
    .replace(/\s+Serie\s+A2$/i, "")
    .trim() || shortName;
}

function stateSeriesOrder(competition) {
  const level = String(competition.stateLevel || "").toUpperCase();
  if (level === "A") return 1;
  if (level === "B") return 2;
  return 9;
}

function competitionOptions() {
  const source = Array.isArray(state?.competitions) && state.competitions.length
    ? state.competitions
    : fallbackCompetitions();
  return source
    .map(normalizeCompetition)
    .filter((competition) => competition.id)
    .sort((a, b) => competitionOrder(a) - competitionOrder(b) || a.name.localeCompare(b.name));
}

function normalizeCompetition(competition = {}) {
  const standingsKey = competition.standingsKey || competition.division || "";
  const id = competition.id || (standingsKey ? `brasileirao-${String(standingsKey).toLowerCase()}` : "");
  const name = competition.name || (standingsKey ? `Brasileirao Serie ${standingsKey}` : "Competicao");
  return {
    id,
    name,
    shortName: competition.shortName || competition.short || name,
    country: competition.country || "Brasil",
    familyId: competition.familyId || (id.startsWith("brasileirao-") ? "brasileirao" : id),
    familyName: competition.familyName || (id.startsWith("brasileirao-") ? "Brasileirao" : name),
    type: competition.type || "league",
    standingsKey,
    stage: competition.stage || "",
    teamIds: Array.isArray(competition.teamIds) ? competition.teamIds : [],
    groups: Array.isArray(competition.groups) ? competition.groups : [],
    matches: Array.isArray(competition.matches) ? competition.matches : [],
    stages: Array.isArray(competition.stages) ? competition.stages : [],
    regulation: competition.regulation || leagueRegulationForClient(standingsKey)
  };
}

function fallbackCompetitions() {
  const divisions = new Set(["A", "B", "C", "D"]);
  Object.keys(state?.standingsByDivision || {}).forEach((division) => divisions.add(division));
  (state?.availableTeams || []).forEach((team) => divisions.add(team.division || "A"));
  return [...divisions]
    .sort((a, b) => divisionOrderValueClient(a) - divisionOrderValueClient(b))
    .map((division) => ({
      id: `brasileirao-${String(division).toLowerCase()}`,
      name: `Brasileirao Serie ${division}`,
      shortName: `Serie ${division}`,
      country: "Brasil",
      familyId: "brasileirao",
      familyName: "Brasileirao",
      type: "league",
      standingsKey: division,
      regulation: leagueRegulationForClient(division)
    }));
}

function divisionOrderValueClient(division = "A") {
  return { A: 1, B: 2, C: 3, D: 4 }[String(division).toUpperCase()] || 99;
}

function competitionOrder(competition) {
  if (competition.country === "Brasil" && competition.standingsKey) {
    return divisionOrderValueClient(competition.standingsKey);
  }
  return competition.type === "league" ? 100 : competition.type === "group" ? 200 : 300;
}

function leagueRegulationForClient(division = "A") {
  const normalized = String(division || "A").toUpperCase();
  if (normalized === "A") {
    return {
      classificationMode: "league",
      tableType: "points",
      promotionSpots: 0,
      relegationSpots: 4,
      tieBreakers: ["points", "wins", "goalDifference", "goalsFor"],
      continentalZones: true,
      notes: ["Pontos corridos em turno e returno", "4 ultimos caem para a Serie B"]
    };
  }
  if (normalized === "B") {
    return {
      classificationMode: "league",
      tableType: "points",
      promotionSpots: 4,
      relegationSpots: 4,
      tieBreakers: ["points", "wins", "goalDifference", "goalsFor"],
      notes: ["4 primeiros sobem", "4 ultimos caem"]
    };
  }
  if (normalized === "C") {
    return {
      classificationMode: "mixed",
      tableType: "points",
      promotionSpots: 4,
      relegationSpots: 4,
      tieBreakers: ["points", "wins", "goalDifference", "goalsFor"],
      notes: ["Turno unico", "8 melhores vao aos quadrangulares", "4 ultimos caem"]
    };
  }
  if (normalized === "D") {
    return {
      classificationMode: "group-knockout",
      tableType: "points",
      promotionSpots: 4,
      relegationSpots: 0,
      tieBreakers: ["points", "wins", "goalDifference", "goalsFor"],
      notes: ["16 grupos regionais", "4 por grupo avancam", "4 clubes sobem"]
    };
  }
  return {
    classificationMode: "league",
    tableType: "points",
    promotionSpots: 4,
    relegationSpots: 4,
    tieBreakers: ["points", "wins", "goalDifference", "goalsFor"],
    notes: [`4 primeiros sobem para a Serie ${normalized === "B" ? "A" : "B"}`, `4 ultimos caem para a Serie ${normalized === "B" ? "C" : "D"}`]
  };
}

function competitionClassificationView(competition) {
  if (competition.type === "state-group") {
    return stateCompetitionView(competition);
  }

  const mode = competition.regulation?.classificationMode || competition.type || "league";
  const header = `
    <div class="league-heading">
      <div>
        <h4>${escapeHtml(competition.name)}</h4>
        <span>${escapeHtml(competition.country)} - ${escapeHtml(competitionTypeLabel(competition))}</span>
      </div>
      <div class="league-regulation">
        ${regulationBadges(competition).map((badge) => `<span>${escapeHtml(badge)}</span>`).join("")}
      </div>
    </div>
  `;

  if (mode === "knockout" || competition.type === "cup") {
    return `${header}${cupCompetitionView(competition)}`;
  }

  const rows = competitionStandingsRows(competition);
  const grouped = rows.reduce((groups, row) => {
    const key = row.groupId || "";
    if (!key) {
      return groups;
    }
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(row);
    return groups;
  }, new Map());

  if (grouped.size > 1) {
    return `${header}${classificationLegend(competition)}
      <div class="group-standings-grid">
        ${[...grouped.entries()].map(([groupId, groupRows]) => `
          <section class="group-table">
            <h5>${escapeHtml(groupRows[0]?.groupName || `Grupo ${groupId}`)}</h5>
            ${standingsTable(groupRows.sort(sortStandingsRows), competition)}
          </section>
        `).join("")}
      </div>
    `;
  }

  return `${header}${classificationLegend(competition)}${standingsTable(rows, competition)}`;
}

function stateCompetitionView(competition) {
  const series = Array.isArray(competition.series) ? competition.series : [];
  const header = `
    <div class="league-heading">
      <div>
        <h4>${escapeHtml(competition.name)}</h4>
        <span>${escapeHtml(competition.country)} - Estadual</span>
      </div>
      <div class="league-regulation">
        <span>Serie A</span>
        ${series.some((serie) => String(serie.stateLevel || "").toUpperCase() === "B") ? "<span>Serie B</span>" : ""}
      </div>
    </div>
  `;
  if (!series.length) {
    return `${header}<div class="empty-state"><p>Estadual ainda nao configurado.</p></div>`;
  }
  return `
    ${header}
    <div class="state-series-stack">
      ${series.map((serie) => `
        <section class="state-series-block">
          <h5>${escapeHtml(stateSeriesLabel(serie))}</h5>
          ${classificationLegend(serie)}
          ${standingsTable(competitionStandingsRows(serie), serie)}
        </section>
      `).join("")}
    </div>
  `;
}

function stateSeriesLabel(competition) {
  const level = String(competition.stateLevel || "").toUpperCase();
  if (level === "A") {
    return "Serie A";
  }
  if (level === "B") {
    return "Serie B";
  }
  return competition.name || "Serie estadual";
}

function cupCompetitionView(competition) {
  const matches = Array.isArray(competition.matches) ? competition.matches : [];
  if (matches.length) {
    const byStage = matches.reduce((groups, match) => {
      const key = match.stage || "fase";
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(match);
      return groups;
    }, new Map());
    return `
      <div class="cup-bracket-list">
        ${[...byStage.entries()].map(([stage, stageMatches]) => `
          <section class="cup-stage">
            <h5>${escapeHtml(stageMatches[0]?.stageLabel || stage)}</h5>
            ${stageMatches.map((match) => cupTieRow(match)).join("")}
          </section>
        `).join("")}
      </div>
    `;
  }

  const teams = (competition.teamIds || [])
    .map((teamId) => teamByIdClient(teamId))
    .filter(Boolean);
  if (!teams.length) {
    return `<div class="empty-state"><p>Participantes serao definidos pelo calendario da temporada.</p></div>`;
  }
  return `
    <div class="cup-participant-panel">
      <h5>Participantes definidos</h5>
      <div class="cup-participant-grid">
        ${teams.map((team, index) => `
          <div class="cup-participant">
            <span>${index + 1}</span>
            ${teamMark(team, 18)}
            <strong>${escapeHtml(team.shortName || team.name)}</strong>
            <small>Serie ${escapeHtml(team.division || "D")}</small>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function cupTieRow(match) {
  const home = match.homeTeam || teamByIdClient(match.homeTeamId);
  const away = match.awayTeam || teamByIdClient(match.awayTeamId);
  const score = match.played ? `${Number(match.homeGoals || 0)} x ${Number(match.awayGoals || 0)}` : "x";
  return `
    <div class="cup-tie-row">
      <span class="cup-round">${escapeHtml(match.stageLabel || "Fase")}</span>
      <span class="cup-team">${teamMark(home, 18)} ${escapeHtml(home?.shortName || home?.name || "A definir")}</span>
      <strong>${escapeHtml(score)}</strong>
      <span class="cup-team">${teamMark(away, 18)} ${escapeHtml(away?.shortName || away?.name || "A definir")}</span>
    </div>
  `;
}

function competitionTypeLabel(competition) {
  if (competition.type === "cup") {
    return "Copa";
  }
  if (competition.regulation?.classificationMode === "mixed") {
    return "Liga + quadrangulares";
  }
  if (competition.regulation?.classificationMode === "group-knockout") {
    return "Grupos + mata-mata";
  }
  if (competition.regulation?.classificationMode === "group") {
    return "Grupos";
  }
  return "Pontos corridos";
}

function regulationBadges(competition) {
  if (String(competition.standingsKey || "").toUpperCase() === "A") {
    return ["4 Libertadores", "5-6 Pre", "7-12 Sul-Americana", "4 caem"];
  }
  if (String(competition.standingsKey || "").toUpperCase() === "B") {
    return ["4 sobem", "4 caem"];
  }
  if (String(competition.standingsKey || "").toUpperCase() === "C") {
    return ["8 classificam", "4 sobem", "4 caem"];
  }
  if (String(competition.standingsKey || "").toUpperCase() === "D") {
    return ["4 por grupo", "mata-mata", "4 sobem"];
  }
  const regulation = competition.regulation || {};
  const badges = [];
  if (Number(regulation.promotionSpots || 0) > 0) {
    badges.push(`${regulation.promotionSpots} sobem`);
  }
  if (Number(regulation.relegationSpots || 0) > 0) {
    badges.push(`${regulation.relegationSpots} caem`);
  }
  if (Array.isArray(regulation.notes)) {
    badges.push(...regulation.notes.slice(0, 2));
  }
  if (!badges.length) {
    badges.push("Classificacao por pontos");
  }
  return badges;
}

function classificationLegend(competition) {
  if (competition.standingsKey === "A") {
    return `
      <div class="classification-legend">
        <span class="zone-libertadores">Libertadores</span>
        <span class="zone-pre-libertadores">Pre-Libertadores</span>
        <span class="zone-sulamericana">Sul-Americana</span>
        <span class="zone-rebaixamento">Rebaixamento</span>
      </div>
    `;
  }
  if (competition.standingsKey === "B") {
    return `
      <div class="classification-legend">
        <span class="zone-acesso">Acesso</span>
        <span class="zone-rebaixamento">Rebaixamento</span>
      </div>
    `;
  }
  if (competition.standingsKey === "C") {
    return `
      <div class="classification-legend">
        <span class="zone-acesso">Quadrangular</span>
        <span class="zone-rebaixamento">Rebaixamento</span>
      </div>
    `;
  }
  if (competition.standingsKey === "D") {
    return `
      <div class="classification-legend">
        <span class="zone-acesso">Avanca ao mata-mata</span>
      </div>
    `;
  }
  if (Number(competition.regulation?.promotionSpots || 0) || Number(competition.regulation?.relegationSpots || 0)) {
    return `
      <div class="classification-legend">
        ${Number(competition.regulation?.promotionSpots || 0) ? `<span class="zone-acesso">Acesso</span>` : ""}
        ${Number(competition.regulation?.relegationSpots || 0) ? `<span class="zone-rebaixamento">Rebaixamento</span>` : ""}
      </div>
    `;
  }
  return "";
}

function competitionStandingsRows(competition) {
  const byCompetition = state?.standingsByCompetition?.[competition.id];
  if (Array.isArray(byCompetition)) {
    return [...byCompetition].sort(sortStandingsRows);
  }

  const key = competition.standingsKey || competition.division;
  const byDivision = key ? state?.standingsByDivision?.[key] : null;
  if (Array.isArray(byDivision) && byDivision.length) {
    return [...byDivision].sort(sortStandingsRows);
  }

  const managersByTeam = new Map((state?.managers || []).filter((manager) => manager.teamId).map((manager) => [manager.teamId, manager]));
  return (state?.availableTeams || [])
    .filter((team) => !key || (team.division || "A") === key)
    .map((team) => ({
      team,
      manager: managersByTeam.get(team.id) || { coachName: "Tecnico rival", managerName: "Tecnico rival" },
      points: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      form: []
    }))
    .sort(sortStandingsRows);
}

function renderStadiumWindow() {
  const team = viewerTeam() || rememberedTeam() || state.availableTeams?.[0];
  const capacity = Number(team?.capacity || 0);
  const ticket = Number(team?.ticketPrice || Math.max(18, Math.round((team?.financialPower || 5) * 2.5)));
  const maintenance = Math.max(60, Math.round(capacity / 260));
  gameView.innerHTML = `
    <section class="agenda-window stadium-window">
      <div class="window-title">
        <h3>${teamMark(team, 24)} Estadio - ${escapeHtml(team?.stadium || "Estadio")}</h3>
        <select><option>Administracao</option><option>Arquibancadas</option><option>Financas</option></select>
        <button class="classic-button" type="button" data-open-team>X</button>
      </div>
      <div class="stadium-layout">
        <div class="stadium-photo">
          <div class="field-lines"></div>
        </div>
        <div class="classic-panel">
          <h3>Dados do estadio</h3>
          <form class="stadium-form" data-stadium-form>
            <div class="info-grid">
            <span>Clube</span><strong>${escapeHtml(team?.name || "-")}</strong>
            <span>Capacidade</span><strong>${capacity.toLocaleString("pt-BR")}</strong>
            <span>Ingresso medio</span><strong>R$ ${ticket}</strong>
            <span>Custo mensal</span><strong>R$ ${maintenance} mil</strong>
            <span>Gramado</span><strong>Bom</strong>
            <span>Expectativa de publico</span><strong>${Math.round(capacity * 0.68).toLocaleString("pt-BR")}</strong>
            </div>
            <label>
              Valor do ingresso
              <input name="ticket" inputmode="numeric" value="${ticket}" />
            </label>
            <div class="button-row stadium-buttons">
              <button class="classic-button" type="submit">Aplicar valor</button>
              <button class="classic-button" type="button" data-expand-stadium="5000">+5.000 lugares</button>
              <button class="classic-button" type="button" data-expand-stadium="10000">+10.000 lugares</button>
            </div>
          </form>
        </div>
      </div>
    </section>
  `;
  gameView.querySelector("[data-stadium-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ticketPrice = clientClamp(Number(form.get("ticket")), 5, 300);
    if (await postAction("stadium", { ticketPrice })) {
      showNotice(`Ingresso do ${team.shortName || team.name} atualizado para R$ ${ticketPrice}.`);
    }
  });
  gameView.querySelectorAll("[data-expand-stadium]").forEach((button) => {
    button.addEventListener("click", async () => {
      const increase = Number(button.dataset.expandStadium || 0);
      if (await postAction("stadium", { ticketPrice: ticket, capacityIncrease: increase })) {
        showNotice(`${team.stadium} ampliado para ${(capacity + increase).toLocaleString("pt-BR")} lugares.`);
      }
    });
  });
  bindCloseToTeam();
}

function renderYouthWindow() {
  const team = viewerTeam() || rememberedTeam();
  const players = youthPlayers(team).filter((player) => !rejectedYouthIds.has(player.id));
  if (!players.some((player) => player.id === selectedYouthPlayerId)) {
    selectedYouthPlayerId = players[0]?.id || "";
  }
  const selected = players.find((player) => player.id === selectedYouthPlayerId) || null;
  gameView.innerHTML = `
    <section class="agenda-window youth-window">
      <div class="window-title">
        <h3>${teamMark(team, 24)} Juniores - ${escapeHtml(team?.shortName || team?.name || "Clube")}</h3>
        <select><option>Categoria sub-20</option><option>Observados</option></select>
        <button class="classic-button" type="button" data-open-team>X</button>
      </div>
      <div class="youth-layout">
        <div class="calendar-table-wrap">
          <table class="calendar-table youth-table">
            <thead>
              <tr><th>Nome</th><th>P</th><th>Idade</th><th>Forca</th><th>Potencial</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${players.map((player) => `
                <tr class="${player.id === selectedYouthPlayerId ? "is-selected" : ""}" data-youth-player="${escapeAttr(player.id)}">
                  <td>${escapeHtml(player.name)}</td>
                  <td>${playerRole(player.position)}</td>
                  <td>${player.age}</td>
                  <td>${player.quality}</td>
                  <td>${youthStarsLabel(player.potentialStars)}</td>
                  <td>${escapeHtml(player.status)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <aside class="classic-panel">
          <h3>Promocao ao profissional</h3>
          ${selected ? `
            <div class="info-grid">
              <span>Jogador</span><strong>${escapeHtml(selected.name)}</strong>
              <span>Posicao</span><strong>${playerRole(selected.position)}</strong>
              <span>Potencial</span><strong>${youthStarsLabel(selected.potentialStars)}</strong>
              <span>Teto estimado</span><strong>${selected.potential}</strong>
              <span>Status</span><strong>${escapeHtml(selected.status)}</strong>
            </div>
          ` : `<p>Nenhum junior disponivel.</p>`}
          <div class="button-row junior-buttons">
            <button class="classic-button" type="button" data-promote-youth ${selected ? "" : "disabled"}>Promover selecionado</button>
            <button class="classic-button danger-classic" type="button" data-reject-youth ${selected ? "" : "disabled"}>Rejeitar</button>
          </div>
        </aside>
      </div>
    </section>
  `;
  gameView.querySelectorAll("[data-youth-player]").forEach((row) => {
    row.addEventListener("click", () => {
      selectedYouthPlayerId = row.dataset.youthPlayer;
      renderYouthWindow();
    });
  });
  gameView.querySelector("[data-promote-youth]")?.addEventListener("click", async () => {
    if (selected) {
      if (await postAction("youth", { operation: "promote", playerId: selected.id })) {
        showNotice(`${selected.name} subiu ao profissional.`);
      }
    }
  });
  gameView.querySelector("[data-reject-youth]")?.addEventListener("click", async () => {
    if (selected) {
      if (await postAction("youth", { operation: "reject", playerId: selected.id })) {
        rejectedYouthIds.add(selected.id);
        selectedYouthPlayerId = "";
        showNotice(`${selected.name} saiu da lista de juniores.`);
      }
    }
  });
  bindCloseToTeam();
}

function defaultMarketFilters() {
  return {
    name: "",
    position: "any",
    side: "any",
    trait1: "any",
    trait2: "any",
    trait3: "any",
    nationality: "any",
    current: "any",
    value: "any",
    minQuality: 1,
    maxQuality: 100,
    minAge: 16,
    maxAge: 45,
    star: false,
    topWorld: false,
    listed: false,
    loan: false
  };
}

function marketFiltersActive() {
  const defaults = defaultMarketFilters();
  return Object.keys(defaults).some((key) => String(marketFilters[key]) !== String(defaults[key]));
}

function marketFiltersForm(teams = []) {
  const traitOptions = marketTraitOptions();
  return `
    <form class="market-filters" data-market-filters>
      <div class="market-filter-grid">
        <label>Nome:<input name="name" value="${escapeAttr(marketFilters.name)}" /></label>
        ${filterSelect("trait1", "Caracteristica 1", traitOptions, marketFilters.trait1)}
        ${filterSelect("trait2", "Caracteristica 2", traitOptions, marketFilters.trait2)}
        ${filterSelect("position", "Posicao", positionFilterOptions(), marketFilters.position)}
        ${filterSelect("side", "Lado", { any: "Qualquer", E: "Esquerdo", D: "Direito" }, marketFilters.side)}
        ${filterSelect("nationality", "Nacionalidade", { any: "Qualquer", Brasil: "Brasil" }, marketFilters.nationality)}
        ${filterSelect("trait3", "Caracteristica 3", traitOptions, marketFilters.trait3)}
        ${filterSelect("current", "Atuando no", teamFilterOptions(teams), marketFilters.current)}
        <label>Forca:<div class="range-pair"><input name="minQuality" type="number" min="1" max="100" value="${marketFilters.minQuality}" /><input name="maxQuality" type="number" min="1" max="100" value="${marketFilters.maxQuality}" /></div></label>
        <label>Idade:<div class="range-pair"><input name="minAge" type="number" min="16" max="45" value="${marketFilters.minAge}" /><input name="maxAge" type="number" min="16" max="45" value="${marketFilters.maxAge}" /></div></label>
        ${filterSelect("value", "Valor", { any: "Qualquer", low: "Ate 500 mil", mid: "500 mil a 2 mi", high: "2 mi a 6 mi", elite: "Acima de 6 mi" }, marketFilters.value)}
        <div class="market-checks">
          ${filterCheck("star", "estrela", marketFilters.star)}
          ${filterCheck("topWorld", "Top Mundial", marketFilters.topWorld)}
          ${filterCheck("listed", "A venda", marketFilters.listed)}
          ${filterCheck("loan", "Emprestimo", marketFilters.loan)}
        </div>
      </div>
      <div class="market-filter-actions">
        <button class="classic-button" type="submit">Pesquisar</button>
        <button class="classic-button" type="button" data-reset-market-filters>Limpar</button>
      </div>
    </form>
  `;
}

function filterSelect(name, label, options, value) {
  return `
    <label>${label}:<select name="${name}">
      ${Object.entries(options).map(([optionValue, text]) => `<option value="${escapeAttr(optionValue)}" ${String(value) === String(optionValue) ? "selected" : ""}>${escapeHtml(text)}</option>`).join("")}
    </select></label>
  `;
}

function filterCheck(name, label, checked) {
  return `<label><input name="${name}" type="checkbox" ${checked ? "checked" : ""} /> ${label}</label>`;
}

function positionFilterOptions() {
  return {
    any: "Qualquer",
    GOL: "Goleiro",
    ZAG: "Zagueiro",
    LD: "Lateral Dir.",
    LE: "Lateral Esq.",
    VOL: "Volante",
    MC: "Meio",
    MEI: "Armador",
    PD: "Ponta Dir.",
    PE: "Ponta Esq.",
    ATA: "Atacante"
  };
}

function teamFilterOptions(teams = []) {
  return {
    any: "Qualquer",
    ...Object.fromEntries(teams.map((team) => [team.id, team.shortName || team.name]))
  };
}

function marketTraitOptions() {
  const traits = new Set();
  (state?.availableTeams || []).forEach((team) => {
    (team.squad || []).forEach((player) => normalizedTraits(player).forEach((trait) => traits.add(trait)));
  });
  return {
    any: "Qualquer",
    ...Object.fromEntries([...traits].sort().map((trait) => [trait, trait]))
  };
}

function readMarketFilters(form) {
  const minQuality = clientClamp(Number(form.get("minQuality") || 1), 1, 100);
  const maxQuality = clientClamp(Number(form.get("maxQuality") || 100), minQuality, 100);
  const minAge = clientClamp(Number(form.get("minAge") || 16), 16, 45);
  const maxAge = clientClamp(Number(form.get("maxAge") || 45), minAge, 45);
  return {
    name: String(form.get("name") || "").trim(),
    position: String(form.get("position") || "any"),
    side: String(form.get("side") || "any"),
    trait1: String(form.get("trait1") || "any"),
    trait2: String(form.get("trait2") || "any"),
    trait3: String(form.get("trait3") || "any"),
    nationality: String(form.get("nationality") || "any"),
    current: String(form.get("current") || "any"),
    value: String(form.get("value") || "any"),
    minQuality,
    maxQuality,
    minAge,
    maxAge,
    star: form.has("star"),
    topWorld: form.has("topWorld"),
    listed: form.has("listed"),
    loan: form.has("loan")
  };
}

function marketRows(teams = []) {
  const active = marketFiltersActive();
  const sourceTeams = active ? teams : teams.filter((team) => team.id === selectedMarketTeamId);
  return sourceTeams
    .flatMap((team) => (team.squad || []).map((player, index) => ({ team, player, index })))
    .filter((row) => marketRowMatches(row, active));
}

function marketRowMatches({ team, player, index }, active) {
  if (!active) {
    return true;
  }
  const filters = marketFilters;
  const name = playerNameKeyClient(player.name);
  const traits = normalizedTraits(player);
  const market = player.market || {};
  const value = playerValue(player);
  if (filters.name && !name.includes(playerNameKeyClient(filters.name))) return false;
  if (filters.position !== "any" && player.position !== filters.position) return false;
  if (filters.side !== "any" && playerSide(player.side || index) !== filters.side) return false;
  if (filters.trait1 !== "any" && traits[0] !== filters.trait1) return false;
  if (filters.trait2 !== "any" && traits[1] !== filters.trait2) return false;
  if (filters.trait3 !== "any" && traits[2] !== filters.trait3) return false;
  if (filters.current !== "any" && team.id !== filters.current) return false;
  if (filters.minQuality > Number(player.quality || 0) || filters.maxQuality < Number(player.quality || 0)) return false;
  if (filters.minAge > Number(player.age || 0) || filters.maxAge < Number(player.age || 0)) return false;
  if (filters.star && !market.star) return false;
  if (filters.topWorld && !market.topWorld) return false;
  if (filters.listed && !market.listed) return false;
  if (filters.loan && !market.loan) return false;
  if (filters.value === "low" && value > 500) return false;
  if (filters.value === "mid" && (value < 500 || value > 2000)) return false;
  if (filters.value === "high" && (value < 2000 || value > 6000)) return false;
  if (filters.value === "elite" && value < 6000) return false;
  return true;
}

function playerNameKeyClient(name) {
  return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function isMarketOpenClient() {
  if (!state) {
    return false;
  }
  if (state.settings?.marketMode === "free" && isLocalCareer()) {
    return !["live", "setup", "lobby", "seasonSummary", "finished"].includes(state.phase);
  }
  return state.phase === "market";
}

function marketPhaseStatus() {
  const marketOpen = isMarketOpenClient();
  if (state?.phase !== "market") {
    return marketOpen
      ? ""
      : `<div class="market-window-alert">Mercado fechado. Aguarde a proxima janela de transferencia ou altere para mercado livre nas opcoes do modo local.</div>`;
  }

  const managers = visibleManagers();
  const total = managers.length || 1;
  const ready = managers.filter((manager) => manager.marketReady).length;
  const seconds = Math.max(0, Math.ceil(Number(state.remainingMs || 0) / 1000));
  const percent = Math.max(0, Math.min(100, Math.round((Number(state.remainingMs || 0) / phaseTimerTotalMs("market")) * 100)));
  const window = (state.transferWindows || []).find((item) => item.active);
  const title = window ? `Janela ${window.index}/${window.total}` : "Janela de transferencia";
  const readyText = state.viewer?.marketReady ? "Pronto enviado" : "Pronto";
  const nextStage = fixtureTitle(state.currentFixture, state.currentRound);
  return `
    <div class="online-phase-status market-phase-status">
      <div>
        <span>${escapeHtml(title)} - antes de ${escapeHtml(nextStage)}</span>
        <strong>${ready}/${total} prontos</strong>
      </div>
      <div class="online-phase-clock">
        <span>Tempo da janela</span>
        <strong data-phase-clock>${formatSeconds(seconds)}</strong>
      </div>
      <div class="online-phase-bar"><span data-phase-bar style="width:${percent}%"></span></div>
      <p>Envie propostas agora. Quando estiver satisfeito, marque pronto para continuar.</p>
      <div class="market-window-actions">
        <button class="primary-button" type="button" data-market-ready ${state.viewer?.marketReady ? "disabled" : ""}>${readyText}</button>
      </div>
    </div>
  `;
}

function renderSearchWindow() {
  const teams = state.availableTeams || [];
  if (!teams.some((team) => team.id === selectedMarketTeamId)) {
    selectedMarketTeamId = viewerTeam()?.id || teams[0]?.id || "";
  }
  const selectedTeam = teamByIdClient(selectedMarketTeamId) || viewerTeam() || teams[0];
  const rows = marketRows(teams);
  if (!rows.some((row) => row.player.id === selectedMarketPlayerId)) {
    selectedMarketPlayerId = rows[0]?.player.id || "";
  }
  const selectedRow = rows.find((row) => row.player.id === selectedMarketPlayerId) || null;
  const team = selectedRow?.team || selectedTeam;
  const selectedPlayer = selectedRow?.player || null;
  const ownTeam = team?.id === viewerTeam()?.id;
  const teamConfidence = confidenceForTeam(team, ownTeam ? state.viewer : managerForTeam(team?.id));
  const defaultOffer = selectedPlayer ? Math.ceil(playerValue(selectedPlayer) * (selectedPlayer.market?.loan ? 0.22 : 1.15)) : 0;
  const defaultSalary = selectedPlayer ? Math.ceil(playerSalary(selectedPlayer) * (selectedPlayer.market?.loan ? 0.95 : 1.2)) : 0;
  const filtered = marketFiltersActive();
  const marketOpen = isMarketOpenClient();
  const canOffer = marketOpen && selectedPlayer && !ownTeam;

  gameView.innerHTML = `
    <section class="market-stage ${state.phase === "market" || !marketOpen ? "has-market-status" : ""}">
      ${marketPhaseStatus()}
      <div class="market-window">
        <button class="classic-button market-close" type="button" data-return-menu title="Menu inicial">X</button>
        <div class="market-tree">
          ${marketFiltersForm(teams)}
          <div class="tree-box is-market">
            <strong>Brasil</strong>
            <span>Brasileirao - Series A, B, C e D</span>
            ${teams.map((item) => `
              <button type="button" class="tree-node team-node ${item.id === selectedMarketTeamId ? "is-selected" : ""}" data-market-team="${escapeAttr(item.id)}">
                ${teamMark(item, 16)} ${escapeHtml(item.name)}
              </button>
            `).join("")}
          </div>
          <div class="player-info-card">
            ${selectedPlayer ? `
              <strong>${teamMark(team, 18)} ${escapeHtml(selectedPlayer.name)} - ${playerRole(selectedPlayer.position)}</strong>
              <div class="tabs-line"><span>Info</span><span>Carreira</span></div>
              <p>Forca: ${selectedPlayer.quality} &nbsp; Idade: ${selectedPlayer.age}</p>
              <p>Passe: ${playerValue(selectedPlayer)} mil</p>
              <p>Salario: ${playerSalary(selectedPlayer)} mil</p>
              <p>Mercado: ${marketPlayerStatus(team, selectedPlayer, ownTeam)}</p>
              <p>Car.: ${playerTraits(selectedPlayer)}</p>
              <div class="market-badges">${playerMarketBadges(selectedPlayer).map((badge) => `<span>${escapeHtml(badge)}</span>`).join("")}</div>
              ${ownTeam ? `<p>Este jogador ja pertence ao seu clube.</p>` : ""}
            ` : "<p>Nenhum jogador selecionado.</p>"}
          </div>
        </div>
        <div class="market-main">
          <div class="market-header">
            ${teamMark(team, 62)}
            <div>
              <h3>${escapeHtml(team?.name || "Clube")}</h3>
              <p>${escapeHtml(state.viewer?.coachName || state.viewer?.managerName || "Tecnico")} - Brasil (${escapeHtml(team?.city || "BR")})</p>
              <strong>${filtered ? `${rows.length} jogadores encontrados` : `Valor do elenco: ${Math.round((team?.squad || []).reduce((total, player) => total + playerValue(player), 0) / 1000)}M`}</strong>
            </div>
            <div class="market-confidence">
              ${confidenceBar("Confianca Diretoria", teamConfidence.board)}
              ${confidenceBar("Confianca Torcida", teamConfidence.fans)}
            </div>
          </div>
          <div class="market-roster">
            ${marketRosterTable(rows, selectedMarketPlayerId, filtered)}
          </div>
          <form class="market-actions" data-offer-form>
            <button class="classic-button" type="button" data-loan-offer ${canOffer && selectedPlayer.market?.loan ? "" : "disabled"}>Emprestimo</button>
            <label class="offer-input">
              Oferta em mil
              <input name="amount" type="number" min="1" value="${defaultOffer}" ${canOffer ? "" : "disabled"} />
            </label>
            <label class="offer-input">
              Salario em mil
              <input name="salary" type="number" min="1" value="${defaultSalary}" ${canOffer ? "" : "disabled"} />
            </label>
            <button class="classic-button" type="submit" ${canOffer ? "" : "disabled"}>${marketOpen ? "Fazer oferta" : "Mercado fechado"}</button>
            <button class="classic-button" type="button" data-open-team>Voltar ao time</button>
          </form>
        </div>
      </div>
    </section>
  `;
  gameView.querySelectorAll("[data-market-team]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedMarketTeamId = button.dataset.marketTeam;
      marketFilters.current = selectedMarketTeamId;
      selectedMarketPlayerId = "";
      renderSearchWindow();
    });
  });
  gameView.querySelectorAll("[data-market-player]").forEach((row) => {
    row.addEventListener("click", () => {
      selectedMarketPlayerId = row.dataset.marketPlayer;
      selectedMarketTeamId = row.dataset.playerTeam || selectedMarketTeamId;
      renderSearchWindow();
    });
  });
  gameView.querySelector("[data-market-filters]")?.addEventListener("submit", (event) => {
    event.preventDefault();
    marketFilters = readMarketFilters(new FormData(event.currentTarget));
    selectedMarketPlayerId = "";
    renderSearchWindow();
  });
  gameView.querySelector("[data-reset-market-filters]")?.addEventListener("click", () => {
    marketFilters = defaultMarketFilters();
    selectedMarketPlayerId = "";
    renderSearchWindow();
  });
  gameView.querySelector("[data-offer-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selectedPlayer || ownTeam) {
      return;
    }
    if (!isMarketOpenClient()) {
      showError("Mercado fechado. Aguarde a proxima janela de transferencia.");
      return;
    }
    const form = new FormData(event.currentTarget);
    await postAction("offer", {
      sellerTeamId: team.id,
      playerId: selectedPlayer.id,
      amount: Number(form.get("amount")),
      salary: Number(form.get("salary"))
    });
    selectedMarketPlayerId = "";
  });
  gameView.querySelector("[data-loan-offer]")?.addEventListener("click", async () => {
    if (!selectedPlayer || ownTeam) {
      return;
    }
    if (!isMarketOpenClient()) {
      showError("Mercado fechado. Aguarde a proxima janela de transferencia.");
      return;
    }
    const form = new FormData(gameView.querySelector("[data-offer-form]"));
    await postAction("offer", {
      sellerTeamId: team.id,
      playerId: selectedPlayer.id,
      amount: Number(form.get("amount")),
      salary: Number(form.get("salary")),
      loan: true
    });
    selectedMarketPlayerId = "";
  });
  gameView.querySelector("[data-return-menu]")?.addEventListener("click", () => {
    returnToMenu();
  });
  gameView.querySelector("[data-market-ready]")?.addEventListener("click", async () => {
    await postAction("market-ready", {});
  });
  bindCloseToTeam();
}

function renderCoachesWindow() {
  const managerByTeam = new Map((state.managers || []).filter((manager) => manager.teamId).map((manager) => [manager.teamId, manager]));
  const source = coachView === "all"
    ? (state.availableTeams || []).map((team) => ({
      team,
      manager: managerByTeam.get(team.id),
      isClubRow: true
    }))
    : visibleManagers().map((manager) => ({
      team: teamByIdClient(manager.teamId) || teamByIdClient(manager.previousTeamId),
      manager,
      isClubRow: false
    }));
  const rows = source.map(({ team, manager }) => {
    return `
      <tr>
        <td>${teamMark(team, 18)} ${escapeHtml(team?.name || manager?.teamName || "Sem clube")}</td>
        <td>${escapeHtml(manager?.coachName || manager?.managerName || "Tecnico rival")}</td>
        <td>${escapeHtml(manager?.careerStatus === "unemployed" ? "Disponivel" : manager ? "Empregado" : "Sem tecnico")}</td>
        <td>${manager?.reputation ?? 45}</td>
        <td>${manager?.badRun ?? 0}</td>
      </tr>
    `;
  }).join("");

  gameView.innerHTML = `
    <section class="agenda-window coaches-window">
      <div class="window-title">
        <h3>Tecnicos</h3>
        <select data-coach-view>
          <option value="humans" ${coachView === "humans" ? "selected" : ""}>Humanos</option>
          <option value="all" ${coachView === "all" ? "selected" : ""}>Todos os clubes</option>
        </select>
        <button class="classic-button" type="button" data-open-team>X</button>
      </div>
      <div class="calendar-table-wrap">
        <table class="calendar-table">
          <thead><tr><th>Time</th><th>Tecnico</th><th>Status</th><th>Reputacao</th><th>Pressao</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="5">Nenhum tecnico humano conectado.</td></tr>`}</tbody>
        </table>
      </div>
      <div class="jobs-note">Se uma diretoria contratar um tecnico que ja esta em outro clube, o antigo tecnico daquele clube fica sem emprego e precisa aguardar uma nova proposta.</div>
    </section>
  `;
  gameView.querySelector("[data-coach-view]")?.addEventListener("change", (event) => {
    coachView = event.currentTarget.value;
    renderCoachesWindow();
  });
  bindCloseToTeam();
}

function renderHistoryWindow() {
  const team = viewerTeam() || rememberedTeam();
  const row = (state.standings || []).find((item) => item.team?.id === team?.id);
  const lastResults = (state.lastResult?.matches || []).slice(0, 8);
  gameView.innerHTML = `
    <section class="agenda-window history-window">
      <div class="window-title">
        <h3>${teamMark(team, 24)} Historia - ${escapeHtml(team?.shortName || team?.name || "Clube")}</h3>
        <select><option>Temporada atual</option><option>Titulos</option><option>Campanhas</option></select>
        <button class="classic-button" type="button" data-open-team>X</button>
      </div>
      <div class="history-layout">
        <div class="classic-panel">
          <h3>Campanha atual</h3>
          <div class="info-grid">
            <span>Posicao</span><strong>${row ? `${state.standings.indexOf(row) + 1}o` : "-"}</strong>
            <span>Pontos</span><strong>${row?.points ?? 0}</strong>
            <span>Vitorias</span><strong>${row?.wins ?? 0}</strong>
            <span>Saldo</span><strong>${row?.goalDifference ?? 0}</strong>
            <span>Forma</span><strong>${row?.form?.join(" ") || "-"}</strong>
          </div>
        </div>
        <div class="calendar-table-wrap">
          <table class="calendar-table">
            <thead><tr><th>Ultimos jogos</th><th>Placar</th><th>Competicao</th></tr></thead>
            <tbody>
              ${lastResults.map((match) => `
                <tr><td>${escapeHtml(match.homeTeamName)} x ${escapeHtml(match.awayTeamName)}</td><td>${match.homeGoals} x ${match.awayGoals}</td><td>${escapeHtml(fixtureDisplayName(match, match))}</td></tr>
              `).join("") || `<tr><td colspan="3">A historia da temporada comeca depois da primeira rodada.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
  bindCloseToTeam();
}

function renderOptionsWindow() {
  const settings = state.settings || {};
  const canSaveSettings = state.viewer?.id === state.hostManagerId;
  gameView.innerHTML = `
    <section class="classic-dialog-stage options-stage">
      <form class="classic-dialog options-window" data-options-form>
        <div class="classic-dialog-title">
          <h3>Opcoes</h3>
          <button class="classic-button" type="button" data-open-team>X</button>
        </div>
        <div class="options-grid">
          <div class="options-column">
            ${optionSelect("autoSave", "Salvar automaticamente", { none: "Nao usar auto-save", round: "A cada rodada" }, settings.autoSave || "none")}
            ${optionSelect("matchSpeed", "Velocidade do Jogo", matchSpeedLabels(), settings.matchSpeed || "normal")}
            ${optionSelect("noHumanSpeed", "Velocidade sem jogos humanos", matchSpeedLabels(), settings.noHumanSpeed || settings.matchSpeed || "normal")}
            ${optionSelect("penalties", "Disputas de penaltis sem humanos", { no: "Nao", yes: "Sim" }, settings.penalties || "no")}
            ${optionSelect("coachChanges", "Mudancas de tecnicos", { yes: "Sim", no: "Nao" }, settings.coachChanges || "yes")}
            ${optionSelect("halftimeWindow", "Janela de substituicao no intervalo", { yes: "Sim", no: "Nao" }, settings.halftimeWindow || "yes")}
            ${optionSelect("marketMode", "Mercado", { windows: "Usar janelas de transferencia", free: "Mercado livre" }, settings.marketMode || "windows")}
            <label class="option-field option-number" data-transfer-window-count>
              <span>Janelas de transferencia por temporada</span>
              <input type="number" name="transferWindowCount" min="1" max="8" step="1" value="${Number(settings.transferWindowCount || 3)}" />
            </label>
            ${optionSelect("contractWarning", "Aviso de termino de contrato", { no: "Nao", yes: "Sim" }, settings.contractWarning || "no")}
            ${optionCheck("auction", "Ver leilao de jogadores", optionEnabled(settings.auction, true))}
            ${optionCheck("contracts", "Atualizar automaticamente contratos encerrados", optionEnabled(settings.contracts, true))}
            ${optionCheck("sounds", "Sons nos eventos dos jogos", optionEnabled(settings.sounds, true))}
            ${optionCheck("homeHighlight", "Destaque nos eventos do time da casa", optionEnabled(settings.homeHighlight, true))}
            <div class="color-row"><span>Tema de cores das janelas:</span><i></i><i></i><i></i><i></i><i></i></div>
            <div class="options-save-panel">
              <button class="classic-button" type="button" data-save-game>Salvar</button>
              <button class="ghost-button" type="button" data-return-menu>Menu inicial</button>
              <span>${state.unsavedChanges ? "Alteracoes nao salvas" : "Jogo salvo"}</span>
            </div>
          </div>
          <div class="options-column">
            <strong>Visualizar partidas das ligas mesmo sem times humanos:</strong>
            <div class="option-list-box">
              <div><span>Ver</span><span>Pais</span></div>
              <p>Brasil</p>
            </div>
            ${optionCheck("showNoHumanLeagues", "Ver partidas nacionais sem times humanos", optionEnabled(settings.showNoHumanLeagues, false))}
            ${optionCheck("hideNational", "Nao mostrar rodadas das ligas nacionais nao-humanas", optionEnabled(settings.hideNational, false))}
            ${optionCheck("hideStates", "Fora do Brasil nao mostrar estaduais/regionais", optionEnabled(settings.hideStates, false))}
            ${optionCheck("hideRegionals", "Nao mostrar regionais que nao tiveram humanos", optionEnabled(settings.hideRegionals, false))}
            ${optionCheck("groupStates", "Ver todos os estaduais agrupados", optionEnabled(settings.groupStates, false))}
            <div class="competitions-box">
              <strong>Competicoes sem times humanos:</strong>
              <div>
                <select size="8">
                  <option>Liga Camp. Europa</option>
                  <option>Libertadores</option>
                  <option>Liga Camp. Africa</option>
                  <option selected>Liga Camp. Concacaf</option>
                  <option>Liga Camp. Oceania</option>
                  <option>Copa Sul-Americana</option>
                  <option>Copa Nacional</option>
                  <option>Regional</option>
                </select>
              </div>
            </div>
          </div>
        </div>
        <div class="options-footer">
          <button class="classic-button" type="submit">${canSaveSettings ? "Salvar opcoes" : "Fechar"}</button>
        </div>
      </form>
    </section>
  `;
  bindTransferWindowCountToggle(gameView);
  gameView.querySelector("[data-options-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!canSaveSettings) {
      localScreen = "team";
      render();
      return;
    }
    const form = new FormData(event.currentTarget);
    localScreen = "team";
    await postAction("settings", {
      setupSeconds: settings.setupSeconds,
      planningSeconds: settings.planningSeconds,
      halftimeSeconds: settings.halftimeSeconds,
      resultsSeconds: settings.resultsSeconds,
      autoSave: form.get("autoSave"),
      matchSpeed: form.get("matchSpeed"),
      noHumanSpeed: form.get("noHumanSpeed"),
      penalties: form.get("penalties"),
      coachChanges: form.get("coachChanges"),
      halftimeWindow: form.get("halftimeWindow"),
      marketMode: form.get("marketMode"),
      transferWindowCount: Number(form.get("transferWindowCount") || 3),
      contractWarning: form.get("contractWarning"),
      auction: checkedOption(form, "auction"),
      contracts: checkedOption(form, "contracts"),
      sounds: checkedOption(form, "sounds"),
      homeHighlight: checkedOption(form, "homeHighlight"),
      showNoHumanLeagues: checkedOption(form, "showNoHumanLeagues"),
      hideNational: checkedOption(form, "hideNational"),
      hideStates: checkedOption(form, "hideStates"),
      hideRegionals: checkedOption(form, "hideRegionals"),
      groupStates: checkedOption(form, "groupStates")
    });
    showNotice("Opcoes salvas.");
  });
  gameView.querySelector("[data-save-game]")?.addEventListener("click", async () => {
    await saveGame();
  });
  gameView.querySelector("[data-return-menu]")?.addEventListener("click", () => {
    returnToMenu();
  });
  bindCloseToTeam();
}

function bindCloseToTeam() {
  gameView.querySelector("[data-open-team]")?.addEventListener("click", () => {
    localScreen = "team";
    render();
  });
}

function calendarRow(item) {
  if (item.type === "transfer-window") {
    return `
      <tr class="calendar-transfer-window">
        <td>${formatDate(item.date)}</td>
        <td colspan="2"><strong>${escapeHtml(item.homeTeamName)}</strong> - ${escapeHtml(item.awayTeamName)}</td>
        <td>${escapeHtml(item.competition)}</td>
        <td></td>
        <td>${escapeHtml(item.score || "")}</td>
      </tr>
    `;
  }
  const home = teamByIdClient(item.homeTeamId);
  const away = teamByIdClient(item.awayTeamId);
  return `
    <tr>
      <td>${formatDate(item.date)}</td>
      <td class="calendar-club">${escapeHtml(item.homeTeamName)} ${teamMark(home, 18)}</td>
      <td><strong>${escapeHtml(item.score)}</strong> ${teamMark(away, 18)} ${escapeHtml(item.awayTeamName)}</td>
      <td>${escapeHtml(item.competition)}</td>
      <td>${item.crowd ? Number(item.crowd).toLocaleString("pt-BR") : ""}</td>
      <td>${escapeHtml(item.revenue || "")}</td>
    </tr>
  `;
}

function jobOfferRow(offer, index, selectedTeamId) {
  const team = teamByIdClient(offer.teamId);
  return `
    <button class="job-row ${offer.teamId === selectedTeamId ? "is-selected" : ""}" type="button" data-job-team="${escapeAttr(offer.teamId)}">
      <span>${index + 1}</span>
      ${teamMark(team, 19)}
      <strong>${escapeHtml(offer.shortName || offer.teamName)}</strong>
      <span class="flag-ball">Brasil</span>
      <em>${escapeHtml(offer.division)}</em>
    </button>
  `;
}

function renderHalftime() {
  if (!viewerTeam()) {
    renderAgendaScreen("jobs");
    return;
  }

  const live = state.liveRound;
  gameView.innerHTML = `
    ${onlinePhaseStatus()}
    <section class="halftime-screen">
      <section>
        <div class="section-header">
          <div>
            <h3>Intervalo - ${escapeHtml(fixtureTitle(live || state.currentFixture, state.currentRound))}</h3>
            <p>Primeiro tempo encerrado. Ajuste a postura antes dos 45 minutos finais.</p>
          </div>
        </div>
        ${live ? `
          <div class="matchday-screen halftime-preview">
            ${liveHero(live)}
            <div class="fixture-board">
              ${live.matches.map((match) => liveMatchRow(match, live)).join("")}
            </div>
          </div>
        ` : `
          <div class="match-list">${state.currentFixture?.matches?.map(matchCard).join("") || ""}</div>
        `}
      </section>
      <section>
        <div class="halftime-lineup">
          ${viewerTeam() ? `
            <button class="classic-button" type="button" data-open-lineup>Mexer na escalacao</button>
          ` : ""}
        </div>
        <form class="panel plan-form" id="halftimeForm">
          <div class="section-header">
            <div>
              <h3>Ajustes de intervalo</h3>
              <p>${state.viewer?.adjustReady ? "Ajustes confirmados." : "Use este tempo para mudar a postura."}</p>
            </div>
          </div>
          ${selectField("formation", "Formacao", labels.formation)}
          ${selectField("style", "Estilo", labels.style)}
          ${selectField("focus", "Foco", labels.focus)}
          <label>
            Intensidade
            <div class="range-row">
              <input type="range" name="intensity" min="1" max="5" step="1" value="3" />
              <strong id="intensityValue">3</strong>
            </div>
          </label>
          <button class="primary-button" type="submit">${isLocalCareer() ? (state.viewer?.adjustReady ? "Atualizar ajustes" : "Confirmar ajustes") : planningSubmitLabel()}</button>
        </form>
        ${isLocalCareer() ? "" : `
          <div class="section-header">
            <div>
              <h3>Status</h3>
              <p>Ajustes recebidos</p>
            </div>
          </div>
          <div class="manager-list">
            ${visibleManagers().map((manager) => managerCard(manager, manager.adjustReady ? "ready" : "")).join("")}
          </div>
        `}
      </section>
    </section>
  `;

  const range = gameView.querySelector("[name='intensity']");
  const value = gameView.querySelector("#intensityValue");
  range?.addEventListener("input", () => {
    value.textContent = range.value;
  });

  gameView.querySelector("#halftimeForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await postAction("halftime", {
      plan: {
        formation: form.get("formation"),
        style: form.get("style"),
        focus: form.get("focus"),
        intensity: Number(form.get("intensity"))
      }
    });
  });
  gameView.querySelector("[data-open-lineup]")?.addEventListener("click", () => {
    localScreen = "lineup";
    renderClassicLineup();
  });
}

function renderLiveMatch() {
  const live = state.liveRound;
  if (!live) {
    gameView.innerHTML = `<div class="empty-state"><p>Preparando partida...</p></div>`;
    return;
  }
  const previousScroll = gameView.querySelector("[data-live-board]")?.scrollTop || 0;
  const previousModalScroll = gameView.querySelector("[data-live-modal]")?.scrollTop || 0;
  if (live.paused) {
    liveInspectionMatchIndex = userMatch(live)?.matchIndex ?? live.pauseMatchIndex;
    liveInspectionMode = "adjust";
  } else if (state.phase === "halftime") {
    liveInspectionMatchIndex = userMatch(live)?.matchIndex ?? live.matches[0]?.matchIndex ?? 0;
    liveInspectionMode = "halftime";
  } else if (state.phase === "live" && liveInspectionMode !== "inspect") {
    liveInspectionMatchIndex = null;
    liveInspectionMode = "inspect";
  }
  const overlayMatch = liveInspectionMatchIndex !== null
    ? live.matches.find((match) => Number(match.matchIndex) === Number(liveInspectionMatchIndex))
    : null;
  const overlay = overlayMatch ? liveMatchOverlay(overlayMatch, live, liveInspectionMode) : "";
  const phaseStatus = state.phase === "halftime"
    ? `<div class="matchday-online-phase">${onlinePhaseStatus()}</div>`
    : "";

  gameView.innerHTML = `
    ${phaseStatus}
    <section class="matchday-screen">
      <div class="matchday-header">
        <div>
          <strong>${escapeHtml(live.familyName || live.competitionName || "Campeonato Brasileiro")}</strong>
          <span>${live.matchMinute}' - ${live.period}</span>
        </div>
        <div class="live-progress"><span style="width: ${Math.round(live.progress * 100)}%"></span></div>
      </div>
      ${liveHero(live)}
      <div class="matchday-layout">
        <div class="fixture-board live-division-board" data-live-board>
          ${liveCompetitionBlock(live)}
        </div>
      </div>
      ${overlay}
    </section>
  `;
  const board = gameView.querySelector("[data-live-board]");
  if (board) {
    board.scrollTop = previousScroll;
    const lockScroll = () => {
      liveScrollLockUntil = Date.now() + 1200;
    };
    board.addEventListener("pointerdown", lockScroll);
    board.addEventListener("wheel", lockScroll, { passive: true });
    board.addEventListener("scroll", lockScroll, { passive: true });
  }
  const modal = gameView.querySelector("[data-live-modal]");
  if (modal) {
    modal.scrollTop = previousModalScroll;
    const lockModalScroll = () => {
      liveScrollLockUntil = Date.now() + 1800;
    };
    modal.addEventListener("pointerdown", lockModalScroll);
    modal.addEventListener("wheel", lockModalScroll, { passive: true });
    modal.addEventListener("scroll", lockModalScroll, { passive: true });
  }
  gameView.querySelectorAll("[data-live-match]").forEach((button) => {
    button.addEventListener("click", async () => {
      const matchIndex = Number(button.dataset.liveMatch);
      const match = live.matches.find((item) => Number(item.matchIndex) === matchIndex);
      const userGame = match?.homeTeamId === state.viewer?.teamId || match?.awayTeamId === state.viewer?.teamId;
      liveInspectionMatchIndex = matchIndex;
      if (userGame && state.phase === "live" && live.paused) {
        liveInspectionMode = "adjust";
        renderLiveMatch();
      } else if (userGame && state.phase === "live") {
        liveInspectionMode = "adjust";
        await postAction("live-pause", { matchIndex });
      } else {
        liveInspectionMode = userGame && state.phase === "halftime" ? "halftime" : "inspect";
        renderLiveMatch();
      }
    });
  });
  bindLiveOverlay(live);
}

function liveMatchOverlay(match, live, mode = "inspect") {
  const homeTeam = teamByIdClient(match.homeTeamId);
  const awayTeam = teamByIdClient(match.awayTeamId);
  const homeManager = managerForTeam(match.homeTeamId);
  const awayManager = managerForTeam(match.awayTeamId);
  const localCareer = isLocalCareer();
  const userGame = match.homeTeamId === state.viewer?.teamId || match.awayTeamId === state.viewer?.teamId;
  const livePauseMode = mode === "adjust" && live.paused;
  const halftimeMode = mode === "halftime";
  const halftimeReady = Boolean(state.viewer?.adjustReady);
  const pauseReady = Boolean(state.viewer?.livePauseReady);
  const pauseEditing = Boolean(state.viewer?.livePauseEditing);
  const pauseRemainingMs = Math.max(0, Number(state.viewer?.tacticalPauseRemainingMs || 0));
  const pauseTotalMs = Math.max(1, Number(state.viewer?.tacticalPauseTotalMs || 30000));
  const canEditLivePause = userGame && livePauseMode && (localCareer || (!pauseReady && pauseEditing && pauseRemainingMs > 0));
  const canEditHalftime = userGame && halftimeMode && (localCareer || !halftimeReady);
  const ownTeam = match.homeTeamId === state.viewer?.teamId ? homeTeam : awayTeam;
  const ownManager = userGame ? (state.viewer || managerForTeam(ownTeam?.id)) : null;
  const currentLineup = matchLineupPlayers(ownTeam, ownManager);
  const bench = matchBenchPlayers(ownTeam, ownManager, currentLineup);
  const remainingSubs = Math.max(0, Number(ownManager?.maxSubstitutions || 5) - Number(ownManager?.substitutionsUsed || 0));
  const remainingWindows = Math.max(0, Number(ownManager?.maxSubstitutionWindows || 3) - Number(ownManager?.substitutionWindowsUsed || 0));
  const canStartLiveEdit = !localCareer && userGame && livePauseMode && pauseReady && pauseRemainingMs > 0 && remainingWindows > 0;
  const canAdjust = userGame && (canEditHalftime || canEditLivePause);
  const title = mode === "inspect"
    ? "Escalacoes da partida"
    : halftimeMode
      ? (!localCareer && halftimeReady ? "Intervalo - pronto" : "Intervalo - ajustes do seu jogo")
      : pauseReady
        ? "Parada do jogo - pronto"
        : "Parada no seu jogo";
  const canSubmitAdjustments = canAdjust && (canEditHalftime || canEditLivePause);
  const pausePercent = Math.max(0, Math.min(100, Math.round((pauseRemainingMs / pauseTotalMs) * 100)));
  const formId = `live-adjust-${Number(match.matchIndex || 0)}-${mode}`;
  const pauseClock = livePauseMode && userGame && !localCareer ? `
    <div class="live-pause-clock">
      <span>${pauseEditing && !pauseReady ? "Seu tempo esta contando" : "Seu tempo restante"}</span>
      <strong data-live-pause-clock>${formatLivePauseTime(pauseRemainingMs)}</strong>
      <div><span data-live-pause-bar style="width:${pausePercent}%"></span></div>
    </div>
  ` : "";
  const phaseRemainingMs = Math.max(0, Number(state.remainingMs || 0));
  const phasePercent = Math.max(0, Math.min(100, Math.round((phaseRemainingMs / phaseTimerTotalMs("halftime")) * 100)));
  const phaseClock = halftimeMode && !localCareer ? `
    <div class="live-pause-clock">
      <span>Tempo do intervalo</span>
      <strong data-phase-clock>${formatSeconds(Math.ceil(phaseRemainingMs / 1000))}</strong>
      <div><span data-phase-bar style="width:${phasePercent}%"></span></div>
    </div>
  ` : "";
  const confirmLabel = localCareer
    ? (halftimeMode ? "Confirmar intervalo >>" : "Confirmar ajustes >>")
    : "Pronto";

  return `
    <div class="live-modal-backdrop">
      <section class="live-match-modal ${canAdjust ? "can-adjust" : "inspect-only"}" data-live-modal>
        <div class="live-modal-title">
          <div>
            <strong>${escapeHtml(title)}</strong>
            <span>${live.matchMinute}' - ${escapeHtml(live.period)} | ${escapeHtml(homeTeam?.shortName || "")} ${match.homeGoalsNow} x ${match.awayGoalsNow} ${escapeHtml(awayTeam?.shortName || "")}</span>
          </div>
          ${halftimeMode && userGame
            ? canAdjust
              ? `<button class="classic-button ready-action" type="submit" form="${escapeAttr(formId)}" ${canSubmitAdjustments ? "" : "disabled"}>${escapeHtml(confirmLabel)}</button>`
              : !localCareer && halftimeReady
                ? `<button class="classic-button ready-action is-ready" type="button" disabled>Pronto</button>`
                : ""
            : livePauseMode
            ? canAdjust
              ? `<button class="classic-button ready-action" type="submit" form="${escapeAttr(formId)}" ${canSubmitAdjustments ? "" : "disabled"}>${escapeHtml(confirmLabel)}</button>`
              : ""
            : `<button class="classic-button" type="button" data-close-live-modal>${canAdjust ? "Retomar" : "X"}</button>`}
        </div>
        ${pauseClock || phaseClock ? `<div class="live-modal-timer">${pauseClock || phaseClock}</div>` : ""}
        <div class="live-modal-score">
          ${teamMark(homeTeam, 48)}
          <strong>${match.homeGoalsNow} x ${match.awayGoalsNow}</strong>
          ${teamMark(awayTeam, 48)}
        </div>
        <div class="live-modal-body">
          ${!canAdjust ? `
            <div class="live-lineup-card">
              <h4>${escapeHtml(homeTeam?.shortName || homeTeam?.name || "Casa")}</h4>
              ${lineupInspectionList(homeTeam, homeManager)}
            </div>
            <div class="live-lineup-card">
              <h4>${escapeHtml(awayTeam?.shortName || awayTeam?.name || "Fora")}</h4>
              ${lineupInspectionList(awayTeam, awayManager)}
            </div>
          ` : ""}
          ${!localCareer && livePauseMode && userGame && !canEditLivePause ? `
            <div class="live-pause-ready-panel ${pauseReady ? "is-ready" : ""}">
              <strong>${pauseReady ? "Voce esta pronto." : "Seu tempo acabou."}</strong>
              <p>${pauseReady
                ? "A partida volta quando todos estiverem prontos ou sem tempo. Para mexer, remova o pronto e seu relogio comeca a contar."
                : "Nao ha tempo de pausa disponivel para novas alteracoes nesta partida."}</p>
              <div class="live-pause-actions">
                <button class="classic-button" type="button" data-live-ready="edit" ${canStartLiveEdit ? "" : "disabled"}>Editar</button>
                <button class="classic-button ready-action ${pauseReady ? "is-ready" : ""}" type="button" data-live-ready="ready" ${pauseReady ? "disabled" : ""}>Pronto</button>
              </div>
            </div>
          ` : ""}
          ${!localCareer && halftimeMode && userGame && halftimeReady ? `
            <div class="live-pause-ready-panel is-ready">
              <strong>Voce esta pronto no intervalo.</strong>
              <p>A partida volta automaticamente quando todos os tecnicos estiverem prontos ou quando o tempo terminar.</p>
              <div class="live-pause-actions">
                <button class="classic-button ready-action is-ready" type="button" disabled>Pronto</button>
              </div>
            </div>
          ` : ""}
          ${canAdjust ? `
            <form class="live-adjust-form" id="${escapeAttr(formId)}" data-live-adjust-form data-live-adjust-mode="${escapeAttr(mode)}">
              <div class="live-limits">
                <span>Trocas: <strong>${Number(ownManager?.substitutionsUsed || 0)}/${Number(ownManager?.maxSubstitutions || 5)}</strong></span>
                <span>Paradas: <strong>${Number(ownManager?.substitutionWindowsUsed || 0)}/${Number(ownManager?.maxSubstitutionWindows || 3)}</strong>${mode === "halftime" ? " (intervalo nao conta)" : ""}</span>
                ${!localCareer && livePauseMode ? `<span>Tempo: <strong data-live-pause-clock-inline>${formatLivePauseTime(pauseRemainingMs)}</strong></span>` : ""}
                ${!localCareer && halftimeMode ? `<span>Tempo: <strong data-phase-clock>${formatSeconds(Math.ceil(phaseRemainingMs / 1000))}</strong></span>` : ""}
              </div>
              ${liveAdjustmentBoard(ownTeam, ownManager, currentLineup, bench)}
              <div class="substitution-grid">
                ${substitutionRows(currentLineup, bench, remainingSubs)}
              </div>
              <div class="live-tactics-grid">
                ${classicSelect("formation", "Formacao", labels.formation, state.viewer?.halftimePlan?.formation || state.viewer?.plan?.formation || "433")}
                ${classicSelect("style", "Estilo", labels.style, state.viewer?.halftimePlan?.style || state.viewer?.plan?.style || "possession")}
                ${classicSelect("focus", "Marcacao", labels.focus, state.viewer?.halftimePlan?.focus || state.viewer?.plan?.focus || "balance")}
                ${penaltyTakerSelect(ownTeam, currentLineup.map((player) => player.id))}
                <label>
                  Intensidade:
                  <input type="range" name="intensity" min="1" max="5" step="1" value="${Number(state.viewer?.halftimePlan?.intensity || state.viewer?.plan?.intensity || 3)}" />
                </label>
              </div>
              <p class="live-adjust-note">So os titulares em campo e o banco relacionado antes da partida podem ser usados aqui.</p>
              <div class="live-pause-actions">
                ${!localCareer && livePauseMode ? `<button class="classic-button ready-action" type="button" data-live-ready="ready">Pronto sem alterar</button>` : ""}
                <button class="classic-button ready-action" type="submit" ${canSubmitAdjustments ? "" : "disabled"}>${escapeHtml(confirmLabel)}</button>
              </div>
            </form>
          ` : !livePauseMode && !(halftimeMode && userGame && halftimeReady) ? `
            <div class="live-inspect-note">Visualizacao apenas. O tempo continua correndo para jogos que nao sao do seu time.</div>
          ` : ""}
        </div>
      </section>
    </div>
  `;
}

function formatLivePauseTime(ms) {
  const seconds = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
  return `${seconds}s`;
}

function bindLiveOverlay(live) {
  gameView.querySelectorAll("[data-live-ready]").forEach((button) => {
    button.addEventListener("click", async () => {
      const wantsEdit = button.dataset.liveReady === "edit";
      button.disabled = true;
      button.classList.add("is-pending");
      if (!wantsEdit) {
        button.classList.add("is-ready");
        button.textContent = "Pronto";
      }
      const ok = await postAction("live-ready", { ready: !wantsEdit });
      if (ok) {
        liveInspectionMode = wantsEdit ? "adjust" : liveInspectionMode;
        render();
      } else {
        button.disabled = false;
        button.classList.remove("is-pending");
        if (!wantsEdit) {
          button.classList.remove("is-ready");
        }
      }
    });
  });

  gameView.querySelector("[data-close-live-modal]")?.addEventListener("click", async () => {
    const pausedByViewer = state.phase === "live" && state.livePaused && state.livePauseManagerId === state.viewer?.id;
    if (pausedByViewer) {
      await postAction("live-resume", {});
    }
    liveInspectionMatchIndex = null;
    liveInspectionMode = "inspect";
    renderLiveMatch();
  });

  gameView.querySelector("[data-live-adjust-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const substitutions = liveSubstitutionsFromForm(form);
    const action = formElement.dataset.liveAdjustMode === "halftime" ? "halftime" : "live-adjust";
    const ok = await postAction(action, {
      substitutions,
      lineupPositions: liveLineupPositionsFromForm(form),
      plan: {
        formation: form.get("formation"),
        style: form.get("style"),
        focus: form.get("focus"),
        intensity: Number(form.get("intensity"))
      },
      penaltyTakerId: form.get("penaltyTakerId")
    });
    if (ok) {
      if (action === "halftime" && !isLocalCareer()) {
        liveInspectionMode = "halftime";
        render();
        return;
      }
      liveInspectionMatchIndex = null;
      liveInspectionMode = "inspect";
      render();
    }
  });
  bindLiveAdjustmentBoard(gameView.querySelector("[data-live-adjust-form]"));
}

function liveSubstitutionsFromForm(form) {
  const outIds = form.getAll("outId").map((value) => String(value || ""));
  const inIds = form.getAll("inId").map((value) => String(value || ""));
  const substitutions = [];
  const usedIn = new Set();
  const usedOut = new Set();
  outIds.forEach((outId, index) => {
    const inId = inIds[index] || "";
    if (!outId || !inId || outId === inId || usedIn.has(inId) || usedOut.has(outId)) {
      return;
    }
    usedOut.add(outId);
    usedIn.add(inId);
    substitutions.push({ outId, inId });
  });
  return substitutions;
}

function liveLineupPositionsFromForm(form) {
  const raw = String(form.get("lineupPositions") || "{}");
  try {
    return normalizeClientLineupPositions(JSON.parse(raw));
  } catch {
    return {};
  }
}

function substitutionRows(lineup, bench, remainingSubs) {
  const rows = Math.max(1, Math.min(5, remainingSubs || 1));
  if (!bench.length || remainingSubs <= 0) {
    return `<p>Sem trocas disponiveis.</p>`;
  }
  return Array.from({ length: rows }, (_, index) => `
    <div class="substitution-row">
      <span>${index + 1}</span>
      <label>Sai
        <select name="outId">
          <option value="">Sem troca</option>
          ${lineup.map((player) => `<option value="${escapeAttr(player.id)}">${escapeHtml(player.name)} - ${playerRole(player.position)}</option>`).join("")}
        </select>
      </label>
      <label>Entra
        <select name="inId">
          <option value="">Escolha</option>
          ${bench.map((player) => `<option value="${escapeAttr(player.id)}">${escapeHtml(player.name)} - ${playerRole(player.position)} F:${player.quality}</option>`).join("")}
        </select>
      </label>
    </div>
  `).join("");
}

function liveAdjustmentBoard(team, manager, lineup, bench) {
  if (!team || !lineup.length) {
    return "";
  }
  const formation = manager?.halftimePlan?.formation || manager?.plan?.formation || "433";
  const layout = formationSlots(formation);
  const savedPositions = normalizeClientLineupPositions(manager?.lineupPositions || state.viewer?.lineupPositions);
  const livePositions = {};
  const playerNodes = lineup.map((player, index) => {
    const fallback = layout[index] || ["M", 50, 50];
    const saved = savedPositions[player.id];
    const position = normalizePitchPosition(player, saved?.x ?? fallback[1], saved?.y ?? fallback[2]);
    livePositions[player.id] = position;
    const outOfPosition = playerOutOfPitchZone(player, position);
    return `
      <button class="live-field-player ${outOfPosition ? "is-out-of-position" : ""}" type="button" style="--x:${position.x}%;--y:${position.y}%" data-live-out-id="${escapeAttr(player.id)}" data-live-player-position="${escapeAttr(player.position)}" data-live-pitch-player draggable="${player.position === "GOL" ? "false" : "true"}" title="${escapeAttr(player.name)}">
        ${playerShirt(player, true)}
        <span>${escapeHtml(player.name.split(" ").slice(0, 2).join(" "))}</span>
        <small>F:${Number(player.quality || 0)} ${energyInline(player.fitness)}</small>
      </button>
    `;
  }).join("");
  const reserveNodes = bench.map((player) => `
    <button class="live-reserve-player" type="button" data-live-in-id="${escapeAttr(player.id)}" title="${escapeAttr(player.name)}">
      ${playerShirt(player, false)}
      <span>${escapeHtml(player.name.split(" ").slice(0, 2).join(" "))}</span>
      <small>${playerRole(player.position)} F:${Number(player.quality || 0)} ${energyInline(player.fitness)}</small>
    </button>
  `).join("");

  return `
    <div class="live-adjust-board" data-live-adjust-board>
      <input type="hidden" name="lineupPositions" value="${escapeAttr(JSON.stringify(livePositions))}" data-live-positions-payload>
      <section class="live-adjust-pitch-panel">
        <h4>${escapeHtml(team.shortName || team.name)} em campo</h4>
        <div class="live-adjust-pitch" data-live-pitch>
          <div class="pitch-zone pitch-zone-attack" aria-hidden="true"></div>
          <div class="pitch-zone pitch-zone-midfield" aria-hidden="true"></div>
          <div class="pitch-zone pitch-zone-defense" aria-hidden="true"></div>
          ${playerNodes}
        </div>
      </section>
      <section class="live-adjust-bench-panel">
        <div class="live-adjust-bench-title">
          <h4>Banco relacionado</h4>
          <span data-live-adjust-status>Selecione uma troca.</span>
        </div>
        <div class="live-adjust-reserves">
          ${reserveNodes || "<p>Sem banco relacionado.</p>"}
        </div>
      </section>
    </div>
  `;
}

function bindLiveAdjustmentBoard(formElement) {
  if (!formElement) {
    return;
  }
  const rows = Array.from(formElement.querySelectorAll(".substitution-row"));
  const fieldButtons = Array.from(formElement.querySelectorAll("[data-live-out-id]"));
  const reserveButtons = Array.from(formElement.querySelectorAll("[data-live-in-id]"));
  const status = formElement.querySelector("[data-live-adjust-status]");
  const pitch = formElement.querySelector("[data-live-pitch]");
  const positionsInput = formElement.querySelector("[data-live-positions-payload]");
  let livePositions = {};
  try {
    livePositions = normalizeClientLineupPositions(JSON.parse(positionsInput?.value || "{}"));
  } catch {
    livePositions = {};
  }
  const writeLivePositions = () => {
    if (positionsInput) {
      positionsInput.value = JSON.stringify(livePositions);
    }
  };
  const updateLiveFieldPosition = (button, point) => {
    const player = { position: button.dataset.livePlayerPosition || "" };
    const normalized = normalizePitchPosition(player, point.x, point.y);
    livePositions[button.dataset.liveOutId] = normalized;
    button.style.setProperty("--x", `${normalized.x}%`);
    button.style.setProperty("--y", `${normalized.y}%`);
    button.classList.toggle("is-out-of-position", playerOutOfPitchZone(player, normalized));
    writeLivePositions();
  };
  if (pitch) {
    fieldButtons.forEach((button) => {
      const playerId = button.dataset.liveOutId;
      if (!playerId || button.dataset.livePlayerPosition === "GOL") {
        return;
      }
      button.addEventListener("dragstart", (event) => {
        event.dataTransfer?.setData("text/plain", playerId);
      });
      button.addEventListener("pointerdown", (event) => {
        if (event.button !== undefined && event.button !== 0) {
          return;
        }
        const startX = event.clientX;
        const startY = event.clientY;
        let moved = false;
        button.classList.add("is-dragging");
        const move = (moveEvent) => {
          moveEvent.preventDefault();
          if (Math.abs(moveEvent.clientX - startX) > 3 || Math.abs(moveEvent.clientY - startY) > 3) {
            moved = true;
          }
          updateLiveFieldPosition(button, pitchPointFromEvent(moveEvent, pitch));
        };
        const up = (upEvent) => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          button.classList.remove("is-dragging");
          if (moved) {
            updateLiveFieldPosition(button, pitchPointFromEvent(upEvent, pitch));
            button.dataset.wasLiveDrag = "1";
            window.setTimeout(() => {
              button.dataset.wasLiveDrag = "";
            }, 180);
          }
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up, { once: true });
      });
    });
  }
  if (!rows.length) {
    return;
  }
  let activeRow = rows[0];

  const rowSelect = (row, name) => row?.querySelector(`select[name="${name}"]`);
  const selectRow = (row) => {
    activeRow = row || rows[0];
    rows.forEach((item) => item.classList.toggle("is-active", item === activeRow));
  };
  const firstAvailableRow = (fieldName) => rows.find((row) => !rowSelect(row, fieldName)?.value) || rows[0];
  const selectedValues = (name) => new Set(rows.map((row) => rowSelect(row, name)?.value).filter(Boolean));

  const syncBoardState = () => {
    const usedOut = selectedValues("outId");
    const usedIn = selectedValues("inId");
    fieldButtons.forEach((button) => {
      const selected = usedOut.has(button.dataset.liveOutId);
      button.classList.toggle("is-selected", selected);
      button.classList.toggle("is-active", rowSelect(activeRow, "outId")?.value === button.dataset.liveOutId);
    });
    reserveButtons.forEach((button) => {
      const selected = usedIn.has(button.dataset.liveInId);
      button.classList.toggle("is-selected", selected);
      button.classList.toggle("is-active", rowSelect(activeRow, "inId")?.value === button.dataset.liveInId);
    });
    if (status) {
      const outText = rowSelect(activeRow, "outId")?.selectedOptions?.[0]?.textContent || "Sem troca";
      const inText = rowSelect(activeRow, "inId")?.selectedOptions?.[0]?.textContent || "Escolha";
      status.textContent = `${outText} -> ${inText}`;
    }
  };

  rows.forEach((row) => {
    row.addEventListener("click", () => {
      selectRow(row);
      syncBoardState();
    });
    row.querySelectorAll("select").forEach((select) => {
      select.addEventListener("change", () => {
        selectRow(row);
        syncBoardState();
      });
    });
  });

  fieldButtons.forEach((button) => {
    button.addEventListener("click", (event) => {
      if (button.dataset.wasLiveDrag === "1") {
        event.preventDefault();
        button.dataset.wasLiveDrag = "";
        return;
      }
      const row = rowSelect(activeRow, "outId")?.value ? firstAvailableRow("outId") : activeRow;
      selectRow(row);
      const outSelect = rowSelect(activeRow, "outId");
      if (outSelect) {
        outSelect.value = button.dataset.liveOutId || "";
      }
      syncBoardState();
    });
  });

  reserveButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const currentIn = rowSelect(activeRow, "inId")?.value;
      const usedIn = selectedValues("inId");
      if (usedIn.has(button.dataset.liveInId) && currentIn !== button.dataset.liveInId) {
        if (status) {
          status.textContent = "Reserva ja escolhido em outra troca.";
        }
        return;
      }
      if (!rowSelect(activeRow, "outId")?.value) {
        const rowWithOut = rows.find((row) => rowSelect(row, "outId")?.value && !rowSelect(row, "inId")?.value);
        if (rowWithOut) {
          selectRow(rowWithOut);
        }
      }
      if (!rowSelect(activeRow, "outId")?.value) {
        if (status) {
          status.textContent = "Escolha primeiro quem sai.";
        }
        return;
      }
      const inSelect = rowSelect(activeRow, "inId");
      if (inSelect) {
        inSelect.value = button.dataset.liveInId || "";
      }
      syncBoardState();
    });
  });

  selectRow(activeRow);
  syncBoardState();
}

function lineupInspectionList(team, manager) {
  const lineup = matchLineupPlayers(team, manager);
  const bench = matchBenchPlayers(team, manager, lineup);
  return `
    <div class="mini-lineup-list">
      ${lineup.map((player) => `<span>${playerRole(player.position)} - ${escapeHtml(player.name)} <strong>${player.quality}</strong></span>`).join("") || "<span>Escalacao nao definida.</span>"}
    </div>
    <h5>Banco</h5>
    <div class="mini-bench-list">
      ${bench.map((player) => `<span>${playerRole(player.position)} ${escapeHtml(player.name)}</span>`).join("") || "<span>Sem banco relacionado.</span>"}
    </div>
  `;
}

function managerForTeam(teamId) {
  return (state?.managers || []).find((manager) => manager.teamId === teamId) || null;
}

function matchLineupPlayers(team, manager) {
  if (!team) {
    return [];
  }
  const ids = Array.isArray(manager?.lineup) && manager.lineup.length
    ? manager.lineup
    : preferredLineup(team, manager?.plan?.formation || "433");
  return ids.map((id) => team.squad.find((player) => player.id === id)).filter(Boolean).slice(0, 11);
}

function matchBenchPlayers(team, manager, lineupPlayersList = []) {
  if (!team) {
    return [];
  }
  const lineupIds = new Set(lineupPlayersList.map((player) => player.id));
  const benchIds = Array.isArray(manager?.matchBench) ? manager.matchBench : [];
  const bench = benchIds
    .map((id) => team.squad.find((player) => player.id === id))
    .filter((player) => player && !lineupIds.has(player.id) && clientPlayerAvailable(player));
  if (bench.length) {
    return bench.slice(0, 12);
  }
  return team.squad
    .filter((player) => !lineupIds.has(player.id) && clientPlayerAvailable(player))
    .sort((a, b) => b.quality - a.quality)
    .slice(0, 12);
}

function liveCompetitionBlock(live) {
  const matches = live.matches || [];
  if (!matches.length) {
    return "";
  }
  if (isStateLive(live)) {
    const divisions = ["A", "B"].filter((division) => matches.some((match) => (match.division || "A") === division));
    return divisions.map((division) => liveDivisionBlock(division, live)).join("");
  }
  if (isBrasileiraoLive(live)) {
    const divisions = ["A", "B", "C", "D"].filter((division) => matches.some((match) => (match.division || "A") === division));
    return divisions.map((division) => liveDivisionBlock(division, live)).join("");
  }
  const stageText = stageLabel(live.stage);
  const label = stageText
    ? `${escapeHtml(live.competitionName || "Competicao")} - ${escapeHtml(stageText)}`
    : `${escapeHtml(live.competitionName || "Competicao")} - ${live.competitionRound || live.round}a rodada`;
  return `
    <div class="live-division-block">
      <h4>${label}</h4>
      ${matches.map((match) => liveMatchRow(match, live)).join("")}
    </div>
  `;
}

function isBrasileiraoLive(live) {
  const competitionId = String(live?.competitionId || "");
  const familyId = String(live?.familyId || "");
  return familyId === "brasileirao" || competitionId === "brasileirao" || competitionId.startsWith("brasileirao-");
}

function isStateLive(live) {
  const competitionId = String(live?.competitionId || "");
  const familyId = String(live?.familyId || "");
  return familyId === "estaduais" || competitionId === "estaduais" || competitionId.startsWith("estadual-");
}

function stateLiveCompetitionName(live, match) {
  const source = match?.competitionName || live?.competitionName || "Estadual";
  return source
    .replace(/\s+Serie\s+[AB]\d?$/i, "")
    .replace(/\s+Série\s+[AB]\d?$/i, "")
    .trim() || source;
}

function stageLabel(stage) {
  return {
    "serie-a-league": "",
    "serie-b-league": "",
    "serie-c-first": "1a fase",
    "serie-c-phase2": "Quadrangular",
    "serie-c-final": "Final",
    "serie-b-playoff": "Playoff de acesso",
    "serie-d-group": "Grupos",
    "serie-d-r64": "2a fase",
    "serie-d-r32": "3a fase",
    "serie-d-r16": "Oitavas",
    "serie-d-qf": "Quartas",
    "serie-d-sf": "Semifinal",
    "serie-d-access-playoff": "Playoff de acesso",
    "serie-d-final": "Final",
    "copa-brasil-r1": "1a fase",
    "copa-brasil-r2": "2a fase",
    "copa-brasil-r3": "3a fase",
    "copa-brasil-r4": "4a fase",
    "copa-brasil-r5": "5a fase",
    "copa-brasil-r64": "1a fase",
    "copa-brasil-r32": "2a fase",
    "copa-brasil-r16": "Oitavas",
    "copa-brasil-qf": "Quartas",
    "copa-brasil-sf": "Semifinal",
    "copa-brasil-final": "Final",
    "copa-verde-group": "Grupos",
    "copa-verde-r16": "Oitavas",
    "copa-verde-qf": "Quartas",
    "copa-verde-sf": "Semifinal",
    "copa-verde-final": "Final",
    "copa-nordeste-group": "Grupos",
    "copa-nordeste-qf": "Quartas",
    "copa-nordeste-sf": "Semifinal",
    "copa-nordeste-final": "Final",
    "supercopa-brasil-final": "Final"
  }[stage] || "";
}

function liveDivisionBlock(division, live) {
  const matches = (live.matches || []).filter((match) => (match.division || "A") === division);
  if (!matches.length) {
    return "";
  }
  const hideNonHumanDivisions = state.settings?.hideNational === "yes";
  if (hideNonHumanDivisions && !matches.some((match) => match.homeTeamId === state.viewer?.teamId || match.awayTeamId === state.viewer?.teamId)) {
    return "";
  }
  const title = isStateLive(live)
    ? `${stateLiveCompetitionName(live, matches[0])} Serie ${division} - ${live.competitionRound || live.round}a rodada`
    : `Brasileirao Serie ${division} - ${live.competitionRound || live.round}a rodada`;
  return `
    <div class="live-division-block">
      <h4>${escapeHtml(title)}</h4>
      ${matches.map((match) => liveMatchRow(match, live)).join("")}
    </div>
  `;
}

function liveMatchRow(match, live) {
  const events = importantLiveEvents(match.visibleEvents || []).slice(0, 2);
  const userGame = match.homeTeamId === state.viewer?.teamId || match.awayTeamId === state.viewer?.teamId;
  const selected = Number(liveInspectionMatchIndex) === Number(match.matchIndex) || Number(live.pauseMatchIndex) === Number(match.matchIndex);
  return `
    <button class="live-row ${userGame ? "is-user-match" : ""} ${selected ? "is-selected" : ""}" type="button" data-live-match="${match.matchIndex}">
      <div class="venue">${escapeHtml(match.stadium)} | ${Number(match.capacity || 0).toLocaleString("pt-BR")}</div>
      <div class="live-team home" style="--team-color:${escapeAttr(match.homeTeamColors?.[0] || "#ffffff")}">${escapeHtml(match.homeTeamName)}</div>
      <div class="live-score">${match.homeGoalsNow}</div>
      <div class="live-score">${match.awayGoalsNow}</div>
      <div class="live-team away" style="--team-color:${escapeAttr(match.awayTeamColors?.[0] || "#ffffff")}">${escapeHtml(match.awayTeamName)}</div>
      <div class="row-events">
        ${events.length ? events.map(liveEventItem).join("") : `<span>${live.matchMinute}' jogo em andamento</span>`}
      </div>
    </button>
  `;
}

function importantLiveEvents(events) {
  const importantTypes = new Set(["goal", "penalty-goal", "penalty-miss", "yellow", "red", "injury", "substitution"]);
  return events
    .filter((event) => importantTypes.has(event.type))
    .sort((a, b) => b.minute - a.minute);
}

function liveEventItem(event) {
  return `
    <div class="live-event ${event.type}">
      <span>${event.minute}'</span>
      <strong>${escapeHtml(event.text)}</strong>
    </div>
  `;
}

function renderResults() {
  const resultMatch = userMatch(state.lastResult) || state.lastResult?.matches?.[0];
  const resultCompetition = competitionForMatch(state.lastResult, resultMatch);
  const resultCompetitionName = fixtureDisplayName(state.lastResult || {}, resultMatch || {});
  const resultRoundLabel = roundLabelForFixture(state.lastResult || {}, resultMatch || {}, state.currentRound);
  const homeTeam = teamByIdClient(resultMatch?.homeTeamId);
  const awayTeam = teamByIdClient(resultMatch?.awayTeamId);
  const events = resultMatch?.events || [];
  gameView.innerHTML = `
    ${onlinePhaseStatus()}
    <section class="postmatch-screen">
      <div class="results-list">
        <label>
          Pais
          <select><option>Brasil</option></select>
        </label>
        <div class="compact-results">
          ${state.lastResult?.matches?.map(compactResultRow).join("") || ""}
        </div>
      </div>
      <div class="postmatch-main">
        <div class="final-score-card">
          ${teamMark(homeTeam, 72)}
          <strong>${resultMatch ? `${resultMatch.homeGoals} x ${resultMatch.awayGoals}` : "0 x 0"}</strong>
          ${teamMark(awayTeam, 72)}
        </div>
        <div class="postmatch-columns">
          <div class="rating-column">
            <h3>${escapeHtml(homeTeam?.shortName || homeTeam?.name || "Casa")}</h3>
            ${playerRatings(homeTeam, true)}
          </div>
          <div class="match-details">
            <div class="stadium-card">
              <strong>${escapeHtml(resultMatch?.stadium || homeTeam?.stadium || "Estadio")}</strong>
              <span>${Number(resultMatch?.capacity || homeTeam?.capacity || 0).toLocaleString("pt-BR")}</span>
              <span>${escapeHtml(resultMatch?.revenue ? `R$ ${resultMatch.revenue}` : "Renda pendente")}</span>
            </div>
            <div class="details-block">
              <h3>Gols</h3>
              ${events.filter((event) => event.type === "goal" || event.type === "penalty-goal").map(eventChip).join("") || "<p>Sem gols.</p>"}
            </div>
            <div class="details-block">
              <h3>Cartoes</h3>
              ${events.filter((event) => event.type === "yellow").slice(0, 4).map(eventChip).join("") || "<p>Sem cartoes.</p>"}
            </div>
            <div class="stat-comparison">
              ${postmatchStats(resultMatch)}
            </div>
          </div>
          <div class="rating-column away">
            <h3>${escapeHtml(awayTeam?.shortName || awayTeam?.name || "Fora")}</h3>
            ${playerRatings(awayTeam, false)}
          </div>
        </div>
        <div class="postmatch-footer">
        <div class="button-row">
            <button class="classic-button icon-only" type="button" data-results-options>Opcoes</button>
            <button class="classic-button icon-only" type="button" data-results-screen>Tela</button>
            <button class="classic-button icon-only" type="button" data-results-coach>Tecnico</button>
        </div>
          <button class="classic-button" type="button" data-next-round ${!isLocalCareer() && state.viewer?.acknowledgedResults ? "disabled" : ""}>${isLocalCareer() ? (state.currentRound >= state.totalRounds ? "Encerrar" : "Continuar >>") : (state.viewer?.acknowledgedResults ? "Pronto enviado" : "Pronto")}</button>
        </div>
      </div>
      <aside class="postmatch-table">
        <div class="section-header">
          <div>
            <h3>Classificacao</h3>
            <p>${escapeHtml(resultCompetitionName)} - depois de ${escapeHtml(resultRoundLabel)}</p>
          </div>
        </div>
        ${resultCompetition ? standingsTable(competitionStandingsRows(resultCompetition), resultCompetition) : standingsTable()}
      </aside>
    </section>
  `;

  gameView.querySelector("[data-next-round]")?.addEventListener("click", async () => {
    localScreen = "team";
    await postAction("next", {});
  });
  gameView.querySelector("[data-results-options]")?.addEventListener("click", () => {
    localScreen = "opcoes";
    renderAgendaScreen("opcoes");
  });
  gameView.querySelector("[data-results-screen]")?.addEventListener("click", () => {
    showNotice("Tela de resultados principal ativa.");
  });
  gameView.querySelector("[data-results-coach]")?.addEventListener("click", () => {
    localScreen = "tecnicos";
    renderAgendaScreen("tecnicos");
  });
}

function renderFinished() {
  if (state.lastSeasonSummary) {
    renderSeasonSummary();
    return;
  }
  const champion = state.standings[0];
  gameView.innerHTML = `
    ${metrics()}
    <div class="split-grid">
      <section>
        <div class="panel">
          <span class="eyebrow">Campeao</span>
          <h3>${escapeHtml(champion?.team?.name || "Sem campeao")}</h3>
          <p>${escapeHtml(champion?.manager?.coachName || champion?.manager?.managerName || "")} terminou com ${champion?.points || 0} pontos.</p>
        </div>
        <div class="section-header">
          <div>
            <h3>Classificacao final</h3>
            <p>Campanha completa</p>
          </div>
        </div>
        ${standingsTable()}
      </section>
      <section>
        <div class="section-header">
          <div>
            <h3>Linha do tempo</h3>
            <p>Eventos finais</p>
          </div>
        </div>
        ${eventList()}
      </section>
    </div>
  `;
}

function metrics() {
  return `
    <div class="dashboard-grid">
      <div class="metric-card"><span>${isLocalCareer() ? "Modo" : "Sala"}</span><strong>${isLocalCareer() ? "Local" : state.code}</strong></div>
      <div class="metric-card"><span>Calendario</span><strong>${state.currentRound || 0}/${state.totalRounds || 0}</strong></div>
      <div class="metric-card"><span>Jogadores</span><strong>${playerCountLabel()}</strong></div>
      <div class="metric-card"><span>Etapa</span><strong>${state.phaseLabel}</strong></div>
    </div>
  `;
}

function playerCountLabel() {
  if (!state) {
    return "0/0";
  }

  if (isLocalCareer()) {
    return "1 tecnico";
  }

  return `${state.humanManagerCount}/${state.settings.maxPlayers}`;
}

function isLocalCareer() {
  return state?.settings?.mode === "local" || state?.settings?.mode === "solo";
}

function timingSummary() {
  const settings = state?.settings || {};
  return `time ${settings.setupSeconds || 0}s, metas ${settings.goalSeconds || 0}s, escalacao ${settings.planningSeconds || 0}s, intervalo ${settings.halftimeSeconds || 0}s, pausa ${settings.tacticalPauseSeconds || 0}s`;
}

function onlineSettingsForm(editable = false) {
  const settings = state.settings;
  const disabled = editable ? "" : "disabled";
  return `
    <form class="settings-form online-settings-form ${editable ? "is-editable" : "is-readonly"}" data-settings-form>
      <div class="section-header compact-header">
        <div>
          <h3>Tempos da sala</h3>
          <p>${editable ? "Somente o dono altera durante o campeonato. Digite em segundos: 120 = 2 min." : "Configuracoes oficiais definidas pelo dono da sala."}</p>
        </div>
        ${editable ? `<button class="ghost-button" type="submit">Salvar</button>` : ""}
      </div>
      <div class="time-settings-grid">
        ${timeNumber("setupSeconds", "Escolha dos times", settings.setupSeconds, editable)}
        ${timeNumber("goalSeconds", "Definicao de metas", settings.goalSeconds, editable)}
        ${timeNumber("planningSeconds", "Escalacao da rodada", settings.planningSeconds, editable)}
        ${timeNumber("halftimeSeconds", "Intervalo", settings.halftimeSeconds, editable)}
        ${timeNumber("resultsSeconds", "Resultados", settings.resultsSeconds, editable)}
        ${timeNumber("tacticalPauseSeconds", "Pausa tecnica", settings.tacticalPauseSeconds, editable)}
        ${timeNumber("marketSeconds", "Tempo da janela", settings.marketSeconds, editable)}
        ${settings.marketMode === "free" ? "" : `
          <label class="time-number">
            <span>Janelas por temporada<em>${Number(settings.transferWindowCount || 3)}</em></span>
            <input type="number" name="transferWindowCount" min="1" max="8" step="1" value="${Number(settings.transferWindowCount || 3)}" ${disabled} />
            <small>janelas</small>
          </label>
        `}
      </div>
      <div class="form-row">
        <label>
          Paradas
          <select name="pauseCount" ${disabled}>
            ${[1, 2, 3, 4, 5].map((count) => `<option value="${count}" ${Number(settings.pauseCount || 3) === count ? "selected" : ""}>${count}</option>`).join("")}
          </select>
        </label>
        <label>
          Jogos sem humanos
          <select name="showNoHumanLeagues" ${disabled}>
            <option value="no" ${settings.showNoHumanLeagues !== "yes" ? "selected" : ""}>Simular rapido</option>
            <option value="yes" ${settings.showNoHumanLeagues === "yes" ? "selected" : ""}>Mostrar na tela</option>
          </select>
        </label>
      </div>
      <label>
        Retomar save online
        <select name="requireSameManagers" ${disabled}>
          <option value="yes" ${settings.requireSameManagers !== "no" ? "selected" : ""}>Exigir mesmos tecnicos online</option>
          <option value="no" ${settings.requireSameManagers === "no" ? "selected" : ""}>Permitir continuar faltando alguem</option>
        </select>
      </label>
      <label>
        Velocidade
        <select name="matchSpeed" ${disabled}>
          ${matchSpeedOption("slow", "Lento - 1 min (30/30)", settings.matchSpeed)}
          ${matchSpeedOption("normal", "Normal - 40s (20/20)", settings.matchSpeed)}
          ${matchSpeedOption("fast", "Rapido - 30s (15/15)", settings.matchSpeed)}
          ${matchSpeedOption("ultra", "Ultra rapido - 20s (10/10)", settings.matchSpeed)}
        </select>
      </label>
    </form>
  `;
}

function matchSpeedOption(value, label, current) {
  return `<option value="${value}" ${current === value ? "selected" : ""}>${label}</option>`;
}

function timeNumber(name, label, current, editable) {
  const value = normalizeSecondsValue(current, defaultOnlineSeconds(name));
  const disabled = editable ? "" : "disabled";
  return `
    <label class="time-number">
      <span>${label}<em>${formatSeconds(value)}</em></span>
      <input type="number" name="${name}" min="1" max="3600" step="1" value="${value}" ${disabled} />
      <small>segundos</small>
    </label>
  `;
}

function defaultOnlineSeconds(name) {
  const defaults = {
    setupSeconds: 90,
    goalSeconds: 45,
    planningSeconds: 120,
    halftimeSeconds: 30,
    resultsSeconds: 60,
    tacticalPauseSeconds: 30,
    marketSeconds: 180
  };
  return defaults[name] || 60;
}

function normalizeSecondsValue(value, fallback = 60) {
  return Math.max(1, Math.min(3600, Math.round(Number(value || fallback) || fallback)));
}

function secondsFromForm(form, name) {
  return normalizeSecondsValue(form.get(name), defaultOnlineSeconds(name));
}

function formatSeconds(seconds) {
  seconds = Math.max(0, Math.round(Number(seconds || 0)));
  if (seconds >= 60) {
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return rest ? `${minutes}m${String(rest).padStart(2, "0")}` : `${minutes} min`;
  }
  return `${seconds}s`;
}

function visibleManagers() {
  return (state?.managers || []).filter((manager) => !manager.isBot);
}

function viewerTeam() {
  return teamByIdClient(state?.viewer?.teamId);
}

function rememberedTeam() {
  return teamByIdClient(state?.viewer?.previousTeamId);
}

function activeTeamId() {
  return state?.viewer?.teamId || state?.viewer?.previousTeamId || "";
}

function teamByIdClient(teamId) {
  return (state?.availableTeams || []).find((team) => team.id === teamId) || null;
}

function confidenceForTeam(team, fallbackManager = null) {
  const manager = fallbackManager?.teamId === team?.id
    ? fallbackManager
    : managerForTeam(team?.id) || (state?.viewer?.teamId === team?.id ? state.viewer : null);
  return {
    board: Math.round(Number(manager?.boardConfidence ?? (team ? (Number(team.morale || 80) + Number(team.defense || 80)) / 2 : 80))),
    fans: Math.round(Number(manager?.fanConfidence ?? (team ? (Number(team.morale || 80) + Number(team.attack || 80)) / 2 : 80)))
  };
}

function careerSidebar() {
  const team = viewerTeam();
  const previous = rememberedTeam();
  const manager = state.viewer || {};
  const match = userMatch(state.currentFixture) || userMatch(state.lastResult);
  const opponent = opponentForMatch(match);
  const confidence = confidenceForTeam(team, manager);

  return `
    <div class="career-sidebar">
      <div class="career-identity">
        ${teamMark(team || previous, 58)}
        <div>
          <h3>${escapeHtml(team?.shortName || team?.name || "Sem clube")}</h3>
          <strong>${escapeHtml(manager.coachName || manager.managerName || "Tecnico")}</strong>
        </div>
      </div>
      <div class="money-line">R$ ${Number(team?.budget || 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} milhoes</div>
      <div class="league-line">${escapeHtml(matchCompetitionLine(state.currentFixture, match))}</div>
      <div class="confidence-grid">
        ${confidenceBar("Confianca diretoria", confidence.board)}
        ${confidenceBar("Confianca torcida", confidence.fans)}
      </div>
      ${notificationInbox(manager.notifications || [])}
      <div class="next-game-box">
        <h4>Proximo Jogo - ${match?.homeTeamId === team?.id ? "Casa" : "Fora"}</h4>
        <div>
          ${teamMark(opponent, 48)}
          <span>
            <strong>${escapeHtml(opponent?.shortName || opponent?.name || "A definir")}</strong>
            <small>${escapeHtml(matchCompetitionLine(state.currentFixture, match))}</small>
          </span>
        </div>
      </div>
      ${manager.dismissalReason ? `<div class="dismissal-note">${escapeHtml(manager.dismissalReason)}</div>` : ""}
      ${state.phase === "planning" && team ? `<button class="classic-button wide" type="button" data-open-lineup>Escalar Time</button>` : ""}
      ${!team ? `<button class="classic-button wide" type="button" data-jobs-shortcut>Central de Empregos</button>` : ""}
      ${state.phase === "planning" ? `<button class="ghost-button wide" type="button" data-open-team>Ver elenco</button>` : ""}
    </div>
  `;
}

function notificationInbox(notifications) {
  const items = (notifications || []).slice(0, 3);
  if (!items.length) {
    return "";
  }
  return `
    <div class="notification-inbox">
      <strong>Notificacoes</strong>
      ${items.map((item) => {
        const isJob = item.kind === "job-offer" || item.kind === "job-interest";
        return `
          <article class="notification-card ${isJob ? "is-mail" : ""} ${item.priority === "urgent" ? "is-urgent" : ""}">
            <span>${isJob ? "Email" : notificationKindLabel(item.kind)}</span>
            <b>${escapeHtml(item.title || "Aviso")}</b>
            <p>${escapeHtml(item.body || "")}</p>
            ${isJob ? `<button class="classic-button tiny" type="button" data-open-notification-jobs>Ver propostas</button>` : ""}
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function notificationKindLabel(kind) {
  return {
    transfer: "Mercado",
    coach: "Tecnico",
    pressure: "Pressao",
    supporters: "Torcida",
    dismissal: "Diretoria",
    career: "Carreira"
  }[kind] || "Aviso";
}

function renderSeasonSummary() {
  const summary = state.lastSeasonSummary || {};
  const competitions = summary.competitions || [];
  const mainCompetition = competitions.find((competition) => competition.id === "brasileirao-a") || competitions[0] || {};
  gameView.innerHTML = `
    ${metrics()}
    <section class="season-summary-screen">
      <div class="season-summary-hero">
        <div>
          <span class="eyebrow">Temporada ${summary.year || state.seasonYear || ""}</span>
          <h3>${escapeHtml(mainCompetition.champion?.name || "Temporada encerrada")}</h3>
          <p>${escapeHtml(mainCompetition.name || "Resumo geral")} finalizado. Seu clube continua sendo ${escapeHtml(viewerTeam()?.name || rememberedTeam()?.name || "o clube escolhido")}.</p>
        </div>
        <button class="classic-button" type="button" data-next-season>Iniciar proxima temporada >></button>
      </div>
      <div class="season-summary-grid">
        ${competitions.map(seasonCompetitionCard).join("") || `<div class="panel"><p>Nenhuma competicao finalizada.</p></div>`}
      </div>
      <div class="split-grid compact-split">
        <section>
          <div class="section-header"><div><h3>Premiacoes</h3><p>Destaques da temporada</p></div></div>
          ${seasonAwards(summary.awards || [])}
        </section>
        <section>
          <div class="section-header"><div><h3>Financeiro</h3><p>Premios, bilheteria e caixa</p></div></div>
          ${seasonFinancial(summary.financial || [])}
        </section>
      </div>
      <div class="section-header"><div><h3>Linha do tempo</h3><p>Historico salvo no jogo</p></div></div>
      ${eventList()}
    </section>
  `;

  gameView.querySelector("[data-next-season]")?.addEventListener("click", async () => {
    localScreen = "team";
    await postAction("next-season", {});
  });
}

function seasonCompetitionCard(competition) {
  const podium = competition.topFour || [];
  return `
    <article class="season-card">
      <div class="season-card-title">
        <strong>${escapeHtml(competition.name || "Competicao")}</strong>
        <span>${escapeHtml(competition.format || "")}</span>
      </div>
      <div class="info-grid">
        <span>Campeao</span><strong>${escapeHtml(competition.champion?.name || "-")}</strong>
        <span>Vice</span><strong>${escapeHtml(competition.runnerUp?.name || podium[1]?.name || "-")}</strong>
        <span>Terceiro</span><strong>${escapeHtml(competition.third?.name || podium[2]?.name || "-")}</strong>
        <span>Quarto</span><strong>${escapeHtml(competition.fourth?.name || podium[3]?.name || "-")}</strong>
      </div>
      ${competition.promoted?.length ? `<p><strong>Acesso:</strong> ${competition.promoted.map((team) => escapeHtml(team.name)).join(", ")}</p>` : ""}
      ${competition.relegated?.length ? `<p><strong>Rebaixados:</strong> ${competition.relegated.map((team) => escapeHtml(team.name)).join(", ")}</p>` : ""}
      ${competition.continental?.libertadores?.length ? `<p><strong>Libertadores:</strong> ${competition.continental.libertadores.map((team) => escapeHtml(team.name)).join(", ")}</p>` : ""}
      ${competition.continental?.sulamericana?.length ? `<p><strong>Sul-Americana:</strong> ${competition.continental.sulamericana.map((team) => escapeHtml(team.name)).join(", ")}</p>` : ""}
    </article>
  `;
}

function seasonAwards(awards) {
  const rows = Array.isArray(awards)
    ? awards
    : awards
      ? [
          { label: "Artilheiro", player: awards.topScorer?.player || "-", detail: awards.topScorer ? `${awards.topScorer.count} gols` : "" },
          { label: "Mais cartoes", player: awards.mostCards?.player || "-", detail: awards.mostCards ? `${awards.mostCards.count} cartoes` : "" },
          { label: "Melhor jogador", player: awards.bestPlayer?.player || "-", detail: awards.bestPlayer?.teamName || "" },
          { label: "Melhor goleiro", player: awards.bestGoalkeeper?.player || "-", detail: awards.bestGoalkeeper?.teamName || "" }
        ]
      : [];
  if (!rows.length) {
    return `<div class="empty-state"><p>Premiacoes serao geradas com as estatisticas completas.</p></div>`;
  }
  return `
    <div class="summary-list">
      ${rows.map((award) => `
        <div>
          <span>${escapeHtml(award.label || "Premio")}</span>
          <strong>${escapeHtml(award.player || award.team || "-")}</strong>
          <em>${escapeHtml(award.detail || "")}</em>
        </div>
      `).join("")}
    </div>
  `;
}

function seasonFinancial(financial) {
  const rows = Array.isArray(financial)
    ? financial
    : financial
      ? [
          { label: "Premiacao", value: financial.prizeMoney || "Sem premiacao" },
          { label: "Patrocinio estimado", value: `R$ ${Number(financial.sponsor || 0).toLocaleString("pt-BR")} mil` },
          { label: "Caixa atual", value: `R$ ${Number(financial.budget || 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` }
        ]
      : [];
  if (!rows.length) {
    return `<div class="empty-state"><p>Sem movimentacoes financeiras registradas.</p></div>`;
  }
  return `
    <div class="summary-list">
      ${rows.map((item) => `
        <div>
          <span>${escapeHtml(item.teamName || item.label || "Clube")}</span>
          <strong>${escapeHtml(item.value || `R$ ${Number(item.prizeMoney || 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi`)}</strong>
          <em>${escapeHtml(item.reason || "")}</em>
        </div>
      `).join("")}
    </div>
  `;
}

function confidenceBar(label, value) {
  return `
    <div class="confidence">
      <span>${label}:</span>
      <div><strong style="width: ${clientClamp(value, 1, 100)}%">${clientClamp(value, 1, 100)}%</strong></div>
    </div>
  `;
}

function userMatch(fixture) {
  const teamId = activeTeamId();
  if (!fixture?.matches || !teamId) {
    return null;
  }
  return fixture.matches.find((match) => match.homeTeamId === teamId || match.awayTeamId === teamId) || null;
}

function opponentForMatch(match) {
  const teamId = activeTeamId();
  if (!match || !teamId) {
    return null;
  }
  const isHome = match.homeTeamId === teamId;
  const opponentId = isHome ? match.awayTeamId : match.homeTeamId;
  const registeredTeam = teamByIdClient(opponentId);
  if (registeredTeam) {
    return registeredTeam;
  }

  const fallbackName = isHome
    ? match.awayTeamName || match.awayName || match.awayTeam || ""
    : match.homeTeamName || match.homeName || match.homeTeam || "";
  const fallbackColors = isHome ? match.awayTeamColors : match.homeTeamColors;
  const name = fallbackName || "A definir";
  return {
    id: opponentId || "",
    name,
    shortName: name,
    badgeText: teamInitials({ name }),
    colors: Array.isArray(fallbackColors) && fallbackColors.length ? fallbackColors : ["#111111", "#ffffff"]
  };
}

function matchCompetitionLine(fixture, match) {
  if (!fixture || !match) {
    return "Sem jogo marcado";
  }
  return `${fixtureDisplayName(fixture, match)} - ${roundLabelForFixture(fixture, match, state?.currentRound || 1)}`;
}

function competitionForMatch(fixture = {}, match = {}) {
  const competitionId = match?.competitionId || fixture?.competitionId || "";
  const fallbackId = fixture?.competitionId || match?.competitionId || "";
  const competitions = state?.competitions || [];
  return competitions.find((item) => item.id === competitionId)
    || competitions.find((item) => item.id === fallbackId)
    || null;
}

function fixtureDisplayName(fixture = {}, match = {}) {
  const competition = competitionForMatch(fixture, match);
  const competitionId = String(match?.competitionId || fixture?.competitionId || competition?.id || "");
  const familyId = match?.familyId || fixture?.familyId || competition?.familyId || "";
  const division = match?.division || fixture?.division || competition?.standingsKey || "";

  if (familyId === "brasileirao" || competitionId === "brasileirao" || competitionId.startsWith("brasileirao-")) {
    return `Brasileirao Serie ${division || "A"}`;
  }

  if (familyId === "estaduais" || competitionId === "estaduais" || competitionId.startsWith("estadual-")) {
    return match?.competitionName || competition?.name || fixture?.competitionName || stateCompetitionNameFromId(competitionId);
  }

  return match?.competitionName
    || competition?.name
    || fixture?.competitionName
    || fixture?.familyName
    || "Competicao";
}

function stateCompetitionNameFromId(competitionId) {
  const parts = String(competitionId || "").match(/^estadual-[a-z]{2}-([ab])$/i);
  if (!parts) {
    return "Estadual";
  }
  return `Estadual Serie ${parts[1].toUpperCase()}`;
}

function roundLabelForFixture(fixture = {}, match = null, fallbackRound = 1) {
  const stage = fixtureStageLabel(match?.stage || fixture?.stage || "");
  if (stage) {
    return stage;
  }
  return `${match?.competitionRound || fixture?.competitionRound || fixture?.round || fallbackRound}a rodada`;
}

function fixtureStageLabel(stage) {
  const labelsByStage = {
    "serie-a-league": "",
    "serie-b-league": "",
    "serie-c-first": "1a fase",
    "serie-c-phase2": "Quadrangular",
    "serie-c-final": "Final",
    "serie-d-group": "Fase de grupos",
    "serie-d-r64": "2a fase",
    "serie-d-r32": "3a fase",
    "serie-d-r16": "Oitavas",
    "serie-d-qf": "Quartas",
    "serie-d-sf": "Semifinal",
    "serie-d-access-playoff": "Playoff de acesso",
    "serie-d-final": "Final",
    "copa-brasil-r1": "1a fase",
    "copa-brasil-r2": "2a fase",
    "copa-brasil-r3": "3a fase",
    "copa-brasil-r4": "4a fase",
    "copa-brasil-r5": "5a fase",
    "copa-brasil-r16": "Oitavas",
    "copa-brasil-qf": "Quartas",
    "copa-brasil-sf": "Semifinal",
    "copa-brasil-final": "Final",
    "copa-verde-group": "Grupos",
    "copa-verde-r16": "Oitavas",
    "copa-verde-qf": "Quartas",
    "copa-verde-sf": "Semifinal",
    "copa-verde-final": "Final",
    "copa-nordeste-group": "Grupos",
    "copa-nordeste-qf": "Quartas",
    "copa-nordeste-sf": "Semifinal",
    "copa-nordeste-final": "Final",
    "supercopa-brasil-final": "Final"
  };
  return labelsByStage[stage] !== undefined ? labelsByStage[stage] : String(stage || "").replaceAll("-", " ");
}

function teamMark(team, size = 44) {
  const colors = team?.colors?.length ? team.colors : ["#111111", "#ffffff"];
  const first = escapeAttr(colors[0] || "#111111");
  const second = escapeAttr(colors[1] || "#ffffff");
  return `
    <span class="team-mark" style="--mark-size:${size}px;--c1:${first};--c2:${second};">
      ${escapeHtml(teamInitials(team))}
    </span>
  `;
}

function teamInitials(team) {
  if (team?.badgeText) {
    return String(team.badgeText).slice(0, 4).toUpperCase();
  }
  const name = team?.shortName || team?.name || "?";
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 3).toUpperCase();
  }
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function rosterTable(team, limit = team?.squad?.length || 0) {
  const players = (team?.squad || []).slice(0, limit);
  return `
    <table class="roster-table">
      <thead>
        <tr>
          <th></th>
          <th>P</th>
          <th>Nome</th>
          <th>L</th>
          <th>F</th>
          <th>Energia</th>
          <th>Salario</th>
          <th>Passe</th>
          <th>G</th>
          <th>Car.</th>
          <th>Idade</th>
          <th>GC</th>
          <th>A</th>
          <th>NM</th>
        </tr>
      </thead>
      <tbody>
        ${players.map((player, index) => {
          const status = playerStatusLabel(player);
          return `
          <tr>
            <td></td>
            <td>${playerRole(player.position)}</td>
            <td>${escapeHtml(player.name)}</td>
            <td>${playerSide(index)}</td>
            <td>${player.quality}</td>
            <td>${energyBadge(player.fitness || 100)}</td>
            <td>${playerSalary(player)} mil</td>
            <td>${playerValue(player)} mil</td>
            <td>0</td>
            <td>${playerTraits(player)}</td>
            <td>${player.age}</td>
            <td>0</td>
            <td>0</td>
            <td>${status || "--"}</td>
          </tr>
        `;
        }).join("")}
      </tbody>
    </table>
  `;
}

function playerStatusLabel(player) {
  if (Number(player.injuredRounds || 0) > 0) {
    return `LES ${player.injuredRounds}`;
  }
  if (Number(player.suspendedRounds || 0) > 0) {
    return `SUSP ${player.suspendedRounds}`;
  }
  if (Number(player.yellowCards || 0) > 0) {
    return `${player.yellowCards}CA`;
  }
  return "";
}

function energyLevelClass(fitness = 100) {
  const value = Number(fitness || 100);
  if (value >= 80) {
    return "energy-green";
  }
  if (value >= 60) {
    return "energy-yellow";
  }
  return "energy-red";
}

function energyBadge(fitness = 100) {
  const value = Math.round(Number(fitness || 100));
  return `<span class="energy-cell ${energyLevelClass(value)}">${value}%</span>`;
}

function energyInline(fitness = 100) {
  const value = Math.round(Number(fitness || 100));
  return `<span class="energy-inline ${energyLevelClass(value)}">E:${value}</span>`;
}

function marketRosterTable(rows, selectedPlayerId, showTeam = false) {
  return `
    <table class="roster-table market-player-table">
      <thead>
        <tr>
          ${showTeam ? "<th>Time</th>" : ""}
          <th>P</th>
          <th>Nome</th>
          <th>L</th>
          <th>F</th>
          <th>Energia</th>
          <th>Salario</th>
          <th>Passe</th>
          <th>G</th>
          <th>Car.</th>
          <th>Idade</th>
          <th>Mercado</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(({ team, player, index }) => `
          <tr class="${player.id === selectedPlayerId ? "is-selected" : ""}" data-market-player="${escapeAttr(player.id)}" data-player-team="${escapeAttr(team.id)}">
            ${showTeam ? `<td>${teamMark(team, 16)} ${escapeHtml(team.shortName || team.name)}</td>` : ""}
            <td>${playerRole(player.position)}</td>
            <td>${escapeHtml(player.name)}</td>
            <td>${playerSide(index)}</td>
            <td>${player.quality}</td>
            <td>${energyBadge(player.fitness || 100)}</td>
            <td>${playerSalary(player)} mil</td>
            <td>${playerValue(player)} mil</td>
            <td>0</td>
            <td>${playerTraits(player)}</td>
            <td>${player.age}</td>
            <td>${marketPlayerStatus(team, player, team?.id === viewerTeam()?.id)}</td>
          </tr>
        `).join("") || `<tr><td colspan="${showTeam ? 11 : 10}">Nenhum jogador encontrado.</td></tr>`}
      </tbody>
    </table>
  `;
}

function selectedLineup(team) {
  const existing = state.viewer?.lineup?.length && !serverLineupNeedsRepair(team, state.viewer.lineup)
    ? state.viewer.lineup
    : preferredLineup(team, lineupFormation(team));
  return new Set(existing);
}

function preferredLineup(team, formation = "433", preferredIds = []) {
  const desiredSlots = formationSlots(formation).map(([label]) => ({
    label,
    role: slotRoleFromLabel(label)
  }));
  const used = new Set();
  const result = [];
  const preferredPlayers = preferredIds
    .map((id) => team?.squad?.find((player) => player.id === id))
    .filter(Boolean);
  for (const slot of desiredSlots) {
    const preferred = preferredPlayers.find((player) => !used.has(player.id) && playerFitsFormationSlot(player, slot.label, slot.role));
    if (preferred) {
      used.add(preferred.id);
      result.push(preferred.id);
      continue;
    }
    const availableSlotPlayers = preferredFormationCandidates(team, slot.label, slot.role, used);
    const player = availableSlotPlayers
      .sort((a, b) => formationSlotScore(b, slot.label) - formationSlotScore(a, slot.label))[0];
    if (player) {
      used.add(player.id);
      result.push(player.id);
    }
  }
  for (const player of [...(team?.squad || [])].filter(clientPlayerAvailable).sort((a, b) => formationSlotScore(b, playerRole(b.position)) - formationSlotScore(a, playerRole(a.position)))) {
    if (result.length >= 11) break;
    if (!used.has(player.id)) {
      used.add(player.id);
      result.push(player.id);
    }
  }
  return result.slice(0, 11);
}

function playerFitsFormationSlot(player, slotLabel, role) {
  if (!player || playerRole(player.position) !== role) {
    return false;
  }
  return true;
}

function preferredFormationCandidates(team, slotLabel, role, used) {
  const candidates = [...(team?.squad || [])]
    .filter((item) => playerFitsFormationSlot(item, slotLabel, role) && !used.has(item.id) && clientPlayerAvailable(item));
  if (slotLabel === "LD" || slotLabel === "LE") {
    const exactSide = candidates.filter((item) => item.position === slotLabel);
    return exactSide.length ? exactSide : candidates;
  }
  return candidates;
}

function formationSlotScore(player, slotLabel) {
  const exactPositionBonus = player?.position === slotLabel ? 0.4 : 0;
  const starterTieBreaker = player?.starter ? 0.1 : 0;
  return Number(player?.quality || 0) + exactPositionBonus + starterTieBreaker;
}

function clientPlayerAvailable(player) {
  return Boolean(player) && Number(player.suspendedRounds || 0) <= 0 && Number(player.injuredRounds || 0) <= 0;
}

function lineupNeedsRepair(team, ids = []) {
  const players = ids.map((id) => team?.squad?.find((player) => player.id === id)).filter(Boolean);
  return players.some((player) => !clientPlayerAvailable(player));
}

function serverLineupNeedsRepair(team, ids = []) {
  const players = ids.map((id) => team?.squad?.find((player) => player.id === id)).filter(Boolean);
  const goalkeepers = players.filter((player) => player.position === "GOL").length;
  return players.length < 11 || goalkeepers !== 1 || players.some((player) => !clientPlayerAvailable(player));
}

function lineupFormation(team) {
  if (!team) {
    return "433";
  }
  if (!lineupFormationByTeam[team.id]) {
    lineupFormationByTeam[team.id] = "433";
  }
  return lineupFormationByTeam[team.id];
}

function lineupSlots(team) {
  if (!team) {
    return Array(11).fill(null);
  }
  const validIds = new Set(team.squad.map((player) => player.id));
  if (!Array.isArray(lineupSlotsByTeam[team.id]) || lineupNeedsRepair(team, lineupSlotsByTeam[team.id])) {
    lineupSlotsByTeam[team.id] = [...selectedLineup(team)].filter((id) => validIds.has(id)).slice(0, 11);
  }
  const unique = [];
  for (const id of lineupSlotsByTeam[team.id]) {
    unique.push(id && validIds.has(id) && !unique.includes(id) ? id : null);
  }
  while (unique.length < 11) {
    unique.push(null);
  }
  for (const index of lineupEmptySlots(team.id)) {
    if (index >= 0 && index < unique.length) {
      unique[index] = null;
    }
  }
  lineupSlotsByTeam[team.id] = unique.slice(0, 11);
  currentLineupPositions(team, lineupSlotsByTeam[team.id], lineupFormation(team));
  return lineupSlotsByTeam[team.id];
}

function currentLineupPositions(team, slots = lineupSlots(team), formation = lineupFormation(team)) {
  if (!team) {
    return {};
  }
  const existing = lineupPositionsByTeam[team.id] || normalizeClientLineupPositions(state.viewer?.lineupPositions);
  const layout = formationSlots(formation);
  const validIds = new Set(slots.filter(Boolean));
  const next = {};

  slots.forEach((playerId, index) => {
    if (!playerId) {
      return;
    }
    const player = team.squad.find((item) => item.id === playerId);
    const fallback = layout[index] || layout[layout.length - 1] || ["M", 50, 50];
    const saved = existing[playerId];
    const position = saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
      ? saved
      : { x: fallback[1], y: fallback[2] };
    next[playerId] = normalizePitchPosition(player, position.x, position.y);
  });

  for (const playerId of Object.keys(existing)) {
    if (!validIds.has(playerId)) {
      delete existing[playerId];
    }
  }
  lineupPositionsByTeam[team.id] = next;
  return next;
}

function normalizeClientLineupPositions(value) {
  const positions = {};
  if (!value || typeof value !== "object") {
    return positions;
  }
  for (const [playerId, point] of Object.entries(value)) {
    const x = Number(point?.x);
    const y = Number(point?.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      positions[playerId] = { x, y };
    }
  }
  return positions;
}

function resetLineupPositions(team, slots = lineupSlots(team), formation = lineupFormation(team)) {
  const layout = formationSlots(formation);
  const next = {};
  slots.forEach((playerId, index) => {
    if (!playerId) {
      return;
    }
    const player = team.squad.find((item) => item.id === playerId);
    const fallback = layout[index] || ["M", 50, 50];
    next[playerId] = normalizePitchPosition(player, fallback[1], fallback[2]);
  });
  lineupPositionsByTeam[team.id] = next;
  return next;
}

function normalizePitchPosition(player, x, y) {
  if (player?.position === "GOL") {
    return { x: 50, y: 91 };
  }
  return {
    x: clientClamp(Math.round(Number(x) * 10) / 10, 6, 94),
    y: clientClamp(Math.round(Number(y) * 10) / 10, 8, 86)
  };
}

function lineupEmptySlots(teamId) {
  if (!emptyLineupSlotsByTeam[teamId]) {
    emptyLineupSlotsByTeam[teamId] = new Set();
  }
  return emptyLineupSlotsByTeam[teamId];
}

function markLineupSlotEmpty(teamId, slotIndex) {
  lineupEmptySlots(teamId).add(slotIndex);
}

function clearLineupSlotEmpty(teamId, slotIndex) {
  lineupEmptySlots(teamId).delete(slotIndex);
}

function clearLineupEmptySlots(teamId) {
  emptyLineupSlotsByTeam[teamId] = new Set();
}

function formationSlots(formation) {
  const layouts = {
    "433": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 31, 55], ["M", 50, 51], ["M", 69, 55],
      ["A", 28, 30], ["A", 50, 22], ["A", 72, 30]
    ],
    "433d": [
      ["G", 50, 91], ["LD", 23, 79], ["Z", 40, 73], ["Z", 60, 73], ["LE", 77, 79],
      ["M", 35, 59], ["M", 50, 57], ["M", 65, 59],
      ["A", 30, 33], ["A", 50, 26], ["A", 70, 33]
    ],
    "433o": [
      ["G", 50, 91], ["LD", 22, 77], ["Z", 40, 72], ["Z", 60, 72], ["LE", 78, 77],
      ["M", 34, 53], ["M", 50, 48], ["M", 66, 53],
      ["A", 24, 27], ["A", 50, 18], ["A", 76, 27]
    ],
    "442": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 22, 54], ["M", 41, 51], ["M", 59, 51], ["M", 78, 54],
      ["A", 40, 25], ["A", 60, 25]
    ],
    "442d": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 50, 61], ["M", 35, 50], ["M", 65, 50], ["M", 50, 40],
      ["A", 40, 24], ["A", 60, 24]
    ],
    "352": [
      ["G", 50, 91], ["Z", 34, 74], ["Z", 50, 70], ["Z", 66, 74],
      ["M", 18, 58], ["M", 34, 52], ["M", 50, 49], ["M", 66, 52], ["M", 82, 58],
      ["A", 40, 24], ["A", 60, 24]
    ],
    "343": [
      ["G", 50, 91], ["Z", 34, 74], ["Z", 50, 70], ["Z", 66, 74],
      ["M", 24, 56], ["M", 42, 52], ["M", 58, 52], ["M", 76, 56],
      ["A", 28, 29], ["A", 50, 21], ["A", 72, 29]
    ],
    "4231": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 40, 58], ["M", 60, 58],
      ["M", 26, 40], ["M", 50, 36], ["M", 74, 40],
      ["A", 50, 20]
    ],
    "4141": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 50, 61],
      ["M", 22, 48], ["M", 41, 46], ["M", 59, 46], ["M", 78, 48],
      ["A", 50, 22]
    ],
    "451": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 18, 56], ["M", 34, 52], ["M", 50, 50], ["M", 66, 52], ["M", 82, 56],
      ["A", 50, 23]
    ],
    "532": [
      ["G", 50, 91], ["LD", 16, 78], ["Z", 35, 73], ["Z", 50, 70], ["Z", 65, 73], ["LE", 84, 78],
      ["M", 34, 52], ["M", 50, 49], ["M", 66, 52],
      ["A", 40, 24], ["A", 60, 24]
    ],
    "541": [
      ["G", 50, 91], ["LD", 16, 78], ["Z", 35, 73], ["Z", 50, 70], ["Z", 65, 73], ["LE", 84, 78],
      ["M", 24, 54], ["M", 42, 51], ["M", 58, 51], ["M", 76, 54],
      ["A", 50, 23]
    ],
    "424": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 42, 55], ["M", 58, 55],
      ["A", 22, 30], ["A", 42, 22], ["A", 58, 22], ["A", 78, 30]
    ],
    "3421": [
      ["G", 50, 91], ["Z", 34, 74], ["Z", 50, 70], ["Z", 66, 74],
      ["M", 20, 56], ["M", 40, 52], ["M", 60, 52], ["M", 80, 56],
      ["A", 42, 35], ["A", 58, 35], ["A", 50, 21]
    ],
    "3412": [
      ["G", 50, 91], ["Z", 34, 74], ["Z", 50, 70], ["Z", 66, 74],
      ["M", 20, 56], ["M", 40, 52], ["M", 60, 52], ["M", 80, 56],
      ["M", 50, 39], ["A", 40, 23], ["A", 60, 23]
    ],
    "4312": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 32, 55], ["M", 50, 52], ["M", 68, 55],
      ["M", 50, 38], ["A", 40, 22], ["A", 60, 22]
    ],
    "4222": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 40, 58], ["M", 60, 58], ["M", 35, 40], ["M", 65, 40],
      ["A", 40, 23], ["A", 60, 23]
    ],
    "4132": [
      ["G", 50, 91], ["LD", 23, 78], ["Z", 40, 72], ["Z", 60, 72], ["LE", 77, 78],
      ["M", 50, 60], ["M", 28, 48], ["M", 50, 45], ["M", 72, 48],
      ["A", 40, 24], ["A", 60, 24]
    ],
    "523": [
      ["G", 50, 91], ["LD", 16, 78], ["Z", 35, 73], ["Z", 50, 70], ["Z", 65, 73], ["LE", 84, 78],
      ["M", 42, 53], ["M", 58, 53],
      ["A", 30, 28], ["A", 50, 21], ["A", 70, 28]
    ],
    "5212": [
      ["G", 50, 91], ["LD", 16, 78], ["Z", 35, 73], ["Z", 50, 70], ["Z", 65, 73], ["LE", 84, 78],
      ["M", 42, 53], ["M", 58, 53], ["M", 50, 39],
      ["A", 40, 23], ["A", 60, 23]
    ],
    "361": [
      ["G", 50, 91], ["Z", 34, 74], ["Z", 50, 70], ["Z", 66, 74],
      ["M", 16, 58], ["M", 31, 53], ["M", 43, 48], ["M", 57, 48], ["M", 69, 53], ["M", 84, 58],
      ["A", 50, 22]
    ],
    "attack10": [
      ["G", 50, 91],
      ["A", 9, 23], ["A", 18, 18], ["A", 29, 23], ["A", 39, 18], ["A", 50, 23],
      ["A", 61, 18], ["A", 71, 23], ["A", 82, 18], ["A", 91, 23], ["A", 50, 12]
    ]
  };
  return layouts[formation] || layouts["433"];
}

function pitchSlots(slots, team, formation) {
  const positions = currentLineupPositions(team, slots, formation);
  const playerNodes = slots.map((playerId, index) => {
    if (!playerId) {
      return "";
    }
    const player = team.squad.find((item) => item.id === slots[index]);
    if (!player) {
      return "";
    }
    const position = positions[player.id] || normalizePitchPosition(player, 50, 50);
    const outOfPosition = playerOutOfPitchZone(player, position);
    return `
      <div class="pitch-player ${outOfPosition ? "is-out-of-position" : ""} ${player.position === "GOL" ? "is-goalkeeper" : ""}" draggable="${player.position === "GOL" ? "false" : "true"}" style="--x:${position.x}%;--y:${position.y}%" data-lineup-slot="${index}" data-pitch-player="${escapeAttr(player.id)}" data-drag-player="${escapeAttr(player.id)}" title="${outOfPosition ? "Fora da zona ideal: rendimento reduzido" : "Arraste para mover"}">
        <button class="remove-player" type="button" data-remove-slot="${index}" title="Tirar da escalacao">x</button>
        ${playerShirt(player, true)}
        <span class="pitch-player-name">${escapeHtml(player.name.split(" ").slice(0, 2).join(" "))}</span>
      </div>
    `;
  }).join("");

  return `
    <div class="pitch-zone pitch-zone-attack" aria-hidden="true"></div>
    <div class="pitch-zone pitch-zone-midfield" aria-hidden="true"></div>
    <div class="pitch-zone pitch-zone-defense" aria-hidden="true"></div>
    ${playerNodes}
  `;
}

function playerOutOfPitchZone(player, position) {
  if (!player || player.position === "GOL") {
    return false;
  }
  return naturalPitchLine(player.position) !== pitchLineFromY(position.y);
}

function naturalPitchLine(position) {
  if (["ATA", "PD", "PE"].includes(position)) {
    return "attack";
  }
  if (["ZAG", "LD", "LE"].includes(position)) {
    return "defense";
  }
  return "midfield";
}

function pitchLineFromY(y) {
  if (Number(y) <= 33) {
    return "attack";
  }
  if (Number(y) <= 66) {
    return "midfield";
  }
  return "defense";
}

function playerShirt(player, selected) {
  return `
    <span class="shirt ${selected ? "is-selected" : ""}">
      <span>${playerRole(player.position)}</span>
    </span>
  `;
}

function playerCheckCard(player, checked) {
  return `
    <label class="available-player">
      <input type="checkbox" name="lineup" value="${escapeAttr(player.id)}" ${checked ? "checked" : ""} />
      ${playerShirt(player, checked)}
      <span>
        <strong>${escapeHtml(player.name)}</strong>
        <small>F:${player.quality} ${energyInline(player.fitness)} ${playerSide(player.number)}</small>
      </span>
    </label>
  `;
}

function playerDragCard(player, mode = "available") {
  const selected = mode === "selected";
  const unavailable = !clientPlayerAvailable(player);
  const status = Number(player.injuredRounds || 0) > 0
    ? ` Lesao:${player.injuredRounds}`
    : Number(player.suspendedRounds || 0) > 0
      ? ` Susp:${player.suspendedRounds}`
      : "";
  return `
    <button class="available-player drag-player ${selected ? "is-selected" : ""} ${unavailable ? "is-unavailable" : ""}" type="button" draggable="${unavailable ? "false" : "true"}" data-drag-player="${escapeAttr(player.id)}" ${unavailable ? "disabled" : ""}>
      ${playerShirt(player, selected)}
      <span>
        <strong>${escapeHtml(player.name)}</strong>
        <small>${playerRole(player.position)} F:${player.quality} ${energyInline(player.fitness)}${status}</small>
      </span>
    </button>
  `;
}

function classicSelect(name, label, options, current) {
  return `
    <label>
      ${label}:
      <select name="${name}">
        ${Object.entries(options).map(([value, text]) => `<option value="${value}" ${current === value ? "selected" : ""}>${text}</option>`).join("")}
      </select>
    </label>
  `;
}

function optionSelect(name, label, options, current) {
  return `
    <label class="option-control">
      <span>${label}:</span>
      <select name="${name}">
        ${Object.entries(options).map(([value, text]) => `<option value="${value}" ${current === value ? "selected" : ""}>${text}</option>`).join("")}
      </select>
    </label>
  `;
}

function matchSpeedLabels() {
  return {
    slow: "Lento - 1 min (30/30)",
    normal: "Normal - 40s (20/20)",
    fast: "Rapido - 30s (15/15)",
    ultra: "Ultra rapido - 20s (10/10)"
  };
}

function optionCheck(name, label, checked) {
  return `
    <label class="option-check">
      <input type="checkbox" name="${name}" ${checked ? "checked" : ""} />
      ${label}
    </label>
  `;
}

function optionEnabled(value, fallback = false) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  return value === true || value === "true" || value === "yes" || value === "on" || value === 1 || value === "1";
}

function checkedOption(form, name) {
  return form.has(name) ? "yes" : "no";
}

function youthPlayers(team) {
  if (Array.isArray(team?.youthAcademy) && team.youthAcademy.length) {
    return team.youthAcademy.map((player, index) => normalizeClientYouthPlayer(team, player, index));
  }
  const source = team?.squad?.length ? team.squad : [];
  const statuses = ["Promessa", "Observacao", "Pronto para testes", "Precisa evoluir"];
  const squadAverage = averageSquadQuality(source);
  return source.slice(0, 12).map((player, index) => {
    const stars = fallbackYouthStars(team, player, index);
    const quality = clientClamp(Math.round(squadAverage - 30 + stars * 3 + (index % 5) - 2), 4, Math.max(8, Math.round(squadAverage - 12)));
    const potentialLimit = Math.max(quality + 4, stars >= 5 ? 96 : stars >= 4 ? 88 : stars >= 3 ? 78 : stars >= 2 ? 66 : 54);
    const potential = clientClamp(quality + 8 + stars * 7 + (index % 8), quality + 4, potentialLimit);
    return {
      id: `${team?.id || "team"}-jr-${index}`,
      name: `${player.name.split(" ")[0]} Jr.`,
      position: player.position,
      age: 16 + (index % 4),
      quality,
      potential,
      potentialStars: stars,
      status: statuses[Math.min(statuses.length - 1, 5 - stars)] || statuses[index % statuses.length]
    };
  });
}

function normalizeClientYouthPlayer(team, player, index) {
  const stars = clientClamp(Math.round(Number(player.potentialStars || 1)), 1, 5);
  const quality = clientClamp(Math.round(Number(player.quality || 6)), 0, 89);
  return {
    ...player,
    id: String(player.id || `${team?.id || "team"}-jr-${index}`),
    age: clientClamp(Math.round(Number(player.age || 16)), 15, 22),
    quality,
    potential: clientClamp(Math.round(Number(player.potential || quality + 10)), quality + 1, 99),
    potentialStars: stars,
    status: player.status || (stars === 5 ? "Promessa rara" : stars === 4 ? "Grande potencial" : stars === 3 ? "Boa promessa" : stars === 2 ? "Observacao" : "Precisa evoluir")
  };
}

function fallbackYouthStars(team, player, index) {
  const roll = stableClientRoll(`${team?.id || ""}:${player?.id || player?.name || ""}:${index}:youth`);
  if (roll > 0.996) return 5;
  if (roll > 0.966) return 4;
  if (roll > 0.84) return 3;
  if (roll > 0.5) return 2;
  return 1;
}

function youthStarsLabel(value) {
  const stars = clientClamp(Math.round(Number(value || 1)), 1, 5);
  return `${"★".repeat(stars)}${"☆".repeat(5 - stars)}`;
}

function stableClientRoll(value) {
  const text = String(value || "");
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1_000_000) / 1_000_000;
}

function addDays(value, days) {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function liveHero(live) {
  const match = live.matches.find((item) => item.homeTeamId === state.viewer?.teamId || item.awayTeamId === state.viewer?.teamId) || live.matches[0];
  const home = teamByIdClient(match?.homeTeamId);
  const away = teamByIdClient(match?.awayTeamId);
  const goals = (match?.events || [])
    .filter((event) => event.minute <= live.matchMinute && (event.type === "goal" || event.type === "penalty-goal"))
    .map((event) => `<span>${escapeHtml(event.player)} ${event.minute}' - ${event.minute <= 45 + live.firstHalfAdded ? "1o" : "2o"}</span>`)
    .join("");
  const stats = liveStats(match);
  const liveStageText = stageLabel(live.stage) || `${live.competitionRound || live.round}a rodada`;
  const heroCompetitionName = isStateLive(live) && match?.division
    ? `${stateLiveCompetitionName(live, match)} Serie ${match.division}`
    : isBrasileiraoLive(live) && match?.division
      ? `Brasileirao Serie ${match.division}`
      : live.competitionName || `Serie ${home?.division || "A"}`;

  return `
    <div class="live-hero">
      <div class="venue-line">
        <strong>${escapeHtml(match?.stadium || home?.stadium || "")}</strong>
        <span>${Number(match?.capacity || home?.capacity || 0).toLocaleString("pt-BR")}</span>
      </div>
      ${teamMark(home, 62)}
      <div class="live-main-score">
        <span>${escapeHtml(heroCompetitionName)} - ${escapeHtml(liveStageText)}</span>
        <strong>${match?.homeGoalsNow ?? 0} x ${match?.awayGoalsNow ?? 0}</strong>
        <div>${goals || "<span>Jogo estudado, placar aberto para mudar.</span>"}</div>
      </div>
      ${teamMark(away, 62)}
      <div class="live-stat-stack">
        ${stats.map((row) => `<span><strong>${row.home}</strong>${row.label}<strong>${row.away}</strong></span>`).join("")}
      </div>
    </div>
  `;
}

function liveStats(match) {
  const homeGoals = Number(match?.homeGoalsNow || 0);
  const awayGoals = Number(match?.awayGoalsNow || 0);
  const seed = Number(match?.matchIndex || 0) + homeGoals * 2 + awayGoals * 3;
  const homePossession = clientClamp(52 + (homeGoals - awayGoals) * 5, 38, 66);
  const awayPossession = 100 - homePossession;
  const homeShots = 6 + homeGoals * 3 + (seed % 3);
  const awayShots = 5 + awayGoals * 3 + ((seed + 1) % 3);
  return [
    { label: "posse de bola", home: `${homePossession}%`, away: `${awayPossession}%` },
    { label: "finalizacoes", home: homeShots, away: awayShots },
    { label: "no gol/fora", home: `${Math.max(homeGoals, 1)}/${Math.max(1, homeShots - homeGoals - 1)}`, away: `${Math.max(awayGoals, 1)}/${Math.max(1, awayShots - awayGoals - 1)}` },
    { label: "desarmes", home: 8 + homeGoals, away: 7 + awayGoals },
    { label: "erros passes", home: 7 + awayGoals * 2, away: 8 + homeGoals * 2 }
  ];
}

function compactResultRow(match) {
  const home = teamByIdClient(match.homeTeamId);
  const away = teamByIdClient(match.awayTeamId);
  const score = match.homeGoals === null || match.homeGoals === undefined ? "x" : `${match.homeGoals} x ${match.awayGoals}`;
  const mine = match.homeTeamId === state.viewer?.teamId || match.awayTeamId === state.viewer?.teamId;
  return `
    <div class="compact-result ${mine ? "is-mine" : ""}">
      <span>${escapeHtml(home?.shortName || match.homeTeamName)}</span>
      <strong>${score}</strong>
      <span>${escapeHtml(away?.shortName || match.awayTeamName)}</span>
    </div>
  `;
}

function eventChip(event) {
  return `<span class="event-chip">${escapeHtml(event.player || event.teamName)} ${event.minute}'</span>`;
}

function playerRatings(team, homeSide) {
  const squad = (team?.squad || []).slice(0, 11);
  if (!squad.length) {
    return "<p>Sem elenco.</p>";
  }
  return squad.map((player, index) => {
    const rating = clientClamp((player.quality / 12) + (homeSide ? 0.2 : -0.1) + ((index % 4) * 0.12), 3, 9.6);
    return `
      <div class="rating-row">
        <span>${playerRole(player.position)} - ${escapeHtml(player.name)}</span>
        <strong>${rating.toFixed(1).replace(".", ",")}</strong>
      </div>
    `;
  }).join("");
}

function postmatchStats(match) {
  if (!match) {
    return "";
  }
  const diff = Number(match.homeGoals || 0) - Number(match.awayGoals || 0);
  const homePossession = clientClamp(51 + diff * 5, 36, 67);
  const awayPossession = 100 - homePossession;
  const homeShots = 12 + Number(match.homeGoals || 0) * 3;
  const awayShots = 10 + Number(match.awayGoals || 0) * 3;
  return [
    ["posse de bola", homePossession, awayPossession],
    ["finalizacoes", homeShots, awayShots],
    ["no gol (fora)", `${Math.max(1, match.homeGoals + 2)}(${Math.max(1, homeShots - match.homeGoals - 3)})`, `${Math.max(1, match.awayGoals + 2)}(${Math.max(1, awayShots - match.awayGoals - 3)})`],
    ["desarmes", 13 + match.homeGoals, 14 + match.awayGoals],
    ["erros passes", 14 + match.awayGoals, 16 + match.homeGoals]
  ].map(([label, home, away]) => `
    <div>
      <span>${home}</span>
      <strong>${label}</strong>
      <span>${away}</span>
    </div>
  `).join("");
}

function playerRole(position) {
  if (position === "GOL") return "G";
  if (position === "ZAG") return "Z";
  if (position === "LD" || position === "LE") return "L";
  if (position === "ATA" || position === "PD" || position === "PE") return "A";
  return "M";
}

function playerSide(value) {
  return Number(value) % 2 === 0 ? "E" : "D";
}

function playerSalary(player) {
  if (Number(player?.salary || 0) > 0) {
    return Math.round(Number(player.salary));
  }
  const quality = Number(player?.quality || 55);
  const age = Number(player?.age || 24);
  const ageFactor = age <= 21 ? 0.82 : age >= 34 ? 0.76 : age >= 29 ? 1.05 : 1;
  const market = player?.market || {};
  const profileFactor = market.topWorld ? 1.38 : market.star ? 1.18 : 1;
  return Math.max(12, Math.round((((quality - 45) ** 2) / 15 + 10) * ageFactor * profileFactor));
}

function playerValue(player) {
  const quality = Number(player?.quality || 55);
  const age = Number(player?.age || 24);
  const ageFactor = age <= 21 ? 1.25 : age <= 25 ? 1.15 : age <= 30 ? 1 : age <= 33 ? 0.82 : 0.55;
  const positionFactor = ["ATA", "PD", "PE", "MEI"].includes(player?.position) ? 1.08 : player?.position === "GOL" ? 0.88 : 1;
  const market = player?.market || {};
  const profileFactor = (market.topWorld ? 1.45 : market.star ? 1.22 : 1) * (market.listed ? 0.9 : 1);
  return Math.max(80, Math.round(((quality - 48) ** 2) * 5.2 * ageFactor * positionFactor * profileFactor));
}

function marketPlayerStatus(team, player, ownTeam = false) {
  if (!player) return "-";
  if (ownTeam) return "Seu clube";
  const market = player.market || {};
  if (market.topWorld) return "Top Mundial";
  if (market.star) return "Estrela";
  if (market.listed) return "A venda";
  if (market.loan) return "Emprestimo";
  const squad = team?.squad || [];
  const positionDepth = squad.filter((item) => item.position === player.position).length;
  const sorted = [...squad].sort((a, b) => Number(b.quality || 0) - Number(a.quality || 0));
  const rank = sorted.findIndex((item) => item.id === player.id) + 1;
  if (rank > 0 && rank <= 4) return "Protegido";
  if (positionDepth <= 2) return "Reposicao dificil";
  if (Number(player.age || 24) >= 33 || Number(player.quality || 0) < averageSquadQuality(squad) - 4) return "Negociavel";
  return "Consulta";
}

function averageSquadQuality(squad = []) {
  if (!squad.length) return 60;
  return squad.reduce((total, player) => total + Number(player.quality || 60), 0) / squad.length;
}

function playerTraits(playerOrPosition) {
  if (playerOrPosition && typeof playerOrPosition === "object") {
    return normalizedTraits(playerOrPosition).join("/");
  }
  const position = playerOrPosition;
  const traits = {
    GOL: "Ref/Col/Sai",
    ZAG: "Des/Mar/Cab",
    LD: "Mar/Vel/Cru",
    LE: "Mar/Vel/Cru",
    VOL: "Des/Pas/Fis",
    MC: "Pas/Vis/Fin",
    MEI: "Arm/Pas/Dri",
    PD: "Vel/Dri/Fin",
    PE: "Vel/Dri/Fin",
    ATA: "Fin/Cab/Mov"
  };
  return traits[position] || "Tec/Pas/Fis";
}

function normalizedTraits(player) {
  if (Array.isArray(player?.traits) && player.traits.length >= 3) {
    return player.traits.slice(0, 3).map((trait) => String(trait || "").slice(0, 4));
  }
  return playerTraits(player?.position).split("/");
}

function playerMarketBadges(player) {
  const market = player?.market || {};
  const badges = [];
  if (market.star) badges.push("estrela");
  if (market.topWorld) badges.push("Top Mundial");
  if (market.listed) badges.push("A venda");
  if (market.loan) badges.push("Emprestimo");
  return badges.length ? badges : ["consulta"];
}

function clientClamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

function teamCard(team, chosen) {
  const disabled = !team.available;
  const selected = chosen === team.id;
  return `
    <button class="team-card ${disabled ? "is-disabled" : ""} ${selected ? "is-selected" : ""}" type="button" data-team-id="${team.id}" ${disabled ? "disabled" : ""}>
      <div class="team-title">
        <div>
          <h4>${escapeHtml(team.name)}</h4>
          <small>Serie ${escapeHtml(team.division || "A")} - ${escapeHtml(team.city)} - ${team.budget.toFixed(1)} mi</small>
        </div>
        ${swatches(team.colors)}
      </div>
      <div class="stat-bars">
        ${statBar("Ataque", team.attack)}
        ${statBar("Meio", team.midfield)}
        ${statBar("Defesa", team.defense)}
        ${statBar("Moral", team.morale)}
      </div>
    </button>
  `;
}

function statBar(label, value) {
  return `
    <div class="stat-row">
      <span>${label}</span>
      <div class="bar"><span style="width: ${value}%"></span></div>
      <strong>${value}</strong>
    </div>
  `;
}

function managerCard(manager, mode = "") {
  const status = !manager.online ? "offline" : mode === "ready" ? "ready" : "online";
  const text = !manager.online ? "offline" : mode === "ready" ? "pronto" : "online";
  return `
    <div class="manager-item">
      <div class="manager-name">
        <strong>${escapeHtml(manager.managerName)}</strong>
        <span>${escapeHtml(manager.teamName || "Sem time")} ${manager.coachName ? `- ${escapeHtml(manager.coachName)}` : ""}</span>
      </div>
      <span class="status-pill ${status}">${text}</span>
    </div>
  `;
}

function matchCard(match) {
  const score = match.homeGoals === null || match.homeGoals === undefined
    ? "x"
    : `${match.homeGoals} x ${match.awayGoals}`;
  return `
    <article class="match-card">
      <div class="score-line">
        <div class="club">${swatches(match.homeTeamColors)}<span>${escapeHtml(match.homeTeamName)}</span></div>
        <div class="score">${score}</div>
        <div class="club away"><span>${escapeHtml(match.awayTeamName)}</span>${swatches(match.awayTeamColors)}</div>
      </div>
      ${match.report ? `<p>${escapeHtml(match.report)}</p>` : ""}
    </article>
  `;
}

function standingsTable(rowsInput = null, competition = null) {
  const rows = rowsInput || completedStandingsRows();
  if (!rows.length) {
    return `<div class="empty-state"><p>Classificacao sera criada apos a escolha dos times.</p></div>`;
  }

  return `
    <div class="table-wrap standings-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Time</th>
            <th>Tecnico</th>
            <th>Pts</th>
            <th>J</th>
            <th>V</th>
            <th>E</th>
            <th>D</th>
            <th>GP</th>
            <th>GC</th>
            <th>SG</th>
            <th>Forma</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((row, index) => `
            <tr class="${classificationZoneClass(index + 1, rows.length, competition)}">
              <td>${index + 1}</td>
              <td>${escapeHtml(row.team.name)}</td>
              <td>${escapeHtml(row.manager.coachName || row.manager.managerName)}</td>
              <td>${row.points}</td>
              <td>${row.played}</td>
              <td>${row.wins}</td>
              <td>${row.draws}</td>
              <td>${row.losses}</td>
              <td>${row.goalsFor}</td>
              <td>${row.goalsAgainst}</td>
              <td>${row.goalDifference}</td>
              <td>${row.form.join(" ") || "-"}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function classificationZoneClass(position, total, competition) {
  if (!competition) {
    return "";
  }
  const key = String(competition.standingsKey || "").toUpperCase();
  if (key === "A") {
    if (position <= 4) return "zone-libertadores";
    if (position <= 6) return "zone-pre-libertadores";
    if (position <= 12) return "zone-sulamericana";
    if (position > total - 4) return "zone-rebaixamento";
    return "";
  }
  if (key === "B") {
    if (position <= 4) return "zone-acesso";
    if (position > total - 4) return "zone-rebaixamento";
    return "";
  }
  if (key === "C") {
    if (position <= 8) return "zone-acesso";
    if (position > total - 4) return "zone-rebaixamento";
    return "";
  }
  if (key === "D") {
    if (competition?.regulation?.classificationMode === "group-knockout" && position <= 4) {
      return "zone-acesso";
    }
    return "";
  }
  const promotionSpots = Number(competition.regulation?.promotionSpots || 0);
  const relegationSpots = Number(competition.regulation?.relegationSpots || 0);
  if (promotionSpots && position <= promotionSpots) {
    return "zone-acesso";
  }
  if (relegationSpots && position > total - relegationSpots) {
    return "zone-rebaixamento";
  }
  return "";
}

function completedStandingsRows() {
  const rows = Array.isArray(state?.standings) ? [...state.standings] : [];
  if (rows.length) {
    return rows.sort(sortStandingsRows);
  }
  const seen = new Set(rows.map((row) => row.team?.id).filter(Boolean));
  for (const team of (state?.availableTeams || []).filter((item) => (item.division || "A") === "A")) {
    if (!seen.has(team.id)) {
      rows.push({
        team,
        manager: { coachName: "Tecnico rival", managerName: "Tecnico rival" },
        points: 0,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        form: []
      });
    }
  }
  return rows.sort(sortStandingsRows);
}

function sortStandingsRows(a, b) {
  return (
    b.points - a.points ||
    b.goalDifference - a.goalDifference ||
    b.goalsFor - a.goalsFor ||
    a.team.name.localeCompare(b.team.name)
  );
}

function eventList() {
  const events = [...state.eventLog].reverse();
  return `
    <div class="event-list">
      ${events.map((event) => `
        <div class="event-item">
          <time>${formatTime(event.at)}</time>
          <strong>${escapeHtml(event.message)}</strong>
        </div>
      `).join("")}
    </div>
  `;
}

function selectField(name, label, options) {
  return `
    <label>
      ${label}
      <select name="${name}">
        ${Object.entries(options).map(([value, text]) => `<option value="${value}">${text}</option>`).join("")}
      </select>
    </label>
  `;
}

function lineupField() {
  const team = state.availableTeams.find((item) => item.id === state.viewer?.teamId);
  if (!team?.squad?.length) {
    return "";
  }
  const selected = new Set(state.viewer?.lineup?.length ? state.viewer.lineup : team.squad.slice(0, 11).map((player) => player.id));
  return `
    <fieldset class="lineup-field">
      <legend>Escalacao inicial</legend>
      <div class="lineup-count"><span data-lineup-count>${selected.size}</span>/11 titulares</div>
      <div class="lineup-grid">
        ${team.squad.map((player) => `
          <label class="player-check">
            <input type="checkbox" name="lineup" value="${escapeAttr(player.id)}" ${selected.has(player.id) ? "checked" : ""} />
            <span class="player-number">${player.number}</span>
            <span>
              <strong>${escapeHtml(player.name)}</strong>
              <small>${player.position} - ${player.quality}</small>
            </span>
          </label>
        `).join("")}
      </div>
    </fieldset>
  `;
}

function bindLineupLimit(scope) {
  const checks = [...scope.querySelectorAll("[name='lineup']")];
  const count = scope.querySelector("[data-lineup-count]");
  const update = (changed) => {
    const selected = checks.filter((input) => input.checked);
    if (selected.length > 11 && changed) {
      changed.checked = false;
    }
    const total = checks.filter((input) => input.checked).length;
    if (count) {
      count.textContent = String(total);
    }
  };
  checks.forEach((input) => input.addEventListener("change", () => update(input)));
  update();
}

function bindLineupDrag(scope, team) {
  const slots = () => lineupSlots(team);
  const setSlot = (slotIndex, playerId, point = null) => {
    const player = team.squad.find((item) => item.id === playerId);
    if (!clientPlayerAvailable(player)) {
      showError("Esse jogador esta suspenso ou lesionado.");
      return;
    }
    const currentSlots = slots();
    const previousIndex = currentSlots.findIndex((id) => id === playerId);
    if (previousIndex >= 0 && previousIndex !== slotIndex) {
      markLineupSlotEmpty(team.id, previousIndex);
    }
    const next = [...currentSlots].map((id) => id === playerId ? null : id);
    next[slotIndex] = playerId;
    clearLineupSlotEmpty(team.id, slotIndex);
    lineupSlotsByTeam[team.id] = next;
    const positions = currentLineupPositions(team, next, lineupFormation(team));
    if (point) {
      positions[playerId] = normalizePitchPosition(player, point.x, point.y);
      if (player.position === "GOL") {
        showNotice("O goleiro fica fixo na area do gol.");
      }
    }
    renderClassicLineup();
  };
  const addToFirstOpen = (playerId, point = null) => {
    const next = [...slots()];
    if (next.includes(playerId)) {
      markLineupSlotEmpty(team.id, next.findIndex((id) => id === playerId));
      lineupSlotsByTeam[team.id] = next.map((id) => id === playerId ? null : id);
      delete currentLineupPositions(team, next, lineupFormation(team))[playerId];
      renderClassicLineup();
      return;
    }
    const player = team.squad.find((item) => item.id === playerId);
    if (!clientPlayerAvailable(player)) {
      showError("Esse jogador esta suspenso ou lesionado.");
      return;
    }
    const openIndex = next.findIndex((id) => !id);
    if (openIndex === -1) {
      showError("Nao ha posicao livre para esse jogador. Tire alguem primeiro.");
      return;
    }
    next[openIndex] = playerId;
    clearLineupSlotEmpty(team.id, openIndex);
    lineupSlotsByTeam[team.id] = next;
    const positions = currentLineupPositions(team, next, lineupFormation(team));
    if (point) {
      positions[playerId] = normalizePitchPosition(player, point.x, point.y);
      if (player.position === "GOL") {
        showNotice("O goleiro fica fixo na area do gol.");
      }
    }
    renderClassicLineup();
  };

  const movePlayerOnPitch = (playerId, point) => {
    const currentSlots = slots();
    const slotIndex = currentSlots.findIndex((id) => id === playerId);
    if (slotIndex === -1) {
      addToFirstOpen(playerId, point);
      return;
    }
    const player = team.squad.find((item) => item.id === playerId);
    const positions = currentLineupPositions(team, currentSlots, lineupFormation(team));
    positions[playerId] = normalizePitchPosition(player, point.x, point.y);
    if (player?.position === "GOL") {
      showNotice("O goleiro fica fixo na area do gol.");
    }
    renderClassicLineup();
  };

  const removeFromSlotButton = (event) => {
    const removeButton = event.target.closest("[data-remove-slot]");
    if (!removeButton) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const next = [...slots()];
    const slotIndex = Number(removeButton.dataset.removeSlot);
    markLineupSlotEmpty(team.id, slotIndex);
    const playerId = next[slotIndex];
    next[slotIndex] = null;
    lineupSlotsByTeam[team.id] = next;
    if (playerId) {
      delete currentLineupPositions(team, next, lineupFormation(team))[playerId];
    }
    renderClassicLineup();
  };

  scope.addEventListener("pointerdown", removeFromSlotButton);
  scope.addEventListener("click", removeFromSlotButton);

  scope.querySelectorAll(".available-player[data-drag-player]").forEach((button) => {
    button.addEventListener("dragstart", (event) => {
      event.dataTransfer?.setData("text/plain", button.dataset.dragPlayer);
    });
    button.addEventListener("click", () => {
      addToFirstOpen(button.dataset.dragPlayer);
    });
  });

  scope.querySelectorAll("[data-lineup-slot]").forEach((slot) => {
    slot.addEventListener("dragover", (event) => {
      event.preventDefault();
      slot.classList.add("is-over");
    });
    slot.addEventListener("dragleave", () => {
      slot.classList.remove("is-over");
    });
    slot.addEventListener("drop", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const playerId = event.dataTransfer?.getData("text/plain");
      if (playerId) {
        const pitch = scope.querySelector("[data-pitch]");
        setSlot(Number(slot.dataset.lineupSlot), playerId, pitch ? pitchPointFromEvent(event, pitch) : null);
      }
    });
  });

  const pitch = scope.querySelector("[data-pitch]");
  if (pitch) {
    pitch.addEventListener("dragover", (event) => {
      event.preventDefault();
      pitch.classList.add("is-over");
    });
    pitch.addEventListener("dragleave", () => {
      pitch.classList.remove("is-over");
    });
    pitch.addEventListener("drop", (event) => {
      event.preventDefault();
      pitch.classList.remove("is-over");
      const playerId = event.dataTransfer?.getData("text/plain");
      if (!playerId) {
        return;
      }
      movePlayerOnPitch(playerId, pitchPointFromEvent(event, pitch));
    });

    scope.querySelectorAll("[data-pitch-player]").forEach((playerElement) => {
      const playerId = playerElement.dataset.pitchPlayer;
      const player = team.squad.find((item) => item.id === playerId);
      playerElement.addEventListener("dragstart", (event) => {
        event.dataTransfer?.setData("text/plain", playerId);
      });
      if (player?.position === "GOL") {
        return;
      }
      playerElement.addEventListener("pointerdown", (event) => {
        if (event.target.closest("[data-remove-slot]")) {
          return;
        }
        event.preventDefault();
        const move = (moveEvent) => {
          const point = pitchPointFromEvent(moveEvent, pitch);
          const normalized = normalizePitchPosition(player, point.x, point.y);
          playerElement.style.setProperty("--x", `${normalized.x}%`);
          playerElement.style.setProperty("--y", `${normalized.y}%`);
        };
        const up = (upEvent) => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          movePlayerOnPitch(playerId, pitchPointFromEvent(upEvent, pitch));
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up, { once: true });
      });
    });
  }

  scope.querySelectorAll("[data-remove-slot]").forEach((button) => {
    const removeDirectly = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const next = [...slots()];
      const slotIndex = Number(button.dataset.removeSlot);
      markLineupSlotEmpty(team.id, slotIndex);
      const playerId = next[slotIndex];
      next[slotIndex] = null;
      lineupSlotsByTeam[team.id] = next;
      if (playerId) {
        delete currentLineupPositions(team, next, lineupFormation(team))[playerId];
      }
      renderClassicLineup();
    };
    button.addEventListener("pointerdown", removeDirectly);
    button.addEventListener("click", removeDirectly);
  });
}

function pitchPointFromEvent(event, pitch) {
  const rect = pitch.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 100,
    y: ((event.clientY - rect.top) / rect.height) * 100
  };
}

function playerFitsSlot(player, formation, slotIndex) {
  return Boolean(player);
}

function slotRoleFromLabel(label) {
  if (label === "G") return "G";
  if (label === "Z") return "Z";
  if (label === "LD" || label === "LE") return "L";
  if (label === "A") return "A";
  return "M";
}

function swatches(colors = []) {
  return `
    <span class="swatches">
      ${colors.map((color) => `<span class="swatch" style="background: ${escapeAttr(color)}"></span>`).join("")}
    </span>
  `;
}

async function postAction(action, payload) {
  try {
    const data = await api(`/api/rooms/${state.code}/${action}`, {
      managerId: active.managerId,
      ...payload
    });
    state = data.room;
    hasUnsavedChanges = Boolean(state.unsavedChanges);
    render();
    return true;
  } catch (error) {
    if (handleMissingSession(error, state?.code)) {
      return false;
    }
    showError(error.message);
    return false;
  }
}

async function saveGame() {
  if (!state || !active?.managerId) {
    return;
  }
  try {
    const data = await api(`/api/rooms/${state.code}/save`, {
      managerId: active.managerId
    });
    state = data.room;
    hasUnsavedChanges = Boolean(state.unsavedChanges);
    render();
    showNotice("Jogo salvo.");
  } catch (error) {
    if (handleMissingSession(error, state?.code)) {
      return;
    }
    showError(error.message);
  }
}

async function api(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  return parseResponse(response);
}

async function fetchJson(url) {
  const response = await fetch(url);
  return parseResponse(response);
}

async function parseResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Falha de comunicacao.");
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

function isLocalStoredSession(code) {
  const mode = sessions.rooms?.[code]?.mode || state?.settings?.mode || "";
  return mode === "local" || mode === "solo";
}

function handleMissingSession(error, code) {
  if (Number(error?.status) !== 404 || !String(error?.message || "").toLowerCase().includes("sala nao encontrada")) {
    return false;
  }

  const missingCode = code || active?.code || state?.code || "";
  const local = isLocalStoredSession(missingCode);
  clearTimeout(pollTimer);
  clearInterval(clockTimer);
  if (missingCode && sessions.rooms) {
    delete sessions.rooms[missingCode];
  }
  if (!missingCode || sessions.active?.code === missingCode) {
    sessions.active = null;
    active = null;
  }
  state = null;
  hasUnsavedChanges = false;
  selectedTeamId = "";
  saveSessions();
  renderEmpty();
  showError(local
    ? "Carreira local nao encontrada. Inicie uma nova carreira local ou retome outro save."
    : "Sala online nao encontrada. Entre novamente pelo codigo."
  );
  return true;
}

function updateClock() {
  if (!state || state.phase === "lobby" || state.phase === "finished" || state.phase === "seasonSummary") {
    clockValue.textContent = "--:--";
    clockLabel.textContent = state?.phase === "finished" || state?.phase === "seasonSummary" ? "fim" : "tempo";
    return;
  }

  const seconds = Math.max(0, Math.ceil((state.remainingMs || 0) / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  clockValue.textContent = `${minutes}:${rest}`;
  clockLabel.textContent = state.paused ? "pausado" : "restante";
  state.remainingMs = Math.max(0, state.remainingMs - 250);
  const phaseText = formatSeconds(Math.max(0, Math.ceil(Number(state.remainingMs || 0) / 1000)));
  const phaseTotal = phaseTimerTotalMs(state.phase);
  const phasePercent = Math.max(0, Math.min(100, Math.round((Number(state.remainingMs || 0) / phaseTotal) * 100)));
  document.querySelectorAll("[data-phase-clock]").forEach((item) => {
    item.textContent = phaseText;
  });
  document.querySelectorAll("[data-phase-bar]").forEach((item) => {
    item.style.width = `${phasePercent}%`;
  });

  if (state.livePaused && state.viewer) {
    if (state.viewer.livePauseEditing && !state.viewer.livePauseReady) {
      state.viewer.tacticalPauseRemainingMs = Math.max(0, Number(state.viewer.tacticalPauseRemainingMs || 0) - 250);
    }
    const pauseMs = Math.max(0, Number(state.viewer.tacticalPauseRemainingMs || 0));
    const pauseTotal = Math.max(1, Number(state.viewer.tacticalPauseTotalMs || 30000));
    const pauseText = formatLivePauseTime(pauseMs);
    document.querySelectorAll("[data-live-pause-clock], [data-live-pause-clock-inline]").forEach((item) => {
      item.textContent = pauseText;
    });
    document.querySelectorAll("[data-live-pause-bar]").forEach((item) => {
      item.style.width = `${Math.max(0, Math.min(100, Math.round((pauseMs / pauseTotal) * 100)))}%`;
    });
  }
}

function titleForPhase(room) {
  if (room.phase === "lobby") {
    return isLocalCareer() ? "Carreira local pronta" : `Sala ${room.code} aguardando jogadores`;
  }
  if (room.phase === "setup") {
    return isLocalCareer() ? "Escolha seu clube" : "Escolha de times e tecnicos";
  }
  if (room.phase === "planning") {
    return `Planejamento - ${fixtureTitle(room.currentFixture, room.currentRound)}`;
  }
  if (room.phase === "market") {
    return `Janela de transferencias - ${fixtureTitle(room.currentFixture, room.currentRound)}`;
  }
  if (room.phase === "halftime") {
    return `Intervalo - ${fixtureTitle(room.currentFixture, room.currentRound)}`;
  }
  if (room.phase === "live") {
    return `Partidas - ${fixtureTitle(room.liveRound || room.currentFixture, room.currentRound)}`;
  }
  if (room.phase === "results") {
    return `Resultados - ${fixtureTitle(room.lastResult, room.lastResult?.round || room.currentRound)}`;
  }
  if (room.phase === "seasonSummary") {
    return `Resumo da temporada ${room.seasonYear || ""}`;
  }
  if (room.phase === "finished") {
    return "Campeonato encerrado";
  }
  return "Campeonato online";
}

function fixtureTitle(fixture, fallbackRound = 1) {
  if (!fixture) {
    return `rodada ${fallbackRound}`;
  }
  const firstMatch = fixture.matches?.[0] || null;
  return `${fixtureDisplayName(fixture, firstMatch || fixture)} - ${roundLabelForFixture(fixture, firstMatch, fallbackRound)}`;
}

function showError(message) {
  alertRegion.innerHTML = `<div class="alert">${escapeHtml(message)}</div>`;
  setTimeout(clearNotice, 5000);
}

function showNotice(message) {
  alertRegion.innerHTML = `<div class="alert">${escapeHtml(message)}</div>`;
}

function clearNotice() {
  alertRegion.innerHTML = "";
}

function renderResumePanel() {
  const rooms = Object.values(sessions.rooms || {})
    .filter((room) => !resumeModeFilter || room.mode === resumeModeFilter);
  if (!resumeVisible) {
    resumePanel.classList.add("is-hidden");
    resumePanel.innerHTML = "";
    return;
  }

  if (!rooms.length) {
    resumePanel.classList.remove("is-hidden");
    resumePanel.innerHTML = `
      <div class="resume-item">
        <strong>Nenhum jogo salvo encontrado.</strong>
        <button class="ghost-button" type="button" data-back-home>Voltar</button>
      </div>
    `;
    resumePanel.querySelector("[data-back-home]")?.addEventListener("click", showStartMenu);
    return;
  }

  resumePanel.classList.remove("is-hidden");
  resumePanel.innerHTML = rooms.slice(-4).reverse().map((room) => `
    <div class="resume-item">
      <div>
        <strong>${escapeHtml(room.saveName || (room.mode === "local" ? "Carreira local" : `Sala ${room.code}`))}</strong>
        <div>${escapeHtml(room.coachName || "Tecnico")} - ${escapeHtml(room.teamName || "Sem clube")}</div>
        <small>${room.seasonYear ? `Temporada ${escapeHtml(String(room.seasonYear))}` : ""}${room.division ? ` | Serie ${escapeHtml(room.division)}` : ""}${room.budget ? ` | R$ ${Number(room.budget).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : ""}</small>
        <div>${formatTime(room.manualSavedAt || room.updatedAt || room.enteredAt)}</div>
      </div>
      <button class="ghost-button" type="button" data-resume="${escapeAttr(room.code)}">Retomar</button>
    </div>
  `).join("");

  resumePanel.querySelectorAll("[data-resume]").forEach((button) => {
    button.addEventListener("click", () => {
      const code = button.dataset.resume;
      const managerId = sessions.rooms?.[code]?.managerId;
      if (managerId) {
        resumeSavedGame(code, managerId);
      }
    });
  });
}

function leaveRoom() {
  clearTimeout(pollTimer);
  clearInterval(clockTimer);
  active = null;
  state = null;
  hasUnsavedChanges = false;
  selectedTeamId = "";
  sessions.active = null;
  saveSessions();
  clearNotice();
  renderEmpty();
}

function returnToMenu() {
  if (hasUnsavedChanges && !window.confirm("Existem alteracoes nao salvas. Deseja voltar ao menu sem salvar?")) {
    return;
  }
  leaveRoom();
}

function loadSessions() {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || "{}");
  } catch {
    return {};
  }
}

function loadSavedTactics() {
  try {
    const parsed = JSON.parse(localStorage.getItem(savedTacticsStorageKey) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveSessions() {
  localStorage.setItem(storageKey, JSON.stringify(sessions));
  renderResumePanel();
}

function persistSavedTactics() {
  localStorage.setItem(savedTacticsStorageKey, JSON.stringify(savedTacticsByTeam));
}

function formatTime(value) {
  if (!value) {
    return "";
  }
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit"
  }).format(new Date(value));
}

function formatDate(value) {
  if (!value) {
    return "";
  }
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}
