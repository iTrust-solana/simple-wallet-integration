/**
 * src/main.ts
 *
 * Entry point for the Solana wallet integration SPA.
 * Uses @solana/web3.js to establish a devnet connection and interacts with
 * a browser-injected wallet provider (e.g. Phantom, Solflare) to:
 *   1. Detect whether a compatible wallet is installed.
 *   2. Request the user to connect their wallet.
 *   3. Display the connected public-key (address) on screen.
 *
 * IMPORTANT: This app targets Solana **devnet** exclusively.
 */

import { Connection, clusterApiUrl, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";

// ---------------------------------------------------------------------------
// Type declaration for the wallet provider injected by browser extensions
// (Phantom, Solflare, Backpack, etc.).  The full interface is larger, but
// we only declare what this app actually uses.
// ---------------------------------------------------------------------------
interface SolanaProvider {
  /** True once the provider has finished initialising. */
  isConnected: boolean;
  /**
   * Requests the user to approve a connection; resolves with the public key.
   * Passing `{ onlyIfTrusted: true }` silently reconnects if the user
   * previously approved this origin — no popup.
   */
  connect(opts?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: PublicKey }>;
  /** Severs the connection to the wallet. */
  disconnect(): Promise<void>;
  /** The connected wallet's public key (available after connect). */
  publicKey: PublicKey | null;
}

// Augment the global Window so TypeScript knows about `window.solana`.
declare global {
  interface Window {
    solana?: SolanaProvider;
  }
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Cluster we connect to.  Using `clusterApiUrl` from @solana/web3.js ensures
 * we always hit the canonical devnet RPC endpoint.
 */
const CLUSTER = "devnet" as const;
const RPC_ENDPOINT = clusterApiUrl(CLUSTER);

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

/** Safely query a DOM element by selector; throws if missing. */
function $(selector: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`Element not found: ${selector}`);
  return el;
}

/** Display a short status message below the button. */
function setStatus(msg: string): void {
  $("#status").textContent = msg;
}

// ---------------------------------------------------------------------------
// Wallet connection logic
// ---------------------------------------------------------------------------

/**
 * Detects the injected Solana provider.
 *
 * Wallet extensions inject their provider on `window.solana` (Phantom) or
 * expose it via the Wallet Standard.  For simplicity this demo checks
 * `window.solana` only; production apps should use wallet-adapter or
 * wallet-standard for broader compatibility.
 */
function getProvider(): SolanaProvider | null {
  if ("solana" in window && window.solana) {
    return window.solana;
  }
  return null;
}

/**
 * Connects to the injected wallet and renders the public address.
 *
 * Flow:
 *  1. Grab the provider (or bail with an error message).
 *  2. Call `provider.connect()` — this triggers the wallet popup.
 *  3. Open an RPC connection to devnet to verify reachability.
 *  4. Show the base-58 wallet address in the UI.
 */
async function connectWallet(): Promise<void> {
  const btn = $("#connect-btn") as HTMLButtonElement;
  btn.disabled = true;
  setStatus("Requesting wallet connection…");

  const provider = getProvider();

  if (!provider) {
    setStatus("No Solana wallet found. Install Phantom or another Solana wallet extension.");
    btn.disabled = false;
    return;
  }

  try {
    let publicKey: PublicKey;

    // If the wallet is already connected (e.g. user previously approved this
    // origin), reuse the existing session instead of calling connect() again.
    if (provider.isConnected && provider.publicKey) {
      publicKey = provider.publicKey;
      console.log(`[wallet] Already connected — publicKey: ${publicKey.toBase58()}`);
    } else {
      console.log("[wallet] Requesting provider.connect()…");
      try {
        const resp = await provider.connect();
        publicKey = resp.publicKey;
      } catch (connectErr) {
        // Phantom sometimes throws "Internal JSON-RPC error" when its
        // background service-worker hasn't fully initialised yet.
        // Disconnect first to clear stale state, wait briefly, then retry.
        console.warn("[wallet] First connect() attempt failed, retrying…", connectErr);
        setStatus("Wallet busy — retrying…");
        try { await provider.disconnect(); } catch { /* ignore */ }
        await new Promise((r) => setTimeout(r, 500));
        const resp = await provider.connect();
        publicKey = resp.publicKey;
      }
      console.log(`[wallet] Wallet connected — publicKey: ${publicKey.toBase58()}`);
    }

    // Render the wallet address immediately (no RPC dependency).
    const addressEl = $("#wallet-address");
    addressEl.textContent = publicKey.toBase58();
    $("#wallet-info").style.display = "block";
    btn.textContent = "Disconnect";
    btn.dataset.connected = "true";
    btn.classList.add("connected");
    btn.disabled = false;

    // Fetch balance and verify devnet reachability.
    console.log(`[rpc] Creating Connection to ${RPC_ENDPOINT} (commitment: confirmed)`);
    const connection = new Connection(RPC_ENDPOINT, "confirmed");
    const balanceEl = $("#wallet-balance");

    try {
      // getBalance returns lamports — divide by LAMPORTS_PER_SOL (1e9) to get SOL.
      const lamports = await connection.getBalance(publicKey);
      const sol = lamports / LAMPORTS_PER_SOL;
      console.log(`[rpc] Balance: ${sol} SOL (${lamports} lamports)`);
      balanceEl.textContent = `${sol} SOL`;
      setStatus(`Connected to ${CLUSTER} ✓`);
    } catch (rpcErr: unknown) {
      console.warn("[rpc] Balance fetch failed — full error:", rpcErr);
      if (rpcErr instanceof Error) {
        console.warn("[rpc] message:", rpcErr.message);
        const extra = rpcErr as Record<string, unknown>;
        if ("code" in extra) console.warn("[rpc] code:", extra.code);
        if ("data" in extra) console.warn("[rpc] data:", JSON.stringify(extra.data));
      }
      balanceEl.textContent = "unavailable";
      setStatus(`Connected to ${CLUSTER} (balance fetch failed — see console)`);
    }
  } catch (err: unknown) {
    console.error("[wallet] Connection failed — full error:", err);
    if (err instanceof Error) {
      console.error("[wallet] message:", err.message);
      console.error("[wallet] stack:", err.stack);
    }
    const message = err instanceof Error ? err.message : String(err);
    // Surface an actionable hint for the common Phantom internal error.
    if (message.includes("Internal JSON-RPC error")) {
      setStatus(
        "Wallet internal error — try: 1) unlock Phantom, 2) switch Phantom to Devnet, 3) refresh the page."
      );
    } else {
      setStatus(`Connection failed: ${message}`);
    }
    btn.disabled = false;
  }
}

/**
 * Disconnects from the injected wallet and resets the UI back to its
 * initial "Connect Wallet" state.
 */
async function disconnectWallet(): Promise<void> {
  const btn = $("#connect-btn") as HTMLButtonElement;
  btn.disabled = true;
  setStatus("Disconnecting…");

  const provider = getProvider();
  if (provider) {
    try {
      await provider.disconnect();
      console.log("[wallet] Disconnected.");
    } catch (err) {
      console.warn("[wallet] disconnect() error (ignored):", err);
    }
  }

  // Reset UI
  btn.textContent = "Connect Wallet";
  btn.dataset.connected = "";
  btn.classList.remove("connected");
  btn.disabled = false;
  $("#wallet-info").style.display = "none";
  $("#wallet-address").textContent = "";
  $("#wallet-balance").textContent = "Loading…";
  setStatus("Wallet disconnected.");
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
  const btn = $("#connect-btn");
  btn.addEventListener("click", () => {
    if ((btn as HTMLButtonElement).dataset.connected === "true") {
      disconnectWallet();
    } else {
      connectWallet();
    }
  });

  // Inform users early if no wallet extension is detected.
  if (!getProvider()) {
    setStatus("No wallet detected — please install a Solana wallet extension.");
  }
});
