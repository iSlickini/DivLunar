DivLunar — Tech Stack Notes ($0 Target)

[TECH STACK]
- Client: HTML5 + CSS + Vanilla JS (ES Modules) + Canvas2D
- Multiplayer: Trystero (WebRTC P2P, no game server needed)
- Topology: Host-Peer Star (Player 1 = Host runs game state @ ~15–20Hz; Peers send input/aim/actions)
- Matchmaking: 6-char Room Code + shared Trystero lobby room for Quick Join
- Audio: Web Audio API
- Static Hosting: GitHub Pages or itch.io (auto-HTTPS)

[DATABASE (Choose Option Later)]
- Rule: Browsers can't connect directly to Postgres (port 5432) — always put a tiny HTTP API in front
- Option B ($0, Self-host): PC Postgres + Node API behind Cloudflare Tunnel (HTTPS, hides home IP, never port-forward 5432)


[P2P SAFETY NOTES]
- Never tie real money to P2P match results
- Host peer controls gameplay state (clients can inspect/edit F12)
- Keep critical rewards/validation on the API layer once a DB is connected
- Add basic clear-time checks, cooldowns, and rate limits on result submissions