import { Player, lerpAngleDeg, getAngleDeg } from './Player/PlayerManage.js'
import { PLAYER_DATA } from './Player/PlayerData.js'
import { Network, makeRoomCode } from './network.js'
import { HostSync, PeerSync } from './sync.js'
import { RoomUI } from './room-ui.js'
import { MatchMManage } from './Matchmaking/MatchMManage.js'
import { MapManage } from './Map/MapManage.js'

const FIXED_DT = 1 / 60
const MAX_FRAME_DT = 0.05


// Canvas 

const canvas = document.getElementById('game')
const ctx = canvas.getContext('2d', { alpha: false })

const view = { width: 0, height: 0 }
const map = new MapManage({ bgColor: '#7b7d8a' })

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  view.width = window.innerWidth
  view.height = window.innerHeight
  canvas.width = Math.floor(view.width * dpr)
  canvas.height = Math.floor(view.height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  map.resize(view.width, view.height)
}
resize()
window.addEventListener('resize', resize)


// UI overlays

const roomContainer = document.createElement('div')
roomContainer.id = 'room-container'
document.body.appendChild(roomContainer)
const roomUI = new RoomUI(roomContainer)

const hudWrap = document.createElement('div')
hudWrap.id = 'hud-wrap'
hudWrap.innerHTML = `
  <div id="hud-info"></div>
  <button id="btn-leave">Leave</button>
`
document.body.appendChild(hudWrap)
const hudEl = hudWrap.querySelector('#hud-info')

const hostLostEl = document.createElement('div')
hostLostEl.id = 'host-lost-banner'
hostLostEl.innerHTML = `
  <div id="host-lost-card">
    <p>Host disconnected</p>
    <div id="host-lost-actions">
      <button id="btn-swap-host">Host New Room</button>
      <button id="btn-lost-lobby">Back to Lobby</button>
    </div>
  </div>
`
document.body.appendChild(hostLostEl)

const fpsEl = document.createElement('div')
fpsEl.id = 'fps-counter'
fpsEl.textContent = '-- FPS'
document.body.appendChild(fpsEl)


// Input tracking

const keys = new Set()
window.addEventListener('keydown', (e) => keys.add(e.code))
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())

const mouse = { x: 0, y: 0, moved: false }
window.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX
  mouse.y = e.clientY
  mouse.moved = true
})

let inputSeq = 0
const _localInput = { x: 0, y: 0, angle: 0, seq: 0 }
const _tempKeys = new Set()

function getInput() {
  let ix = 0
  let iy = 0
  if (keys.has('KeyW') || keys.has('ArrowUp')) iy -= 1
  if (keys.has('KeyS') || keys.has('ArrowDown')) iy += 1
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1
  const len = Math.hypot(ix, iy)
  if (len > 0) {
    ix /= len
    iy /= len
  }
  const me = players.get(myUserId)
  _localInput.x = ix
  _localInput.y = iy
  _localInput.angle = me ? me.angle : 0
  _localInput.seq = inputSeq++
  return _localInput
}

function stepPlayerFromInput(player, input, dt) {
  _tempKeys.clear()
  if (input.y < 0) _tempKeys.add('KeyW')
  if (input.y > 0) _tempKeys.add('KeyS')
  if (input.x < 0) _tempKeys.add('KeyA')
  if (input.x > 0) _tempKeys.add('KeyD')
  player.update(dt, _tempKeys, map.bounds)
}


// Players & state

const players = new Map()
let myUserId = null
let isHost = false
let roomCode = ''
let isJoining = false
let everConnected = false
let joinStartedAt = 0
let gameStarted = false
let hostUserId = null
let rafId = 0
const matchmaking = new MatchMManage({
  roomUI,
  NetworkClass: Network,
  onError,
  onMatchReady: async ({ network: net, info, joinStartedAt: startedAt }) => {
    network = net
    joinStartedAt = startedAt
    everConnected = net.connectedPeerCount > 0

    network.onPeerJoin = onPeerJoin
    network.onPeerLeave = onPeerLeave
    network.onError = onError
    network.onGameState = info.isHost ? null : applyGameState

    await startGame(info)
  },
})
let network = null
let sync = null

function updateHud() {
  if (!network || !roomCode) return
  const n = network.connectedPeerCount

  if (isHost) {
    hudEl.textContent =
      n === 0
        ? `Host · Room: ${roomCode} · Waiting...`
        : `Host · Room: ${roomCode} · ${n} peer${n !== 1 ? 's' : ''}`
  } else {
    if (n > 0) {
      hudEl.textContent = `Peer · Room: ${roomCode} · Connected`
    } else if (everConnected) {
      hudEl.textContent = `Peer · Room: ${roomCode} · Host disconnected`
    } else {
      hudEl.textContent = `Peer · Room: ${roomCode} · Connecting...`
    }
  }
}

