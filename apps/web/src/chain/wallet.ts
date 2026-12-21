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

export async function ensureBscTestnet(): Promise<void> {
  try {
    await rpc("wallet_switchEthereumChain", [{ chainId: CHAIN.hexId }]);
  } catch (e) {
    const code = (e as { code?: number })?.code;
    if (code === 4902) {
      await rpc("wallet_addEthereumChain", [
        {
          chainId: CHAIN.hexId,
          chainName: CHAIN.name,
          nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
          rpcUrls: [RPC_PRIMARY],
          blockExplorerUrls: [CHAIN.explorer],
        },
      ]);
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
