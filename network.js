import { joinRoom } from 'https://esm.sh/trystero@0.27.0?bundle'

const APP_ID = 'divlunar.game'
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no ambiguous chars

// TURN / STUN relay config (Metered free tier).
// Paste your own iceServers array here from the Metered dashboard.
// Anyone can inspect client JS via F12, so keep it on a capped/free plan.
const RTC_CONFIG = {
  iceServers: [
    { urls: "stun:stun.relay.metered.ca:80" },
    { urls: "turn:global.relay.metered.ca:80", username: "440e1800fc7dbfa4a1c2b5a2", credential: "bL2bOlhbS58Wy9ya" },
    { urls: "turn:global.relay.metered.ca:80?transport=tcp", username: "440e1800fc7dbfa4a1c2b5a2", credential: "bL2bOlhbS58Wy9ya" },
    { urls: "turn:global.relay.metered.ca:443", username: "440e1800fc7dbfa4a1c2b5a2", credential: "bL2bOlhbS58Wy9ya" },
    { urls: "turns:global.relay.metered.ca:443?transport=tcp", username: "440e1800fc7dbfa4a1c2b5a2", credential: "bL2bOlhbS58Wy9ya" },
  ],
}

export function makeRoomCode() {
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  }
  return code
}

/**
 * Thin wrapper around Trystero for DivLunar's Host-Peer Star topology.
 *
 * - Host creates/joins a game room, owns the authoritative game state.
 * - Peers join the same room, send input to the host.
 *
 * Trystero handles WebRTC signaling via public relays (no game server).
 */
export class Network {
  constructor() {
    this.room = null
    this.isHost = false
    this.myPeerId = null
    this.myUserId = null
    this.roomCode = null
    this.connectedPeers = new Map() // peerId -> { userId }

    this._gameState = null   // trystero makeState('game')  -> host writes, all read
    this._inputState = null  // trystero makeUserState('input') -> each peer writes own slot

    // Callbacks set by the game layer
    this.onGameState = null   // (state)        peers: host's authoritative state
    this.onPeerJoin = null    // ({peerId, userId})
    this.onPeerLeave = null   // ({peerId})
    this.onError = null       // (err)
  }

  /**
   * Join (or create) a game room by 6-char code.
   * @param {string} code - 6-char room code
   * @param {boolean} isHost - true if this peer runs the simulation
   */
  async joinGameRoom(code, isHost = false) {
    this.roomCode = code
    this.isHost = isHost

    // identity: 'none' => each tab gets a fresh ephemeral userId,
    // so 2-tab local testing works in one browser profile.
    const room = joinRoom({ appId: APP_ID, identity: 'none', rtcConfig: RTC_CONFIG }, code)
    this.room = room

    room.onPeerJoin(({ peerId, userId }) => {
      this.connectedPeers.set(peerId, { userId })
      this.onPeerJoin?.({ peerId, userId })
    })

    room.onPeerLeave(({ peerId }) => {
      const entry = this.connectedPeers.get(peerId)
      this.connectedPeers.delete(peerId)
      this.onPeerLeave?.({ peerId, userId: entry?.userId })
    })

    room.onError((err) => {
      console.error('[trystero]', err.code, err.message)
      this.onError?.(err)
    })

    const self = await room.getSelf()
    this.myPeerId = self.peerId
    this.myUserId = self.userId

    // Shared game state (host-authoritative). Host writes; peers render from it.
    this._gameState = room.makeState('game', { players: {}, tick: 0 })
    this._gameState.onChange((state) => {
      this.onGameState?.(state)
    })

    // Per-user input: each peer writes their own slot; host reads all slots.
    this._inputState = room.makeUserState('input', { x: 0, y: 0, angle: 0, seq: 0 })

    return {
      code: this.roomCode,
      peerId: this.myPeerId,
      userId: this.myUserId,
      isHost: this.isHost,
      peerCount: this.connectedPeers.size,
    }
  }

  // ---- Host only ----

  /** Broadcast the authoritative game state to all peers. */
  broadcastState(state) {
    if (!this.isHost || !this._gameState) return
    this._gameState.set(state)
  }

  /** Read the latest input from every connected peer (excludes self). */
  getPeerInputs() {
    if (!this._inputState) return {}
    const all = this._inputState.getAll()
    const peerInputs = {}
    for (const [uid, input] of Object.entries(all)) {
      if (uid !== this.myUserId) peerInputs[uid] = input
    }
    return peerInputs
  }

  // ---- Peer only ----

  /** Send this peer's input to the host. */
  sendInput(input) {
    if (this.isHost || !this._inputState) return
    this._inputState.set(input)
  }

  get connectedPeerCount() {
    return this.connectedPeers.size
  }

  async leave() {
    if (this.room) {
      try { await this.room.leave() } catch (e) {}
      this.room = null
    }
  }
}