function createPlayer(userId, x, y) {
  const p = new Player({ x, y })
  players.set(userId, p)
  return p
}

function getGameState() {
  const playersObj = {}
  for (const [userId, player] of players) {
    playersObj[userId] = {
      x: Math.round(player.x * 10) / 10,
      y: Math.round(player.y * 10) / 10,
      a: Math.round(player.angle * 10) / 10,
    }
  }
  return { hostId: myUserId, players: playersObj }
}

function applyGameState(state) {
  if (!gameStarted) return
  if (state.hostId) hostUserId = state.hostId
  const incoming = state.players
  if (!incoming) return

  for (const userId in incoming) {
    const data = incoming[userId]
    let player = players.get(userId)
    if (!player) {
      player = createPlayer(userId, data.x, data.y)
      if (Number.isFinite(data.a)) {
        player.angle = data.a
        player.targetAngle = data.a
      }
      continue
    }

    if (userId === myUserId) {
      const err = Math.hypot(data.x - player.x, data.y - player.y)
      if (err > 120) {
        player.setPosition(data.x, data.y)
      }
    } else {
      player.targetX = data.x
      player.targetY = data.y
      if (Number.isFinite(data.a)) player.targetAngle = data.a
    }
  }

  for (const userId of players.keys()) {
    if (!(userId in incoming)) {
      players.delete(userId)
    }
  }
}

// Network lifecycle

async function stopGame() {
  gameStarted = false
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (sync) {
    sync.stop()
    sync = null
  }
  if (network) {
    await network.leave()
    network = null
  }
  players.clear()
  myUserId = null
  hostUserId = null
  isHost = false
  roomCode = ''
  everConnected = false
  isJoining = false
  hudWrap.style.display = 'none'
  hostLostEl.style.display = 'none'
}

function onPeerJoin({ peerId, userId }) {
  everConnected = true
  const ms = joinStartedAt ? Math.round(performance.now() - joinStartedAt) : 0
  console.log(`[net] peer joined in ${ms}ms`, peerId, userId)

  roomUI.setPeerCount(network.connectedPeerCount)
  updateHud()
  if (userId && !players.has(userId)) {
    createPlayer(userId, map.centerX, map.centerY)
  }
}

function onPeerLeave({ userId }) {
  console.log('[net] peer left', userId)
  if (userId) players.delete(userId)
  roomUI.setPeerCount(network.connectedPeerCount)
  updateHud()

  if (!isHost && gameStarted && everConnected) {
    const hostLeft = (hostUserId && userId === hostUserId) || network.connectedPeerCount === 0
    if (hostLeft) {
      hostLostEl.style.display = 'flex'
    }
  }
}

window.addEventListener('beforeunload', () => {
  if (matchmaking.network) matchmaking.network.leave()
  network?.leave()
})

function onError(err) {
  console.error('[network]', err)
  roomUI.setStatus('Network error: ' + (err.message || err.code))
}

