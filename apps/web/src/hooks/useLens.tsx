import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useWallet } from "./useWallet.tsx";

export type Lens = "observer" | "mine";

const STORAGE_KEY = "veilline.lens";

interface LensContextValue {
  lens: Lens;
  setLens: (lens: Lens) => void;
}

const LensContext = createContext<LensContextValue | null>(null);

/** Pure: stored preference resolution (exported for tests). */
export function resolveInitialLens(stored: string | null): Lens {
  return stored === "mine" ? "mine" : "observer";
}

function initialLens(): Lens {
  try {
    return resolveInitialLens(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "observer";
  }
}

export function LensProvider({ children }: { children: ReactNode }) {
  const [lens, setLensState] = useState<Lens>(initialLens);
  const { isConnected } = useWallet();
  const autoSwitched = useRef(false);

  const setLens = useCallback((next: Lens) => {
    setLensState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage unavailable; state still applies for this session
    }
  }, []);

  // First successful connect with no stored preference: default to My view.
  useEffect(() => {
    if (!isConnected || autoSwitched.current) return;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (!stored) {
      autoSwitched.current = true;
      setLens("mine");
    }
  }, [isConnected, setLens]);

  return <LensContext.Provider value={{ lens, setLens }}>{children}</LensContext.Provider>;
}

export function useLens(): LensContextValue {
  const ctx = useContext(LensContext);
  if (!ctx) throw new Error("useLens must be used inside <LensProvider>");
  return ctx;
}
