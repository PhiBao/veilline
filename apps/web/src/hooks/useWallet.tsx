import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Address, WalletClient } from "viem";
import { type ClassifiedError, classifyError } from "../chain/errors.ts";
import {
  buildWalletClient,
  connectWallet,
  ensureBscTestnet,
  getInjectedProvider,
  getWalletChainId,
  onAccountsChanged,
  onChainChanged,
} from "../chain/wallet.ts";
import { CHAIN } from "../config.ts";

export interface WalletContextValue {
  address: Address | null;
  chainId: number | null;
  isConnected: boolean;
  isWrongNetwork: boolean;
  walletClient: WalletClient | null;
  connect: () => Promise<void>;
  switchNetwork: () => Promise<void>;
  disconnect: () => void;
  error: ClassifiedError | null;
  clearError: () => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [error, setError] = useState<ClassifiedError | null>(null);

  const refreshChain = useCallback(async () => {
    try {
      setChainId(await getWalletChainId());
    } catch {
      setChainId(null);
    }
  }, []);

  useEffect(() => {
    const provider = getInjectedProvider();
    if (!provider) return;
    let cancelled = false;
    void (async () => {
      try {
        const accounts = (await provider.request({ method: "eth_accounts" })) as Address[];
        if (cancelled) return;
        if (accounts?.[0]) {
          setAddress(accounts[0]);
          await refreshChain();
        }
      } catch {
        // silent restore is best-effort
      }
    })();
    const offAccounts = onAccountsChanged((accounts) => {
      setAddress(accounts[0] ?? null);
      if (!accounts[0]) setChainId(null);
    });
    const offChain = onChainChanged((hex) => {
      const parsed = Number.parseInt(hex, 16);
      setChainId(Number.isNaN(parsed) ? null : parsed);
    });
    return () => {
      cancelled = true;
      offAccounts();
      offChain();
    };
  }, [refreshChain]);

  const connect = useCallback(async () => {
    setError(null);
    try {
      const acct = await connectWallet();
      setAddress(acct);
      try {
        await ensureBscTestnet();
      } catch {
        // wrong-network state surfaces in UI with a switch action
      }
      await refreshChain();
    } catch (e) {
      setError(classifyError(e));
      throw e;
    }
  }, [refreshChain]);

  const switchNetwork = useCallback(async () => {
    setError(null);
    try {
      await ensureBscTestnet();
      await refreshChain();
    } catch (e) {
      setError(classifyError(e));
      throw e;
    }
  }, [refreshChain]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setChainId(null);
    setError(null);
  }, []);

  const walletClient = useMemo<WalletClient | null>(() => {
    if (!address) return null;
    try {
      return buildWalletClient(address);
    } catch {
      return null;
    }
  }, [address, chainId]);

  const value: WalletContextValue = {
    address,
    chainId,
    isConnected: Boolean(address),
    isWrongNetwork: Boolean(address) && chainId !== null && chainId !== CHAIN.id,
    walletClient,
    connect,
    switchNetwork,
    disconnect,
    error,
    clearError: () => setError(null),
  };

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside <WalletProvider>");
  return ctx;
}
