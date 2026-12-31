# [roundtrip.mattjarrett.dev](https://roundtrip.mattjarrett.dev)

Press one button and follow a real request to my [homelab](https://github.com/cujarrett/homelab) and back. The trip takes under a minute. It stops at Cloudflare, the tunnel, the rack, the Kubernetes parts and the app that answers.

The numbers come from [homelab-stats](https://github.com/cujarrett/homelab-stats), which nginx proxies at `/api/stats/`.

## Files

| File | What it holds |
|---|---|
| `index.html` | The page, its styles and the start and end screens |
| `ride.js` | The drawing, the camera and the buttons |
| `hops.js` | Each stop's facts and the command that proves them |
| `cat.png` | Seven frames of the vibing cat meme, which nods in the start and end buttons. It is not covered by this repo's license |

The facts in `hops.js` were read from the live cluster. Update them when the cluster changes.

## Run it locally

```bash
npm ci
npm start   # against the live API at mattjarrett.dev
```

Open http://localhost:4200.

npm is only for this local server. The site ships none of its packages.

## Deployment

Each push to `main` builds `ghcr.io/cujarrett/roundtrip` and deploys it to the `roundtrip` workspace as a `Spa`.