async function startGame(info) {
  gameStarted = true
  myUserId = info.userId
  isHost = info.isHost
  hostUserId = isHost ? myUserId : null
  roomCode = info.code

  roomUI.hide()
  hudWrap.style.display = 'flex'
  updateHud()

  if (!players.has(myUserId)) {
    createPlayer(myUserId, map.centerX, map.centerY)
  }
  for (const { userId } of network.connectedPeers.values()) {
    if (userId && !players.has(userId)) {
      createPlayer(userId, map.centerX, map.centerY)
    }
  }

  if (isHost) {
    // Fixed-timestep loop runs simulation; HostSync only broadcasts at 20 Hz
    sync = new HostSync(network, getInput, () => {}, getGameState)
    sync.start()
  } else {
    sync = new PeerSync(
      network,
      getInput,
      (input) => network.sendInput(input),
      applyGameState
    )
    sync.start()
    network.onGameState = applyGameState
  }

  let lastTime = performance.now()
  let accumulator = 0
  let fpsFrames = 0
  let fpsLastUpdate = lastTime

  function loop(now) {
    if (!gameStarted) return
    const dt = Math.min((now - lastTime) / 1000, MAX_FRAME_DT)
    lastTime = now
    accumulator += dt

    // 1. Fixed 60 Hz simulation step (identical speed on 60Hz, 144Hz, 180Hz)
    if (isHost) {
      while (accumulator >= FIXED_DT) {
        const localInput = getInput()
        const me = players.get(myUserId)
        if (me) stepPlayerFromInput(me, localInput, FIXED_DT)

        const peerInputs = network.getPeerInputs()
        for (const uid in peerInputs) {
          let p = players.get(uid)
          if (!p) p = createPlayer(uid, map.centerX, map.centerY)
          stepPlayerFromInput(p, peerInputs[uid], FIXED_DT)
        }
        accumulator -= FIXED_DT
      }
    } else {
      const me = players.get(myUserId)
      while (accumulator >= FIXED_DT) {
        if (me) me.update(FIXED_DT, keys, map.bounds)
        accumulator -= FIXED_DT
      }

      // Smooth remote players from 20 Hz snapshots to full monitor FPS
      const interp = 1 - Math.exp(-14 * dt)
      for (const [userId, player] of players) {
        if (userId !== myUserId) {
          player.x += (player.targetX - player.x) * interp
          player.y += (player.targetY - player.y) * interp
        }
      }
    }

    const alpha = accumulator / FIXED_DT
    const turnBlend = 1 - Math.exp(-PLAYER_DATA.turnSmooth * dt)

    const me = players.get(myUserId)
    if (me) {
      const rx = me.prevX + (me.x - me.prevX) * alpha
      const ry = me.prevY + (me.y - me.prevY) * alpha
      map.updateCamera(rx, ry)
      if (mouse.moved) {
        me.angle = getAngleDeg(rx, ry, mouse.x + map.camLeft, mouse.y + map.camTop)
      }
    }

    // Smoothly rotate remote players (both Host and Peer)
    if (isHost) {
      const peerInputs = network.getPeerInputs()
      for (const uid in peerInputs) {
        const p = players.get(uid)
        const a = peerInputs[uid].angle
        if (p && Number.isFinite(a)) p.targetAngle = a
      }
    }
    for (const [userId, player] of players) {
      if (userId !== myUserId) {
        player.angle = lerpAngleDeg(player.angle, player.targetAngle, turnBlend)
      }
    }

    // 2. FPS readout (~4x/sec)
    fpsFrames += 1
    const elapsed = now - fpsLastUpdate
    if (elapsed >= 250) {
      if (elapsed < 1000) {
        fpsEl.textContent = `${Math.round((fpsFrames * 1000) / elapsed)} FPS`
      }
      fpsFrames = 0
      fpsLastUpdate = now
    }

    // 3. Render map frame + interpolated players
    map.drawBackground(ctx)
    map.beginCamera(ctx)

    for (const [userId, player] of players) {
      if (isHost || userId === myUserId) {
        const rx = player.prevX + (player.x - player.prevX) * alpha
        const ry = player.prevY + (player.y - player.prevY) * alpha
        player.draw(ctx, rx, ry)
      } else {
        player.draw(ctx, player.x, player.y)
      }
    }

    map.endCamera(ctx)

    rafId = requestAnimationFrame(loop)
  }

  rafId = requestAnimationFrame(loop)
}

async function connectRoom(code, hostFlag) {
  if (isJoining || matchmaking.active) return
  isJoining = true
  everConnected = false
  joinStartedAt = performance.now()
  roomUI.setStatus(hostFlag ? 'Creating room...' : 'Joining room...')

  try {
    network = new Network()
    network.onPeerJoin = onPeerJoin
    network.onPeerLeave = onPeerLeave
    network.onError = onError
    if (!hostFlag) network.onGameState = applyGameState

    const info = await network.joinGameRoom(code, hostFlag)
    roomUI.setPeerCount(info.peerCount)
    if (hostFlag) roomUI.showHost(info.code, info.peerCount)
    else roomUI.showJoined(info.code, info.peerCount)
    await startGame(info)
  } catch (err) {
    console.error('[net] failed to join', err)
    roomUI.setStatus('Failed to connect — try again')
    isJoining = false
  }
}

function onCreate() {
  return connectRoom(makeRoomCode(), true)
}

function onJoinCode() {
  const inputEl = roomContainer.querySelector('#room-code-input')
  const code = inputEl.value.trim().toUpperCase()
  if (!code || code.length !== 6) {
    roomUI.setStatus('Enter a 6-char room code')
    return
  }
  return connectRoom(code, false)
}

async function onCloseOverlay() {
  if (matchmaking.active) {
    await matchmaking.cancel()
    return
  }
  if (network) {
    await network.leave()
    network = null
  }
  isJoining = false
  everConnected = false
  roomUI.showLobby()
}

roomUI.onCreate(onCreate)
roomUI.onJoin(() => roomUI.showJoinForm())
roomUI.onQuick(() => matchmaking.startQuickJoin())
roomUI.onJoinCode(onJoinCode)
roomUI.onClose(onCloseOverlay)

hudWrap.querySelector('#btn-leave').addEventListener('click', async () => {
  await stopGame()
  roomUI.showLobby()
})

hostLostEl.querySelector('#btn-lost-lobby').addEventListener('click', async () => {
  await stopGame()
  roomUI.showLobby()
})

hostLostEl.querySelector('#btn-swap-host').addEventListener('click', async () => {
  await stopGame()
  await connectRoom(makeRoomCode(), true)
})

roomUI.showLobby()
