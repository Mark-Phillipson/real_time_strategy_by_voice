import Phaser from "phaser";
import { BattlefieldScene } from "./game/battlefield";
import { parseCommand } from "./game/command-parser";
import "./style.css";

const battlefield = new BattlefieldScene();

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "battlefield",
  width: 1000,
  height: 650,
  backgroundColor: "#172522",
  scene: [battlefield],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, pixelArt: false }
});

const commandForm = document.querySelector<HTMLFormElement>("#command-form")!;
const commandInput = document.querySelector<HTMLTextAreaElement>("#command-input")!;
const teamSuggestions = document.querySelector<HTMLDivElement>("#team-suggestions")!;
const commandHistory = document.querySelector<HTMLDivElement>("#command-history")!;
const missionSelect = document.querySelector<HTMLSelectElement>("#mission-select")!;
const difficultySelect = document.querySelector<HTMLSelectElement>("#difficulty-select")!;
const resumeButton = document.querySelector<HTMLButtonElement>("#resume-button")!;
const restartButton = document.querySelector<HTMLButtonElement>("#restart-button")!;
const toggleSettingsButton = document.querySelector<HTMLButtonElement>("#toggle-settings-button")!;
const scenarioSettings = document.querySelector<HTMLDivElement>("#scenario-settings")!;
const briefMissionName = document.querySelector<HTMLElement>("#brief-mission-name")!;
const briefDifficultyName = document.querySelector<HTMLElement>("#brief-difficulty-name")!;
const stateText = document.querySelector<HTMLSpanElement>("#battle-state-text")!;
const statePanel = document.querySelector<HTMLDivElement>("#battle-state")!;
const friendlyCount = document.querySelector<HTMLElement>("#friendly-count")!;
const hostileCount = document.querySelector<HTMLElement>("#hostile-count")!;
const captureReadout = document.querySelector<HTMLElement>("#capture-readout")!;
const missionName = document.querySelector<HTMLElement>("#map-mission-name")!;
const missionSummary = document.querySelector<HTMLElement>("#mission-summary")!;


const COMMAND_HISTORY_KEY = "frontline-command-history";
const MAX_SAVED_COMMANDS = 25;
const DEFAULT_COMMAND_SUGGESTIONS = [
  "Status report",
  "Help",
  "Team 1 north",
  "Team 2 north east",
  "Team 3 dig in",
  "Team 4 dig in",
  "All tanks west",
  "All units attack",
  "All units hold position",
  "Pause",
  "Resume"
];

function loadCommandHistory(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(COMMAND_HISTORY_KEY) ?? "[]") as unknown;
    if (!Array.isArray(saved)) return [];
    return saved.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      .map((value) => value.trim())
      .slice(-MAX_SAVED_COMMANDS);
  } catch {
    return [];
  }
}

let submittedCommands = loadCommandHistory();
let isBrowsingHistory = false;
let historyCursor = submittedCommands.length;
let historyDraft = "";
let isBrowsingDefaultSuggestions = false;
let defaultSuggestionIndex = -1;

type SavedPreferences = { missionId?: string; difficulty?: string };

function loadPreferences(): SavedPreferences {
  try {
    return JSON.parse(localStorage.getItem("frontline-command-preferences") ?? "{}") as SavedPreferences;
  } catch {
    return {};
  }
}

function savePreferences(): void {
  localStorage.setItem("frontline-command-preferences", JSON.stringify({
    missionId: missionSelect.value,
    difficulty: difficultySelect.value
  }));
}

function addMessage(source: "HQ / SYSTEM" | "COMMANDER", message: string): void {
  const wrapper = document.createElement("div");
  wrapper.className = source === "COMMANDER" ? "message user-message" : "message system-message";
  const label = document.createElement("span");
  label.className = "message-source";
  label.textContent = source;
  const body = document.createElement("p");
  body.textContent = message;
  wrapper.append(label, body);
  commandHistory.append(wrapper);
  commandHistory.scrollTop = commandHistory.scrollHeight;
}

function resetCommandNavigation(): void {
  isBrowsingHistory = false;
  historyCursor = submittedCommands.length;
  historyDraft = "";
  isBrowsingDefaultSuggestions = false;
  defaultSuggestionIndex = -1;
}

function hideSuggestions(): void {
  teamSuggestions.hidden = true;
  teamSuggestions.replaceChildren();
  commandInput.setAttribute("aria-expanded", "false");
  commandInput.removeAttribute("aria-activedescendant");
}

