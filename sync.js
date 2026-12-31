const HOST_INTERVAL_MS = 50 // ~20 Hz host simulation / broadcast

/**
 * Host side of the Host-Peer Star sync.
 *
 * Runs at 20 Hz:
 *   1. Gather local input + every peer's latest input
 *   2. Step the game simulation
 *   3. Broadcast the authoritative state to peers
 *
 * @param {import('./network.js').Network} network
 * @param {() => {x:number,y:number}} getLocalInput      host's own input
 * @param {(inputs: Record<string,{x,y}>, dt:number) => void} stepGame   mutates sim
 * @param {() => object} getGameState                   serializable state snapshot
 */
export class HostSync {
  constructor(network, getLocalInput, stepGame, getGameState) {
    this.network = network
    this.getLocalInput = getLocalInput
    this.stepGame = stepGame
    this.getGameState = getGameState
    this.running = false
    this.timer = null
    this.tick = 0
    this.lastTime = 0
  }

  start() {
    if (this.running) return
    this.running = true
    this.tick = 0
    this.lastTime = performance.now()
    this._tick()
  }

  stop() {
    this.running = false
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  _tick() {
    if (!this.running) return

    const now = performance.now()
    let dt = (now - this.lastTime) / 1000
    dt = Math.min(dt, 0.1) // cap on tab switch
    this.lastTime = now

    // Gather inputs: host (local) + all peers
    const inputs = { [this.network.myUserId]: this.getLocalInput() }
    for (const [uid, input] of Object.entries(this.network.getPeerInputs())) {
      inputs[uid] = input
    }

    // Step simulation, then broadcast authoritative state
    this.stepGame(inputs, dt)

    const state = this.getGameState()
    state.tick = this.tick++
    this.network.broadcastState(state)

    this.timer = setTimeout(() => this._tick(), HOST_INTERVAL_MS)
  }
}

/**
 * Peer side of the Host-Peer Star sync.
 *
 * - Sends local input to the host at 20 Hz.
 * - Applies the host's authoritative game state whenever it arrives.
 *
 * @param {import('./network.js').Network} network
 * @param {() => {x:number,y:number}} getLocalInput   this peer's input
 * @param {(input: {x,y,seq}) => void} sendInput      sends input to host
 * @param {(state: object) => void} applyState        applies host state to local sim
 */
export class PeerSync {
  constructor(network, getLocalInput, sendInput, applyState) {
    this.network = network
    this.getLocalInput = getLocalInput
    this.sendInput = sendInput
    this.applyState = applyState
    this.running = false
    this.timer = null
    this.seq = 0
  }

  start() {
    if (this.running) return
    this.running = true
    this._sendLoop()
  }

  stop() {
    this.running = false
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  _sendLoop() {
    if (!this.running) return
    const input = { ...this.getLocalInput(), seq: this.seq++ }
    this.sendInput(input)
    this.timer = setTimeout(() => this._sendLoop(), HOST_INTERVAL_MS)
  }
}
