# nanobuffer-frontend

The website for [nanobuffer](https://github.com/blueshift-gg/nanobuffer): permissionless data buffers in 752 bytes, or permissioned in 456. Anyone can store data in a nanobuffer buffer from their wallet, or deploy their own sigmabuffer, right from the page. Docs are at `/docs/`.

Vite + React, static files only.

```bash
yarn install
yarn dev          # http://localhost:5173, add ?cluster=localnet|devnet|mainnet
yarn build        # dist/
```

## Deploying

Like blueshift-dashboard, GitHub Actions builds the site and deploys it to Cloudflare Workers on every push to `master` (`.github/workflows/deploy.yml`). It needs these repository secrets:

| Secret | What |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token that can deploy Workers (the dashboard's works), with Workers Routes and DNS edit on `blueshift.gg` for the custom domain |
| `CLOUDFLARE_ACCOUNT_ID` | the Cloudflare account |
| `VITE_MAINNET_RPC_URL` | mainnet RPC |
| `VITE_DEVNET_RPC_URL` | devnet RPC |

Don't connect the repo in Cloudflare's own builds: they can't read GitHub secrets. (`wrangler.jsonc` has no build step, so such a build fails instead of deploying a site without your RPCs.)

`wrangler.jsonc` routes the Worker to `nanobuffer.blueshift.gg` as a custom domain, so Cloudflare creates the DNS record and certificate on the first deploy.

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