function renderDefaultCommandSuggestions(): void {
  teamSuggestions.replaceChildren();

  const heading = document.createElement("p");
  heading.className = "suggestions-heading";
  heading.textContent = "COMMON ORDERS · UP/DOWN TO CYCLE";
  teamSuggestions.append(heading);

  DEFAULT_COMMAND_SUGGESTIONS.forEach((command, index) => {
    const option = document.createElement("div");
    option.className = "command-suggestion" + (index === defaultSuggestionIndex ? " is-selected" : "");
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(index === defaultSuggestionIndex));
    option.id = "command-suggestion-" + index;
    option.textContent = command;
    if (index === defaultSuggestionIndex) commandInput.setAttribute("aria-activedescendant", option.id);
    teamSuggestions.append(option);
  });

  teamSuggestions.hidden = false;
  commandInput.setAttribute("aria-expanded", "true");
}

function selectDefaultCommandSuggestion(index: number): void {
  defaultSuggestionIndex = (index + DEFAULT_COMMAND_SUGGESTIONS.length) % DEFAULT_COMMAND_SUGGESTIONS.length;
  commandInput.value = DEFAULT_COMMAND_SUGGESTIONS[defaultSuggestionIndex];
  commandInput.setSelectionRange(commandInput.value.length, commandInput.value.length);
  renderDefaultCommandSuggestions();
}

function updateTeamSuggestions(): void {
  const dictatedToken = commandInput.value
    .replace(/[.,!?]/g, "")
    .trim()
    .toLowerCase();

  const isTeamPrompt = /^(team|section|squad)$/.test(dictatedToken);
  if (!isTeamPrompt) {
    hideSuggestions();
    return;
  }

  teamSuggestions.replaceChildren();
  const activeTeams = battlefield.getTeamRoster().filter((team) => team.available);
  if (activeTeams.length === 0) {
    const empty = document.createElement("p");
    empty.className = "team-suggestions-empty";
    empty.textContent = "No active teams are available.";
    teamSuggestions.append(empty);
    teamSuggestions.hidden = false;
    commandInput.setAttribute("aria-expanded", "true");
    return;
  }

  activeTeams.forEach((team) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "team-suggestion";
    option.dataset.accessKey = String(team.teamId);
    option.setAttribute("aria-keyshortcuts", "Control+Alt+" + team.teamId);
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    option.setAttribute("aria-label", "Select Team " + team.teamId + ", " + team.name);

    const optionLabel = document.createElement("span");
    optionLabel.className = "button-label";
    optionLabel.textContent = "TEAM " + team.teamId + "  ·  " + team.name;

    const shortcutHint = document.createElement("span");
    shortcutHint.className = "button-key-hint";
    const teamWord = ["one", "two", "three", "four"][team.teamId - 1];
    shortcutHint.textContent = "game team " + teamWord;
    option.append(optionLabel, shortcutHint);

    // Keep the command field focused while the player chooses a voice-accessible option.
    option.addEventListener("mousedown", (event) => event.preventDefault());
    option.addEventListener("click", () => {
      resetCommandNavigation();
      commandInput.value = "Team " + team.teamId + " ";
      hideSuggestions();
      commandInput.focus();
      commandInput.setSelectionRange(commandInput.value.length, commandInput.value.length);
    });

    teamSuggestions.append(option);
  });

  teamSuggestions.hidden = false;
  commandInput.setAttribute("aria-expanded", "true");
}

function recallPreviousCommand(direction: "older" | "newer"): void {
  if (direction === "older") {
    if (!isBrowsingHistory && !isBrowsingDefaultSuggestions) {
      if (submittedCommands.length > 0) {
        isBrowsingHistory = true;
        historyDraft = commandInput.value;
        historyCursor = submittedCommands.length;
        isBrowsingDefaultSuggestions = false;
      } else {
        isBrowsingDefaultSuggestions = true;
        defaultSuggestionIndex = -1;
        selectDefaultCommandSuggestion(0);
        return;
      }
    }

    if (isBrowsingDefaultSuggestions) {
      selectDefaultCommandSuggestion(defaultSuggestionIndex + 1);
      return;
    }

    historyCursor = Math.max(0, historyCursor - 1);
    commandInput.value = submittedCommands[historyCursor];
    commandInput.setSelectionRange(commandInput.value.length, commandInput.value.length);
    hideSuggestions();
    return;
  }

  if (isBrowsingDefaultSuggestions) {
    selectDefaultCommandSuggestion(defaultSuggestionIndex - 1);
    return;
  }

  if (!isBrowsingHistory) return;

  historyCursor += 1;
  if (historyCursor >= submittedCommands.length) {
    commandInput.value = historyDraft;
    resetCommandNavigation();
    updateTeamSuggestions();
  } else {
    commandInput.value = submittedCommands[historyCursor];
    commandInput.setSelectionRange(commandInput.value.length, commandInput.value.length);
    hideSuggestions();
  }
}

