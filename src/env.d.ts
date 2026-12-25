/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Mainnet RPC URL, baked into the build. Defaults to https://api.mainnet-beta.solana.com. */
    readonly VITE_MAINNET_RPC_URL?: string;
    /** Devnet RPC URL, baked into the build. Defaults to https://api.devnet.solana.com. */
    readonly VITE_DEVNET_RPC_URL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
