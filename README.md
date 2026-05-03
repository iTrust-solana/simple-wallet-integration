# Simple Wallet Integration

A minimal single-page application that connects to a Solana wallet on **devnet** using `@solana/web3.js`, built with **Bun** and **TypeScript**.

## Prerequisites

- [Bun](https://bun.sh) v1.0+
- A Solana browser-wallet extension (e.g. [Phantom](https://phantom.app))

## Quick start

```bash
# Install dependencies
bun install

# Bundle the TypeScript and start the dev server
bun run dev
```

Open <http://localhost:3000> in a browser with a Solana wallet extension installed.
Click **Connect Wallet**, approve in the popup, and your devnet address will appear.

## Project structure

```
├── public/
│   ├── index.html      # SPA entry point (HTML + CSS)
│   └── bundle.js       # Generated — browser bundle (git-ignored)
├── src/
│   └── main.ts         # Wallet connection logic using @solana/web3.js
├── server.ts           # Bun HTTP server that serves public/
├── package.json
├── tsconfig.json
└── README.md
```

## Available scripts

| Script    | Command         | Description                                                |
| --------- | --------------- | ---------------------------------------------------------- |
| **build** | `bun run build` | Bundles `src/main.ts` → `public/bundle.js` for the browser |
| **dev**   | `bun run dev`   | Runs **build** then starts the dev server on port 3000     |

## Integrating @solana/web3.js with Bun + TypeScript

### 1. Install the SDK

```bash
bun add @solana/web3.js
```

Bun resolves npm packages natively — no extra configuration required.

### 2. Pick a cluster and create a `Connection`

`@solana/web3.js` exposes `clusterApiUrl()` which returns the canonical RPC URL for a given cluster (`devnet`, `testnet`, or `mainnet-beta`).

```typescript
import { Connection, clusterApiUrl } from "@solana/web3.js";

// Always be explicit about the target cluster.
const connection = new Connection(clusterApiUrl("devnet"), "confirmed");
```

> **Tip:** For production apps you would point to a dedicated RPC provider (Helius, Triton, etc.) instead of the public endpoint.

### 3. Detect the browser wallet provider

Wallet extensions like Phantom inject a provider object on `window.solana`. A minimal check looks like this:

```typescript
function getProvider(): SolanaProvider | null {
  if ("solana" in window && window.solana) {
    return window.solana;
  }
  return null;
}
```

> **Note:** For broader wallet support, consider [@solana/wallet-adapter](https://github.com/anza-xyz/wallet-adapter) which abstracts over many wallets.

### 4. Connect and read the public key

Calling `provider.connect()` prompts the user to approve the connection. On success it returns the wallet's `PublicKey`:

```typescript
const { publicKey } = await provider.connect();
console.log("Address:", publicKey.toBase58());
```

### 5. Bundle for the browser

`@solana/web3.js` is a Node-style package. To run it in the browser you need a bundler. Bun's built-in bundler handles this out of the box:

```bash
bun build src/main.ts --outfile public/bundle.js --target browser
```

The `--target browser` flag tells Bun to polyfill/replace Node built-ins (`Buffer`, `crypto`, etc.) so the bundle works in all modern browsers.

### 6. Serve the SPA

Use Bun's native HTTP server (`Bun.serve`) to serve `public/` during development — see `server.ts` for the full implementation.

## Devnet only

This project is hard-coded to Solana **devnet**. The cluster choice is set in `src/main.ts`:

```typescript
const CLUSTER = "devnet" as const;
const RPC_ENDPOINT = clusterApiUrl(CLUSTER);
```

The UI also displays a prominent **DEVNET** badge so users always know which cluster they are on.

## Screen

Before wallet is connect:
![connect](./assets/screen1.png)

After wallet is connected:
![connected](./assets/screen2.png)
