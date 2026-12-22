import { type Address, createWalletClient, custom, type WalletClient } from "viem";
import { CHAIN, RPC_PRIMARY } from "../config.ts";
import { bscTestnetChain } from "./clients.ts";
import { ERROR_COPY } from "./errors.ts";

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
}

export function getInjectedProvider(): Eip1193Provider | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
}

export function hasInjectedWallet(): boolean {
  return Boolean(getInjectedProvider());
}

async function rpc<T>(method: string, params?: unknown[]): Promise<T> {
  const provider = getInjectedProvider();
  if (!provider) throw new Error(ERROR_COPY.noWallet);
  return provider.request({ method, params }) as Promise<T>;
}

export async function connectWallet(): Promise<Address> {
  const accounts = await rpc<Address[]>("eth_requestAccounts");
  const first = accounts?.[0];
  if (!first) throw new Error("No account returned by wallet.");
  return first;
}

export async function getWalletChainId(): Promise<number> {
  const hex = await rpc<string>("eth_chainId");
  return Number.parseInt(hex, 16);
}

/**
 * Wallets report an unknown chain in different shapes: MetaMask uses code 4902,
 * while others wrap it as -32603 with "Unrecognized chain ID" in message or
 * data.originalError.message. Treat all of them as "needs addEthereumChain".
 */
export function isUnrecognizedChainError(e: unknown): boolean {
  const seen = new Set<unknown>();
  const check = (v: unknown, depth: number): boolean => {
    if (depth > 4) return false;
    if (typeof v === "string") {
      return /unrecognized chain|try adding the chain|wallet_addethereumchain/i.test(v);
    }
    if (!v || typeof v !== "object" || seen.has(v)) return false;
    seen.add(v);
    const obj = v as Record<string, unknown>;
    if (Number(obj.code) === 4902) return true;
    const message = typeof obj.message === "string" ? obj.message : "";
    if (/unrecognized chain|try adding the chain|wallet_addethereumchain/i.test(message)) {
      return true;
    }
    const data =
      obj.data && typeof obj.data === "object" ? (obj.data as Record<string, unknown>) : null;
    return (
      check(obj.cause, depth + 1) || check(data, depth + 1) || check(data?.originalError, depth + 1)
    );
  };
  return check(e, 0);
}

export async function ensureBscTestnet(): Promise<void> {
  try {
    await rpc("wallet_switchEthereumChain", [{ chainId: CHAIN.hexId }]);
  } catch (e) {
    if (isUnrecognizedChainError(e)) {
      await rpc("wallet_addEthereumChain", [
        {
          chainId: CHAIN.hexId,
          chainName: CHAIN.name,
          nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
          rpcUrls: [RPC_PRIMARY],
          blockExplorerUrls: [CHAIN.explorer],
        },
      ]);
      // Some wallets add the chain without switching; switch now that it exists.
      try {
        if ((await getWalletChainId()) !== CHAIN.id) {
          await rpc("wallet_switchEthereumChain", [{ chainId: CHAIN.hexId }]);
        }
      } catch {
        // add may already have switched; the chainChanged event/refresh settles state.
      }
      return;
    }
    throw e;
  }
}

export function buildWalletClient(address: Address): WalletClient {
  const provider = getInjectedProvider();
  if (!provider) throw new Error(ERROR_COPY.noWallet);
  return createWalletClient({
    chain: bscTestnetChain,
    transport: custom(provider as never),
    account: address,
  });
}

export function onAccountsChanged(handler: (accounts: Address[]) => void): () => void {
  const provider = getInjectedProvider();
  if (!provider?.on) return () => undefined;
  const listener = (...args: unknown[]) => handler((args[0] ?? []) as Address[]);
  provider.on("accountsChanged", listener);
  return () => provider.removeListener?.("accountsChanged", listener);
}

export function onChainChanged(handler: (chainIdHex: string) => void): () => void {
  const provider = getInjectedProvider();
  if (!provider?.on) return () => undefined;
  const listener = (...args: unknown[]) => handler(String(args[0] ?? ""));
  provider.on("chainChanged", listener);
  return () => provider.removeListener?.("chainChanged", listener);
}
