const ID_KEY = 'divlunar_user_id'
const NAME_KEY = 'divlunar_player_name'

export function getUserId() {
  let id = localStorage.getItem(ID_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(ID_KEY, id)
  }
  return id
}

export function getPlayerName() {
  return localStorage.getItem(NAME_KEY) || 'Player'
}

export function setPlayerName(name) {
  localStorage.setItem(NAME_KEY, name.trim() || 'Player')
}
