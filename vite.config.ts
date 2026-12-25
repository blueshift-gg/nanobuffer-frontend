import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
    plugins: [react()],
    resolve: {
        // Bundle one copy of each Solana package.
        dedupe: ["@solana/addresses", "@solana/codecs", "@solana/instructions", "@solana/signers", "@solana/kit"],
    },
    // Three pages: the home page, the flow at /create/, and the docs at /docs/.
    build: { rollupOptions: { input: { main: fileURLToPath(new URL("index.html", import.meta.url)), create: fileURLToPath(new URL("create/index.html", import.meta.url)), docs: fileURLToPath(new URL("docs/index.html", import.meta.url)) } } },
});
