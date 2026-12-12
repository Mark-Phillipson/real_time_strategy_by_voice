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
const stateText = document.querySelector<HTMLSpanElement>("#battle-state-text")!;
const statePanel = document.querySelector<HTMLDivElement>("#battle-state")!;
const friendlyCount = document.querySelector<HTMLElement>("#friendly-count")!;
const hostileCount = document.querySelector<HTMLElement>("#hostile-count")!;
const captureReadout = document.querySelector<HTMLElement>("#capture-readout")!;
const missionName = document.querySelector<HTMLElement>("#map-mission-name")!;
const missionSummary = document.querySelector<HTMLElement>("#mission-summary")!;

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

function updateTeamSuggestions(): void {
  const dictatedToken = commandInput.value
    .replace(/[.,!?]/g, "")
    .trim()
    .toLowerCase();

  const isTeamPrompt = /^(team|section|squad)$/.test(dictatedToken);
  teamSuggestions.replaceChildren();
  teamSuggestions.hidden = !isTeamPrompt;
  commandInput.setAttribute("aria-expanded", String(isTeamPrompt));
  if (!isTeamPrompt) return;

  const activeTeams = battlefield.getTeamRoster().filter((team) => team.available);
  if (activeTeams.length === 0) {
    const empty = document.createElement("p");
    empty.className = "team-suggestions-empty";
    empty.textContent = "No active teams are available.";
    teamSuggestions.append(empty);
    return;
  }

  activeTeams.forEach((team) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "team-suggestion";
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    option.setAttribute("aria-label", "Select Team " + team.teamId + ", " + team.name);
    option.textContent = "TEAM " + team.teamId + "  ·  " + team.name;

    // Keep the command field focused while the player chooses a voice-accessible option.
    option.addEventListener("mousedown", (event) => event.preventDefault());
    option.addEventListener("click", () => {
      commandInput.value = "Team " + team.teamId + " ";
      teamSuggestions.hidden = true;
      commandInput.setAttribute("aria-expanded", "false");
      commandInput.focus();
      commandInput.setSelectionRange(commandInput.value.length, commandInput.value.length);
    });

    teamSuggestions.append(option);
  });
}

function updateState(): void {
  const state = battlefield.getState();
  const paused = state.paused || state.complete;
  statePanel.classList.toggle("is-paused", paused);
  statePanel.classList.toggle("is-running", !paused);
  stateText.textContent = state.complete
    ? state.capturePercent >= 100 ? "OBJECTIVE SECURED" : "OPERATION ENDED"
    : paused ? "TACTICAL PAUSE" : "SIMULATION LIVE";
  resumeButton.textContent = paused ? "▶  RESUME BATTLE" : "Ⅱ  PAUSE BATTLE";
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

function applyScenario(): void {
  battlefield.setMission(missionSelect.value, difficultySelect.value);
  const summaries: Record<string, string> = {
    "northern-relay": "Secure the northern relay station and hold the area for 15 seconds.",
    "river-crossing": "Clear the eastern crossing and secure the bridge approach for 15 seconds.",
    "black-winter": "Break through the fortified line and secure the southern command post."
  };
  missionSummary.textContent = summaries[missionSelect.value];
  savePreferences();
  addMessage("HQ / SYSTEM", "Scenario loaded. The simulation is paused. Issue orders before resuming.");
}

commandInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.ctrlKey) return;

  event.preventDefault();
  const response = battlefield.handleCommand({ type: "resume" });
  addMessage("HQ / SYSTEM", "CTRL+ENTER — " + response);
  // Do not submit or discard any text that may already be in the command box.
  // Releasing focus prevents further dictation while the simulation is running.
  commandInput.blur();
  updateTeamSuggestions();
  updateState();
});

commandInput.addEventListener("focus", () => {
  battlefield.pauseForCommand();
  updateState();
  updateTeamSuggestions();
});
commandInput.addEventListener("beforeinput", () => {
  battlefield.pauseForCommand();
  updateState();
});
commandInput.addEventListener("input", () => {
  battlefield.pauseForCommand();
  updateState();
  updateTeamSuggestions();
});

commandForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = commandInput.value.trim();
  if (!raw) return;
  addMessage("COMMANDER", raw);
  const response = battlefield.handleCommand(parseCommand(raw));
  addMessage("HQ / SYSTEM", response);
  commandInput.value = "";
  commandInput.blur();
  updateTeamSuggestions();
  updateState();
});

resumeButton.addEventListener("click", () => {
  const state = battlefield.getState();
  const response = battlefield.handleCommand({ type: state.paused ? "resume" : "pause" });
  addMessage("HQ / SYSTEM", response);
  updateState();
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
updateState();

addMessage("HQ / SYSTEM", "Tactical simulation ready. Focus the command field to pause. Try “Team 2 north east”, “Section 3 dig in”, or “Deploy all tanks west”.");
