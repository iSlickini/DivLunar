const DEFAULT_QUEUE_ROOM = 'DIVLUNAR_MM_V1'
const DEFAULT_MIN_PLAYERS = 2
const DEFAULT_LAUNCH_DELAY_MS = 600

export class MatchMManage {
  constructor({
    roomUI,
    NetworkClass,
    onMatchReady,
    onError,
    queueRoom = DEFAULT_QUEUE_ROOM,
    minPlayers = DEFAULT_MIN_PLAYERS,
    launchDelayMs = DEFAULT_LAUNCH_DELAY_MS,
  }) {
    this.roomUI = roomUI
    this.NetworkClass = NetworkClass
    this.onMatchReady = onMatchReady
    this.onError = onError
    this.queueRoom = queueRoom
    this.minPlayers = minPlayers
    this.launchDelayMs = launchDelayMs

    this.network = null
    this.inMatchmaking = false
    this.isJoining = false
    this.matchTimer = null
    this.joinStartedAt = 0
  }

  get active() {
    return this.inMatchmaking || this.isJoining
  }

  async startQuickJoin() {
    if (this.active) return
    this.isJoining = true
    this.inMatchmaking = true
    this.joinStartedAt = performance.now()
    this.roomUI.showMatchmaking(1, this.minPlayers, 'Finding players...', false)

    try {
      const net = new this.NetworkClass()
      this.network = net

      net.onPeerJoin = () => this.check()
      net.onPeerLeave = () => this.check()
      net.onError = (err) => this.onError?.(err)

      await net.joinGameRoom(this.queueRoom, false)

      // Guard in case user hit Cancel while awaiting joinGameRoom
      if (!this.inMatchmaking || this.network !== net) {
        await net.leave()
        return
      }

      this.check()
    } catch (err) {
      console.error('[matchmaking] failed to start', err)
      await this.cancel('Matchmaking failed — try again')
    } finally {
      this.isJoining = false
    }
  }

  check() {
    if (!this.inMatchmaking || !this.network) return
    const total = this.network.connectedPeerCount + 1

    if (total < this.minPlayers) {
      this._clearTimer()
      this.roomUI.showMatchmaking(total, this.minPlayers, 'Finding players...', false)
      return
    }

    this.roomUI.showMatchmaking(total, this.minPlayers, 'Match found!', true)
    if (this.matchTimer) return

    this.matchTimer = setTimeout(() => {
      this.matchTimer = null
      if (!this.inMatchmaking || !this.network) return
      if (this.network.connectedPeerCount + 1 < this.minPlayers) {
        this.check()
        return
      }

      // Deterministic host election (lowest userId becomes Host)
      const net = this.network
      const ids = [net.myUserId]
      for (const { userId } of net.connectedPeers.values()) {
        if (userId) ids.push(userId)
      }
      ids.sort()
      const electedHost = ids[0] === net.myUserId

      // Transfer ownership of the live network connection to main.js
      this.inMatchmaking = false
      this.network = null
      net.isHost = electedHost

      this.onMatchReady({
        network: net,
        joinStartedAt: this.joinStartedAt,
        info: {
          code: 'MATCH',
          userId: net.myUserId,
          isHost: electedHost,
          peerCount: net.connectedPeerCount,
        },
      })
    }, this.launchDelayMs)
  }

  async cancel(statusMessage = null) {
    this._clearTimer()
    this.inMatchmaking = false
    this.isJoining = false

    const net = this.network
    this.network = null
    if (net) {
      await net.leave()
    }

    this.roomUI.showLobby()
    if (statusMessage) {
      this.roomUI.setStatus(statusMessage)
    }
  }

  _clearTimer() {
    if (this.matchTimer) {
      clearTimeout(this.matchTimer)
      this.matchTimer = null
    }
  }
}
