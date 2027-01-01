import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/jetbrains-mono/800.css';
import './styles/main.css';
import { SocketClient } from './multiplayer/SocketClient.js';
import { UIManager } from './ui/UIManager.js';
import { loadSettings } from './ui/Settings.js';
import { DooDooGame } from './game/Game.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');

const settings = loadSettings();
const socketClient = new SocketClient();

let game = null;

const ui = new UIManager(uiRoot, settings, {
  onCreateRoom: (name) => game?.createRoom(name),
  onCreateBotRoom: (name, difficulty) => game?.createBotRoom(name, difficulty),
  onJoinRoom: (code, name) => game?.joinRoom(code, name),
  onLeaveRoom: () => game?.leaveRoom(),
  onToggleReady: (ready) => game?.toggleReady(ready),
  onRematch: () => game?.requestRematch(),
  onPause: () => game?.setPaused(true),
  onResume: () => game?.setPaused(false),
  onToggleMute: () => game?.toggleMute(),
  onSettingsChange: (next) => game?.applySettings(next),
});

game = new DooDooGame(canvas, socketClient, ui, settings);
socketClient.connect();

// Read-only diagnostics snapshot for troubleshooting / automated tests
window.__DOODOO_DEBUG__ = () => ({
  mode: game.mode,
  roomCode: game.roomCode,
  myId: game.myId,
  slot: game.mySlot,
  connected: socketClient.connected,
  serverUrl: socketClient.serverUrl || window.location.origin,
  transport: socketClient.socket?.io?.engine?.transport?.name || null,
  pos: { x: game.physics.state.x, y: game.physics.state.y, z: game.physics.state.z },
  yaw: game.controls.yaw,
  pitch: game.controls.pitch,
  activeWeapon: game.activeWeapon,
  health: game.latestMe?.health,
  kills: game.latestMe?.kills,
  ammo: game.latestMe?.ammo,
  oppPos: game.latestOpp ? { x: game.latestOpp.x, y: game.latestOpp.y, z: game.latestOpp.z } : null,
  oppHealth: game.latestOpp?.health,
  fps: Math.round(game.currentFps),
  rifleModel: game.weapons.rifleInfo,
  vmPose: {
    pos: game.weapons.root.position.toArray().map((n) => +n.toFixed(4)),
    rot: [game.weapons.root.rotation.x, game.weapons.root.rotation.y, game.weapons.root.rotation.z].map((n) => +n.toFixed(4)),
  },
});

window.addEventListener('beforeunload', () => {
  game?.dispose();
  socketClient?.disconnect();
});