function saveSubmittedCommand(command: string): void {
  const previous = submittedCommands[submittedCommands.length - 1];
  if (previous !== command) submittedCommands.push(command);
  submittedCommands = submittedCommands.slice(-MAX_SAVED_COMMANDS);
  try {
    localStorage.setItem(COMMAND_HISTORY_KEY, JSON.stringify(submittedCommands));
  } catch {
    // History remains available for this page session if browser storage is unavailable.
  }
  resetCommandNavigation();
}

function updateState(): void {
  const state = battlefield.getState();
  const paused = state.paused || state.complete;
  statePanel.classList.toggle("is-paused", paused);
  statePanel.classList.toggle("is-running", !paused);
  stateText.textContent = state.complete
    ? state.capturePercent >= 100 ? "OBJECTIVE SECURED" : "OPERATION ENDED"
    : paused ? "TACTICAL PAUSE" : "SIMULATION LIVE";
  resumeButton.querySelector<HTMLElement>(".button-label")!.textContent = paused ? "▶  RESUME BATTLE" : "Ⅱ  PAUSE BATTLE";
  resumeButton.setAttribute("aria-label", paused ? "Resume battle simulation" : "Pause battle simulation");
  resumeButton.disabled = state.complete;
  friendlyCount.textContent = String(state.friendlyCount);
  hostileCount.textContent = String(state.hostileCount);
  captureReadout.textContent = state.capturePercent + "%";
  missionName.textContent = state.missionTitle;
}

battlefield.onStateChange = updateState;
battlefield.onMissionComplete = (missionId) => {
  const completed = new Set<string>();
  try {
    const saved = JSON.parse(localStorage.getItem("frontline-command-completed") ?? "[]") as string[];
    saved.forEach((id) => completed.add(id));
  } catch {
    // Ignore malformed local progress and start a clean completion list.
  }
  completed.add(missionId);
  localStorage.setItem("frontline-command-completed", JSON.stringify([...completed]));
  addMessage("HQ / SYSTEM", "MISSION COMPLETE. Objective secured. Mission progress saved in this browser.");
};

function updateBriefReadout(): void {
  briefMissionName.textContent = missionSelect.selectedOptions[0]?.textContent ?? missionSelect.value;
  briefDifficultyName.textContent = difficultySelect.selectedOptions[0]?.textContent ?? difficultySelect.value;
}

function setScenarioSettingsExpanded(expanded: boolean): void {
  scenarioSettings.hidden = !expanded;
  toggleSettingsButton.setAttribute("aria-expanded", String(expanded));
  toggleSettingsButton.textContent = expanded ? "HIDE OPTIONS" : "SHOW OPTIONS";
}

function applyScenario(): void {
  battlefield.setMission(missionSelect.value, difficultySelect.value);
  updateBriefReadout();
  const summaries: Record<string, string> = {
    "northern-relay": "Secure the northern relay station and hold the area for 15 seconds.",
    "river-crossing": "Clear the eastern crossing and secure the bridge approach for 15 seconds.",
    "black-winter": "Break through the fortified line and secure the southern command post."
  };
  missionSummary.textContent = summaries[missionSelect.value];
  savePreferences();
  addMessage("HQ / SYSTEM", "Scenario loaded. The simulation is paused. Issue orders before resuming.");
}

document.addEventListener("keydown", (event) => {
  // The page handles these combinations itself; no browser-native accesskey is used.
  if (!event.ctrlKey || !event.altKey || event.shiftKey || event.metaKey) return;
  if (event.getModifierState("AltGraph") || event.repeat) return;

  const key = event.key.toLowerCase();
  if (!/^[a-z0-9]$/.test(key)) return;

  // A team shortcut starts a multi-part order by inserting its selector
  // into the command field. The player can then dictate a destination or action.
  if (/^[1-4]$/.test(key)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    commandInput.value = "Team " + key + " ";
    resetCommandNavigation();
    commandInput.focus();
    commandInput.setSelectionRange(commandInput.value.length, commandInput.value.length);
    updateTeamSuggestions();
    updateState();
    return;
  }

  const target = document.querySelector<HTMLElement>('[data-access-key="' + key + '"]');
  if (!target || target.matches(":disabled")) return;

  // The mission and difficulty Talon commands should open the collapsed
  // options area before focusing their respective select controls.
  if ((key === "m" || key === "d") && scenarioSettings.hidden) {
    setScenarioSettingsExpanded(true);
  }
  if (target.closest("[hidden]")) return;

  event.preventDefault();
  event.stopImmediatePropagation();
  target.focus();
}, true);

