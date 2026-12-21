import { useCallback, useEffect, useState } from "react";
import { type PoolCounters, readPoolCounters } from "../chain/contracts.ts";
import { type ClassifiedError, classifyError } from "../chain/errors.ts";

export function usePool() {
  const [counters, setCounters] = useState<PoolCounters | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ClassifiedError | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setCounters(await readPoolCounters());
      setError(null);
    } catch (e) {
      setError(classifyError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(t);
  }, [refresh]);

  return { counters, loading, error, refresh };
}
