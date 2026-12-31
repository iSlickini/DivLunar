export const PLAYER_DATA = {
  maxSpeed: 340,
  accel: 14,
  friction: 10,
  stopEpsilon: 0.5,
  spriteFacingDeg: -90, 
  turnSmooth: 18, 
  fallbackColor: '#00ff88',
  fallbackRadius: 24,
  layers: ['hands', 'head'], // back -> front (head overlaps hands)
  head: {
    scale: 1, // 1 = original UserHead.png size
  },
  hands: {
    scale: 100,
    left: { x: 20, y: -18 }, // +x = forward, -y = left
    right: { x: 20, y: 18 }, // +x = forward, +y = right
  },
  sprites: {
    head: './User/User.png',
    hand: './User/UserHand2.png',
  },
}