commandInput.addEventListener("keydown", (event) => {
  if ((event.key === "ArrowUp" || event.key === "ArrowDown") && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
    const hasSelection = commandInput.selectionStart !== commandInput.selectionEnd;
    const caretIsOnFirstLine = !commandInput.value.slice(0, commandInput.selectionStart).includes("\n");
    if (!hasSelection && (caretIsOnFirstLine || isBrowsingHistory || isBrowsingDefaultSuggestions)) {
      event.preventDefault();
      recallPreviousCommand(event.key === "ArrowUp" ? "older" : "newer");
    }
    return;
  }

  if (event.key === "Enter" && event.ctrlKey) {
    event.preventDefault();
    const response = battlefield.handleCommand({ type: "resume" });
    addMessage("HQ / SYSTEM", "CTRL+ENTER — " + response);
    // Do not submit or discard any text that may already be in the command box.
    // Releasing focus prevents further dictation while the simulation is running.
    commandInput.blur();
    updateTeamSuggestions();
    updateState();
    return;
  }

  if (event.key === "Enter" && !event.shiftKey && !event.altKey && !event.metaKey) {
    event.preventDefault();
    transmitOrder(true);
  }
});

commandInput.addEventListener("focus", () => {
  battlefield.pauseForCommand();
  resetCommandNavigation();
  updateState();
  updateTeamSuggestions();
});
commandInput.addEventListener("beforeinput", () => {
  battlefield.pauseForCommand();
  updateState();
});
commandInput.addEventListener("input", () => {
  battlefield.pauseForCommand();
  resetCommandNavigation();
  updateState();
  updateTeamSuggestions();
});

function transmitOrder(keepFocus: boolean): void {
  const raw = commandInput.value.trim();
  if (!raw) return;

  addMessage("COMMANDER", raw);
  saveSubmittedCommand(raw);
  const response = battlefield.handleCommand(parseCommand(raw));
  addMessage("HQ / SYSTEM", response);

  commandInput.value = "";
  resetCommandNavigation();
  hideSuggestions();

  if (keepFocus) {
    // Enter sends the order but leaves the command field ready for the next dictation.
    commandInput.focus();
  } else {
    commandInput.blur();
  }

  updateTeamSuggestions();
  updateState();
}

commandForm.addEventListener("submit", (event) => {
  event.preventDefault();
  transmitOrder(false);
});

resumeButton.addEventListener("click", () => {
  const state = battlefield.getState();
  const response = battlefield.handleCommand({ type: state.paused ? "resume" : "pause" });
  addMessage("HQ / SYSTEM", response);
  updateState();
});

toggleSettingsButton.addEventListener("click", () => {
  setScenarioSettingsExpanded(scenarioSettings.hidden);
});

restartButton.addEventListener("click", () => {
  battlefield.handleCommand({ type: "restart" });
  addMessage("HQ / SYSTEM", "Operation restarted. All units restored.");
  updateState();
});

missionSelect.addEventListener("change", applyScenario);
difficultySelect.addEventListener("change", applyScenario);

const preferences = loadPreferences();
if (preferences.missionId && [...missionSelect.options].some((option) => option.value === preferences.missionId)) {
  missionSelect.value = preferences.missionId;
}
if (preferences.difficulty && [...difficultySelect.options].some((option) => option.value === preferences.difficulty)) {
  difficultySelect.value = preferences.difficulty;
}
battlefield.setMission(missionSelect.value, difficultySelect.value);
const initialSummaries: Record<string, string> = {
  "northern-relay": "Secure the northern relay station and hold the area for 15 seconds.",
  "river-crossing": "Clear the eastern crossing and secure the bridge approach for 15 seconds.",
  "black-winter": "Break through the fortified line and secure the southern command post."
};
missionSummary.textContent = initialSummaries[missionSelect.value];
updateBriefReadout();
setScenarioSettingsExpanded(false);
updateState();

addMessage("HQ / SYSTEM", "Tactical simulation ready. Focus the command field to pause. Try “Team 2 north east”, “Section 3 dig in”, or “Deploy all tanks west”.");
