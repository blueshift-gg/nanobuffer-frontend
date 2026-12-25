import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { statSync } from "node:fs";

// The two SDK packages, vendored from blueshift-gg/nanobuffer (scripts/sync-sdk.sh).
const sdk = (name: string) => fileURLToPath(new URL(`./sdk/${name}/index.ts`, import.meta.url));

export default defineConfig({
    plugins: [react()],
    // The size of the built program, for the headline numbers.
    define: { __NANOBUFFER_BYTES__: statSync(fileURLToPath(new URL("./sdk/nanobuffer.so", import.meta.url))).size },
    resolve: {
        alias: { "@blueshift-gg/nanobuffer": sdk("nanobuffer"), "@blueshift-gg/sigmabuffer": sdk("sigmabuffer") },
        // Bundle one copy of each Solana package.
        dedupe: ["@solana/addresses", "@solana/codecs", "@solana/instructions", "@solana/signers", "@solana/kit"],
    },
    // Three pages: the home page, the flow at /create/, and the docs at /docs/.
    build: { rollupOptions: { input: { main: fileURLToPath(new URL("index.html", import.meta.url)), create: fileURLToPath(new URL("create/index.html", import.meta.url)), docs: fileURLToPath(new URL("docs/index.html", import.meta.url)) } } },
});
