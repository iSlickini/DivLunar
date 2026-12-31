export class MapManage {
  constructor({
    width = null,
    height = null,
    bgColor = '#0d1020',
    gridSize = 64,
    gridColor = 'rgba(255, 255, 255, 0.06)',
    cellSize = 300,
  } = {}) {
    this.fixedSize = width !== null && height !== null
    this.width = width ?? 0
    this.height = height ?? 0
    this.viewW = 0
    this.viewH = 0
    this.bounds = { width: this.width, height: this.height }

    this.bgColor = bgColor
    this.gridSize = gridSize
    this.gridColor = gridColor
    this._gridTile = gridSize > 0 ? this._bakeGridTile() : null
    this._gridPattern = null

    this.cellSize = cellSize
    this.cols = 0
    this.rows = 0
    this.grid = []
    this.objects = []

    this.camX = 0
    this.camY = 0

    if (this.fixedSize) {
      this._initGrid()
    }
  }

  get centerX() {
    return this.width * 0.5
  }

  get centerY() {
    return this.height * 0.5
  }

  get camLeft() {
    return this.fixedSize ? this.camX - this.viewW * 0.5 : 0
  }

  get camTop() {
    return this.fixedSize ? this.camY - this.viewH * 0.5 : 0
  }

  _bakeGridTile() {
    const size = this.gridSize
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const g = c.getContext('2d')

    g.fillStyle = this.bgColor
    g.fillRect(0, 0, size, size)

    // Left + top edges only so tiled cells have crisp 1px seams (no double lines)
    g.strokeStyle = this.gridColor
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(0.5, 0)
    g.lineTo(0.5, size)
    g.moveTo(0, 0.5)
    g.lineTo(size, 0.5)
    g.stroke()

    return c
  }

  _initGrid() {
    this.cols = Math.max(1, Math.ceil(this.width / this.cellSize))
    this.rows = Math.max(1, Math.ceil(this.height / this.cellSize))
    this.grid = Array.from({ length: this.cols * this.rows }, () => [])
  }

  resize(viewW, viewH) {
    this.viewW = viewW
    this.viewH = viewH
    if (!this.fixedSize) {
      this.width = viewW
      this.height = viewH
      this.bounds.width = viewW
      this.bounds.height = viewH
    }
  }

  /** Add a map object ({ x, y, ... }) into the spatial grid when you design your map. */
  addObject(obj) {
    this.objects.push(obj)
    if (this.grid.length === 0) this._initGrid()
    const gx = Math.max(0, Math.min(this.cols - 1, Math.floor(obj.x / this.cellSize)))
    const gy = Math.max(0, Math.min(this.rows - 1, Math.floor(obj.y / this.cellSize)))
    this.grid[gy * this.cols + gx].push(obj)
  }

  clearObjects() {
    this.objects.length = 0
    for (let i = 0; i < this.grid.length; i++) {
      this.grid[i].length = 0
    }
  }

  /** Zero-allocation spatial grid culling hook for future map objects. */
  forEachVisible(margin, fn) {
    if (this.objects.length === 0 || this.grid.length === 0) return

    const left = this.camLeft - margin
    const top = this.camTop - margin
    const right = this.camLeft + this.viewW + margin
    const bottom = this.camTop + this.viewH + margin

    const minCx = Math.max(0, Math.floor(left / this.cellSize))
    const maxCx = Math.min(this.cols - 1, Math.floor(right / this.cellSize))
    const minCy = Math.max(0, Math.floor(top / this.cellSize))
    const maxCy = Math.min(this.rows - 1, Math.floor(bottom / this.cellSize))

    for (let cy = minCy; cy <= maxCy; cy++) {
      const rowOffset = cy * this.cols
      for (let cx = minCx; cx <= maxCx; cx++) {
        const cell = this.grid[rowOffset + cx]
        for (let i = 0; i < cell.length; i++) {
          fn(cell[i])
        }
      }
    }
  }

  updateCamera(targetX, targetY) {
    if (this.fixedSize) {
      this.camX = targetX
      this.camY = targetY
    } else {
      this.camX = this.viewW * 0.5
      this.camY = this.viewH * 0.5
    }
  }

  beginCamera(ctx) {
    if (!this.fixedSize) return
    ctx.save()
    ctx.translate(-this.camLeft, -this.camTop)
  }

  endCamera(ctx) {
    if (!this.fixedSize) return
    ctx.restore()
  }

  /** Single-draw-call background + 64x64 grid (swap for your own map design later). */
  drawBackground(ctx) {
    if (!this._gridTile) {
      ctx.fillStyle = this.bgColor
      ctx.fillRect(0, 0, this.viewW, this.viewH)
      return
    }

    if (!this._gridPattern) {
      this._gridPattern = ctx.createPattern(this._gridTile, 'repeat')
    }

    ctx.fillStyle = this._gridPattern

    if (!this.fixedSize) {
      ctx.fillRect(0, 0, this.viewW, this.viewH)
      return
    }

    const s = this.gridSize
    const offsetX = -(((this.camLeft % s) + s) % s)
    const offsetY = -(((this.camTop % s) + s) % s)

    ctx.save()
    ctx.translate(offsetX, offsetY)
    ctx.fillRect(0, 0, this.viewW + s, this.viewH + s)
    ctx.restore()
  }
}
