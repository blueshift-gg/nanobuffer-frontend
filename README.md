# nanobuffer-frontend

The website for [nanobuffer](https://github.com/blueshift-gg/nanobuffer): permissionless data buffers in 752 bytes, or permissioned in 456. Anyone can store data in a nanobuffer buffer from their wallet, or deploy their own sigmabuffer, right from the page. Docs are at `/docs/`.

Vite + React, static files only.

```bash
yarn install
yarn dev          # http://localhost:5173, add ?cluster=localnet|devnet|mainnet
yarn build        # dist/
```

## Deploying

The site deploys as a Cloudflare Worker with static assets (`wrangler.jsonc`):

1. In Cloudflare, Workers & Pages → Create → Import a repository, and pick this repo, branch `master`.
2. Leave the build command empty and the deploy command as `npx wrangler deploy`. Wrangler runs `yarn build` itself (`build.command` in `wrangler.jsonc`).
3. Every push to `master` builds and deploys.

`wrangler.jsonc` routes the Worker to `nanobuffer.blueshift.gg` as a custom domain, so Cloudflare creates the DNS record and certificate on the first deploy. This needs `blueshift.gg` to be a zone on the same Cloudflare account; change the route to use another domain.

The network defaults to devnet everywhere except localhost (`initialCluster` in `src/App.tsx`); visitors can switch, and `?cluster=mainnet` links straight to mainnet.

## The SDK

`sdk/` is a copy of the TypeScript SDK and the built program from [blueshift-gg/nanobuffer](https://github.com/blueshift-gg/nanobuffer), so the site builds before the npm packages are published. After changing the SDK there, run `yarn sync-sdk ../nanobuffer` here. Once `@blueshift-gg/nanobuffer` and `@blueshift-gg/sigmabuffer` are on npm, the site can depend on them instead.

## License

MIT
