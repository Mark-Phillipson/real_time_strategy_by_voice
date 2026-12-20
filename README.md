# Frontline Command

A single-player, voice-first real-time strategy prototype set in a near-future World War III scenario.

The player commands squads and armour through a chat-style command console. The battlefield uses tactical pause so a player who dictates orders through assistive technology is not losing game time while composing them.

## Accessibility contract

**Speech recognition is deliberately out of scope.** The game does not request microphone access, listen for speech, transcribe audio, or integrate directly with Talon, Windows Voice Access, Dragon, or any other assistive technology.

The command console is a standard HTML text area and form. Players use their existing system-wide assistive technology to focus the field, dictate text, and submit it. The game reacts to ordinary browser focus and input events:

- Focusing the command field pauses the simulation before dictation begins.
- Team shortcuts `game team one` through `game team four` start a staged order by placing `Team 1` through `Team 4` in the command field and keeping focus there. Dictate the remaining destination or action (for example, `grid echo six`) and press Enter to transmit the combined order.\n- The interface displays the matching Talon command beside each control: `game mission`, `game difficulty`, `game restart`, `game command`, `game transmit`, and `game resume`. Active team suggestions show `game team one` through `game team four`. These commands are supplied by the companion files in the `talon_my_stuff/games/frontline_command` folder; the game itself does not integrate with Talon.
- The game handles these combinations itself rather than using browser-native HTML `accesskey`. Shortcuts focus controls; they do not activate buttons or change selections. Use your usual voice command to activate a focused button.
- The shortcuts avoid the standard published Microsoft Edge keyboard combinations. The page ignores AltGr so alternate keyboard layouts are not treated as shortcuts.
- The first text edit also pauses the simulation, including dictation inserted by assistive technology.
- After each submitted order the field releases focus, so the next order must focus it again and therefore triggers the pause before the next utterance.
- Orders are parsed and applied while time is stopped.
- The simulation stays paused until the player issues “resume”, presses Ctrl+Enter in the command box, or activates Resume Battle.
- The player can say “pause” at any time to stop the simulation.
- Ctrl+Enter in the command box is a dedicated resume shortcut; it does not submit or clear any text currently in the box.
- Press Up Arrow at the start of the command field to recall the latest submitted order. Keep pressing Up for older orders, and Down to move towards newer orders or restore the draft. The latest 25 orders are remembered in this browser.
- When no previous orders exist, Up Arrow cycles through common starter orders such as Status report, Help, team movement, Dig in, Attack, Pause, and Resume. The selected suggestion appears in the command field and can be edited before transmission.

No keyboard shortcuts, mouse-only map interactions, or in-game speech facilities are required for issuing orders.

## Technology

- **Phaser 4.2.1** — battlefield rendering and real-time simulation.
- **TypeScript** — command parsing and game rules.
- **Vite** — development server and static production build.
- **Browser localStorage** — mission and difficulty preferences, plus completed mission IDs.

There is no game server, account, telemetry, or backend dependency. The production build is static and can be hosted on any static web host. Players only need a modern web browser; no local game installation is needed.

## Run locally

To run the game on Windows, use PowerShell. You only need Node.js for running the development server and building the project; the game itself runs in your browser.

### 1. Install Node.js

Install the **Node.js 22 LTS** release from [nodejs.org](https://nodejs.org/en/download/). npm is included with Node.js.

After installation, open a new PowerShell window and check that both are available:

```powershell
node --version
npm --version
```

### 2. Download the game

Clone the prototype branch from GitHub. The example below puts the project in `C:\Development\real_time_strategy_by_voice`:

```powershell
New-Item -ItemType Directory -Force C:\Development | Out-Null
Set-Location C:\Development
git clone --branch feature/voice-first-rts-prototype --single-branch https://github.com/Mark-Phillipson/real_time_strategy_by_voice.git
Set-Location .\real_time_strategy_by_voice
```

This requires Git to be installed. If you already have a local copy of the repository, you do not need to clone it again; change to the repository folder and run `git pull` to get the latest branch changes.

### 3. Install the project dependencies

Run this once after cloning, or again whenever the project dependencies change:

```powershell
npm install
```

### 4. Start the game

From the project folder, run:

```powershell
npm run dev
```

Vite starts a local development server. PowerShell displays a local address, normally:

```text
http://localhost:5173/
```

Open that address in Microsoft Edge. The game should appear, initially paused and ready for orders. Keep the PowerShell window open while playing; it is hosting the development server.

To stop the server, return to PowerShell and press `Ctrl+C`.

### 5. Start it again later

Once the project has been cloned and its dependencies installed, you do not need to repeat those setup steps. Open PowerShell and run:

```powershell
Set-Location C:\Development\real_time_strategy_by_voice
npm run dev
```

Then open [http://localhost:5173/](http://localhost:5173/) in Edge.

### Optional: check a production build

To check that TypeScript and the production bundle build successfully:

```powershell
npm run build
```

To serve that production build locally:

```powershell
npm run preview
```

Use the local URL printed by Vite to open the preview in your browser. The normal development command is still `npm run dev`.

## Current prototype

- Three selectable operations with distinct objective locations and enemy layouts.
- Four difficulty settings: Easy, Standard, Hard, and Impossible.
- Four friendly formations, including an armoured team.
- Enemy forces, unit movement, automatic combat on contact, waypoint pausing and resuming, health, and defensive posture.
- Capture objective and win/loss state.
- Natural-language command parser for compass movement, 5-by-10 grid-coordinate movement, digging in, attacking, holding position, pause, resume, status, help, and restart.
- Accessible team suggestions appear when the player dictates “team”, with active team names available as large selectable choices.
- Mission and difficulty preferences stored in browser localStorage.

### Example orders

- Take team 2 north east
- Team 2 to grid B4
- Move section three to C7
- Team 1 west
- Section three dig in
- Deploy all tanks west
- All units attack
- Team 2 hold position
- Status report
- Pause
- Resume

## Planned direction

1. Improve order grammar, confirmation, and command history.
2. Add proper unit selection, formations, cover, suppression, line of sight, and vehicle behaviour without making mouse input mandatory.
3. Add mission objectives, campaign progression, briefings, and more difficulty tuning.
4. Add save/resume of campaign state in localStorage.
5. Improve map art, audio, animations, and battlefield feedback.
6. Add automated parser and simulation tests.

The initial prototype is intentionally a small vertical slice. It establishes the browser architecture and, above all, the pause-first accessibility model before expanding the strategy systems.
