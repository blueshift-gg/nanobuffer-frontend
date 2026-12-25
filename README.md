# nanobuffer-frontend

The website for [nanobuffer](https://github.com/blueshift-gg/nanobuffer): permissionless data buffers in 752 bytes, or permissioned in 456. Anyone can store data in a nanobuffer buffer from their wallet, or deploy their own sigmabuffer, right from the page. Docs are at `/docs/`.

Vite + React, static files only.

```bash
yarn install
yarn dev          # http://localhost:5173, add ?cluster=localnet|devnet|mainnet
yarn build        # dist/
```

## Deploying

GitHub Actions builds and deploys the site on every push to `master` (`.github/workflows/deploy.yml`), as a Cloudflare Worker with static assets (`wrangler.jsonc`). It needs these repository secrets:

| Secret | What |
|---|---|
| `CLOUDFLARE_API_TOKEN` | API token with Workers Scripts: Edit, and on `blueshift.gg` Workers Routes: Edit and DNS: Edit |
| `CLOUDFLARE_ACCOUNT_ID` | the Cloudflare account that owns the Worker |
| `VITE_MAINNET_RPC_URL` | mainnet RPC (see below) |
| `VITE_DEVNET_RPC_URL` | devnet RPC |

Without the Cloudflare secrets the workflow skips the deploy. Don't also connect the repo in Cloudflare's Workers Builds: those builds can't see the GitHub secrets, so they would deploy the site with the public RPC endpoints.

`wrangler.jsonc` routes the Worker to `nanobuffer.blueshift.gg` as a custom domain, so Cloudflare creates the DNS record and certificate on the first deploy. This needs `blueshift.gg` to be a zone on the same Cloudflare account; change the route to use another domain.

### RPC

Set these as GitHub repository secrets (the deploy workflow passes them to the build), or in `.env.local` for local builds:

| Variable | Default |
|---|---|
| `VITE_MAINNET_RPC_URL` | `https://api.mainnet-beta.solana.com` |
| `VITE_DEVNET_RPC_URL` | `https://api.devnet.solana.com` |

They're read when the site is built and end up in its public JavaScript, so use URLs that are safe to expose: an API key restricted to the site's domain, or a proxy. Change them, then redeploy. Test-wallet airdrops always use the public devnet faucet.

The network defaults to devnet everywhere except localhost (`initialCluster` in `src/App.tsx`); visitors can switch, and `?cluster=mainnet` links straight to mainnet.

## The SDK

`sdk/` is a copy of the TypeScript SDK and the built program from [blueshift-gg/nanobuffer](https://github.com/blueshift-gg/nanobuffer), so the site builds before the npm packages are published. After changing the SDK there, run `yarn sync-sdk ../nanobuffer` here. Once `@blueshift-gg/nanobuffer` and `@blueshift-gg/sigmabuffer` are on npm, the site can depend on them instead.

## License

MIT
