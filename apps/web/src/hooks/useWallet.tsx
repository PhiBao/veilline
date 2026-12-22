import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
      // Network switching is owned by the auto-switch effect below (single prompt per account+chain).
      await refreshChain();
    } catch (e) {
      setError(classifyError(e));
      throw e;
    }
  }, [refreshChain]);

  // Auto-switch to BSC testnet (add-network popup via ensureBscTestnet on 4902)
  // whenever a connected wallet sits on the wrong chain — once per account+chain
  // so a rejected popup is not re-spammed; the banner's manual switch can retry.
  const attemptedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!address || chainId === null || chainId === CHAIN.id) return;
    const key = `${address.toLowerCase()}:${chainId}`;
    if (attemptedRef.current.has(key)) return;
    attemptedRef.current.add(key);
    void (async () => {
      try {
        await ensureBscTestnet();
        await refreshChain();
      } catch {
        // user dismissed/rejected the wallet popup; wrong-network banner remains with a manual switch action
      }
    })();
  }, [address, chainId, refreshChain]);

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
  }, [address]);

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
