import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import { type AccountView, readAccount } from "../chain/contracts.ts";
import { type ClassifiedError, classifyError } from "../chain/errors.ts";

export function useAccountData(address: Address | null) {
  const [data, setData] = useState<AccountView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ClassifiedError | null>(null);

  const refresh = useCallback(async () => {
    if (!address) {
      setData(null);
      return;
    }
    setLoading(true);
    try {
      const view = await readAccount(address);
      setData(view);
      setError(null);
    } catch (e) {
      setError(classifyError(e));
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void refresh();
    if (!address) return;
    const t = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(t);
  }, [address, refresh]);

  return { data, loading, error, refresh };
}
