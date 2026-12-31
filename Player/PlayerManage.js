import { PLAYER_DATA } from './PlayerData.js'

const DEG_TO_RAD = Math.PI / 180
const RAD_TO_DEG = 180 / Math.PI

const spriteCache = new Map()

function loadSprite(path, scale) {
  const key = `${path}|${scale}`
  if (spriteCache.has(key)) return spriteCache.get(key)

  const entry = {
    img: null,
    loaded: false,
    drawW: 0,
    drawH: 0,
    halfDrawW: 0,
    halfDrawH: 0,
  }
  spriteCache.set(key, entry)

  const img = new Image()
  img.onload = async () => {
    entry.drawW = img.naturalWidth * scale
    entry.drawH = img.naturalHeight * scale
    entry.halfDrawW = entry.drawW * 0.5
    entry.halfDrawH = entry.drawH * 0.5
    entry.img = img

    if (typeof createImageBitmap === 'function') {
      try {
        entry.img = await createImageBitmap(img)
      } catch {
        // Keep HTMLImageElement fallback
      }
    }
    entry.loaded = true
  }
  img.onerror = () => {
    console.warn(`Failed to load sprite: ${path}`)
  }
  img.src = path

  return entry
}

export function wrapDeg(deg) {
  let d = ((deg + 180) % 360) - 180
  if (d < -180) d += 360
  return d
}

export function lerpAngleDeg(current, target, blend) {
  let diff = ((target - current + 180) % 360) - 180
  if (diff < -180) diff += 360
  return wrapDeg(current + diff * blend)
}

export function getAngleDeg(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX) * RAD_TO_DEG
}

export class Player {
  constructor({
    x = 0,
    y = 0,
    headScale = PLAYER_DATA.head.scale,
    handScale = PLAYER_DATA.hands.scale,
    maxSpeed = PLAYER_DATA.maxSpeed,
    accel = PLAYER_DATA.accel,
    friction = PLAYER_DATA.friction,
    headPath = PLAYER_DATA.sprites.head,
    handPath = PLAYER_DATA.sprites.hand,
  } = {}) {
    this.x = x
    this.y = y
    this.prevX = x
    this.prevY = y
    this.targetX = x
    this.targetY = y
    this.vx = 0
    this.vy = 0

    this.angle = 0 // -180..180 degrees
    this.targetAngle = 0
    this.spriteFacingDeg = PLAYER_DATA.spriteFacingDeg

    this.fallbackRadius = PLAYER_DATA.fallbackRadius
    this.maxSpeed = maxSpeed
    this.accel = accel
    this.friction = friction
    this.hands = PLAYER_DATA.hands
    this.layers = PLAYER_DATA.layers

    this.headSprite = loadSprite(headPath, headScale)
    this.handSprite = loadSprite(handPath, handScale)
  }

  setPosition(x, y) {
    this.x = x
    this.y = y
    this.prevX = x
    this.prevY = y
    this.targetX = x
    this.targetY = y
  }

  update(dt, keys, bounds) {
    this.prevX = this.x
    this.prevY = this.y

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

    const targetVx = ix * this.maxSpeed
    const targetVy = iy * this.maxSpeed
    const rate = len > 0 ? this.accel : this.friction
    const blend = 1 - Math.exp(-rate * dt)

    this.vx += (targetVx - this.vx) * blend
    this.vy += (targetVy - this.vy) * blend

    if (Math.abs(this.vx) < PLAYER_DATA.stopEpsilon) this.vx = 0
    if (Math.abs(this.vy) < PLAYER_DATA.stopEpsilon) this.vy = 0

    this.x += this.vx * dt
    this.y += this.vy * dt

    if (bounds) {
      const half = this.headSprite.loaded
        ? Math.max(this.headSprite.halfDrawW, this.headSprite.halfDrawH)
        : this.fallbackRadius
      if (this.x < half) this.x = half
      else if (this.x > bounds.width - half) this.x = bounds.width - half
      if (this.y < half) this.y = half
      else if (this.y > bounds.height - half) this.y = bounds.height - half
    }
  }

  draw(ctx, x = this.x, y = this.y) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(this.angle * DEG_TO_RAD)

    const layers = this.layers
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i]

      if (layer === 'hands') {
        if (this.handSprite.loaded) {
          const h = this.handSprite
          const { left, right } = this.hands
          ctx.drawImage(h.img, left.x - h.halfDrawW, left.y - h.halfDrawH, h.drawW, h.drawH)
          ctx.drawImage(h.img, right.x - h.halfDrawW, right.y - h.halfDrawH, h.drawW, h.drawH)
        }
      } else if (layer === 'head') {
        if (this.headSprite.loaded) {
          const h = this.headSprite
          if (this.spriteFacingDeg !== 0) {
            ctx.save()
            ctx.rotate(-this.spriteFacingDeg * DEG_TO_RAD)
            ctx.drawImage(h.img, -h.halfDrawW, -h.halfDrawH, h.drawW, h.drawH)
            ctx.restore()
          } else {
            ctx.drawImage(h.img, -h.halfDrawW, -h.halfDrawH, h.drawW, h.drawH)
          }
        } else {
          ctx.fillStyle = PLAYER_DATA.fallbackColor
          ctx.beginPath()
          ctx.arc(0, 0, this.fallbackRadius, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#0d1020'
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.moveTo(0, 0)
          ctx.lineTo(this.fallbackRadius, 0)
          ctx.stroke()
        }
      }
    }

    ctx.restore()
  }
}