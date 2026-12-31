const API_BASE = process.env.API_BASE_URL || 'http://localhost:3001'

async function request(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || `HTTP ${res.status}`)
  }
  return res.json()
}

export const api = {
  createRoom: (code, hostUserId) =>
    request('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ code, host_user_id: hostUserId }),
    }),

  getRoom: (code) => request(`/api/rooms/${encodeURIComponent(code)}`),

  submitResult: (roomCode, winnerUserId, clearTimeMs) =>
    request('/api/match-results', {
      method: 'POST',
      body: JSON.stringify({
        room_code: roomCode,
        winner_user_id: winnerUserId,
        clear_time_ms: clearTimeMs,
      }),
    }),

  getResults: (roomCode) =>
    request(`/api/match-results/${encodeURIComponent(roomCode)}`),
}
