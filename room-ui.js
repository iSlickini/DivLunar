/**
 * Room join / lobby UI overlay for DivLunar multiplayer.
 *
 * Renders a centered panel over the canvas with Create / Join / Quick Join.
 * The game layer wires callbacks via onCreate / onJoin / onQuick / onJoinCode / onClose.
 */
export class RoomUI {
  constructor(container) {
    this.container = container
    this._onCreate = null
    this._onJoin = null
    this._onQuick = null
    this._onJoinCode = null
    this._onClose = null
    this._bound = {}

    this._render()
    this._bind()
  }

  _render() {
    this.container.innerHTML = `
      <div id="room-overlay">
        <div id="room-panel">
          <h1>DivLunar</h1>
          <p id="room-status">Multiplayer Lobby</p>

          <div id="room-actions">
            <button id="btn-create">Create Room</button>
            <button id="btn-join">Join Room</button>
            <button id="btn-quick">Quick Join</button>
          </div>

          <div id="room-join-form" style="display:none;">
            <input type="text" id="room-code-input" placeholder="6-char code" maxlength="6" />
            <button id="btn-join-code">Join</button>
          </div>

          <div id="mm-box" style="display:none;">
            <div id="mm-spinner"></div>
            <div id="mm-count">1 / 2 Players</div>
          </div>

          <div id="room-info" style="display:none;"></div>

          <button id="btn-close" style="display:none;">Close</button>
        </div>
      </div>
    `
  }

  _bind() {
    this._bound.onCreate = () => this._onCreate?.()
    this._bound.onJoin = () => this._onJoin?.()
    this._bound.onQuick = () => this._onQuick?.()
    this._bound.onJoinCode = () => this._onJoinCode?.()
    this._bound.onClose = () => this._onClose?.()

    this.container.querySelector('#btn-create').addEventListener('click', this._bound.onCreate)
    this.container.querySelector('#btn-join').addEventListener('click', this._bound.onJoin)
    this.container.querySelector('#btn-quick').addEventListener('click', this._bound.onQuick)
    this.container.querySelector('#btn-join-code').addEventListener('click', this._bound.onJoinCode)
    this.container.querySelector('#btn-close').addEventListener('click', this._bound.onClose)

    this.container.querySelector('#room-code-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._bound.onJoinCode()
    })
  }

  onCreate(cb) { this._onCreate = cb }
  onJoin(cb) { this._onJoin = cb }
  onQuick(cb) { this._onQuick = cb }
  onJoinCode(cb) { this._onJoinCode = cb }
  onClose(cb) { this._onClose = cb }

  _hideAllSections() {
    this.container.querySelector('#room-actions').style.display = 'none'
    this.container.querySelector('#room-join-form').style.display = 'none'
    this.container.querySelector('#mm-box').style.display = 'none'
    this.container.querySelector('#mm-box').classList.remove('mm-found')
    this.container.querySelector('#room-info').style.display = 'none'
    this.container.querySelector('#btn-close').style.display = 'none'
    this.container.querySelector('#btn-close').textContent = 'Close'
  }

  showLobby() {
    this.container.style.display = 'flex'
    this._hideAllSections()
    this.container.querySelector('#room-actions').style.display = 'flex'
    this.container.querySelector('#room-status').textContent = 'Multiplayer Lobby'
  }

  showMatchmaking(count, needed, statusText = 'Finding players...', found = false) {
    this.container.style.display = 'flex'
    this._hideAllSections()
    const box = this.container.querySelector('#mm-box')
    box.style.display = 'flex'
    box.classList.toggle('mm-found', found)
    this.container.querySelector('#mm-count').textContent = `${count} / ${needed} Players`
    this.container.querySelector('#room-status').textContent = statusText
    const closeBtn = this.container.querySelector('#btn-close')
    closeBtn.style.display = 'inline-block'
    closeBtn.textContent = 'Cancel'
  }

  showHost(code, peerCount) {
    this.container.style.display = 'flex'
    this._hideAllSections()
    this._setInfo(`Hosting — Room: ${code} (${peerCount} peer${peerCount !== 1 ? 's' : ''})`)
    this.container.querySelector('#btn-close').style.display = 'inline-block'
    this.container.querySelector('#room-status').textContent = 'Hosting'
  }

  showJoined(code, peerCount) {
    this.container.style.display = 'flex'
    this._hideAllSections()
    this._setInfo(`Joined — Room: ${code} (${peerCount} peer${peerCount !== 1 ? 's' : ''})`)
    this.container.querySelector('#btn-close').style.display = 'inline-block'
    this.container.querySelector('#room-status').textContent = 'Connected'
  }

  showJoinForm() {
    this.container.style.display = 'flex'
    this._hideAllSections()
    this.container.querySelector('#room-join-form').style.display = 'flex'
    this.container.querySelector('#btn-close').style.display = 'inline-block'
    this.container.querySelector('#btn-close').textContent = 'Back'
    this.container.querySelector('#room-status').textContent = 'Join Room'
    this.container.querySelector('#room-code-input').value = ''
    this.container.querySelector('#room-code-input').focus()
  }

  hide() {
    this.container.style.display = 'none'
  }

  setStatus(text) {
    this.container.querySelector('#room-status').textContent = text
  }

  setPeerCount(n) {
    const info = this.container.querySelector('#room-info')
    if (info.style.display === 'none') return
    const code = info.dataset.code || ''
    info.textContent = n === 0 ? `Room: ${code}` : `Room: ${code} (${n} peer${n !== 1 ? 's' : ''})`
  }

  _setInfo(text) {
    const info = this.container.querySelector('#room-info')
    info.textContent = text
    info.style.display = 'block'
    // stash code for setPeerCount
    const m = text.match(/Room:\s*([A-Z0-9]+)/)
    if (m) info.dataset.code = m[1]
  }
}
