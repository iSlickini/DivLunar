require('dotenv').config()
const express = require('express')
const cors = require('cors')
const rateLimit = require('express-rate-limit')
const { pool, initSchema } = require('./db')

const app = express()
const PORT = process.env.PORT || 3001

app.use(cors())
app.use(express.json())

const resultLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many result submissions. Slow down.' }
})

app.get('/health', (_req, res) => {
  res.json({ ok: true })
})

app.post('/api/rooms', async (req, res) => {
  const { code, host_user_id } = req.body
  if (!code || !host_user_id) {
    return res.status(400).json({ error: 'code and host_user_id required' })
  }
  try {
    await pool.query(
      'INSERT INTO rooms(code, host_user_id) VALUES($1, $2) ON CONFLICT (code) DO NOTHING',
      [code, host_user_id]
    )
    res.json({ ok: true, code })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'failed to create room' })
  }
})

app.get('/api/rooms/:code', async (req, res) => {
  const { code } = req.params
  try {
    const { rows } = await pool.query(
      'SELECT code, host_user_id, created_at FROM rooms WHERE code = $1',
      [code]
    )
    if (rows.length === 0) {
      return res.status(404).json({ error: 'room not found' })
    }
    res.json(rows[0])
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'failed to fetch room' })
  }
})

app.post('/api/match-results', resultLimiter, async (req, res) => {
  const { room_code, winner_user_id, clear_time_ms } = req.body
  if (!room_code || !winner_user_id || clear_time_ms === undefined) {
    return res.status(400).json({ error: 'room_code, winner_user_id, clear_time_ms required' })
  }
  if (clear_time_ms < 0) {
    return res.status(400).json({ error: 'clear_time_ms must be non-negative' })
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO match_results(room_code, winner_user_id, clear_time_ms)
       VALUES($1, $2, $3)
       RETURNING id, room_code, winner_user_id, clear_time_ms, submitted_at`,
      [room_code, winner_user_id, clear_time_ms]
    )
    res.status(201).json({ ok: true, result: rows[0] })
  } catch (err) {
    console.error(err)
    if (err.code === '23503') {
      return res.status(404).json({ error: 'room not found' })
    }
    res.status(500).json({ error: 'failed to submit result' })
  }
})

app.get('/api/match-results/:room_code', async (req, res) => {
  const { room_code } = req.params
  try {
    const { rows } = await pool.query(
      `SELECT id, room_code, winner_user_id, clear_time_ms, submitted_at
       FROM match_results
       WHERE room_code = $1
       ORDER BY submitted_at DESC
       LIMIT 50`,
      [room_code]
    )
    res.json({ results: rows })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'failed to fetch results' })
  }
})

initSchema()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`DivLunar API listening on :${PORT}`)
    })
  })
  .catch((err) => {
    console.error('Failed to init schema', err)
    process.exit(1)
  })
