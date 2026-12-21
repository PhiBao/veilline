import { useCallback, useEffect, useRef, useState } from "react";
import type { Address, Hex, WalletClient } from "viem";
import { publicClient } from "../chain/clients.ts";
import type { AccountView } from "../chain/contracts.ts";
import { type ClassifiedError, classifyError } from "../chain/errors.ts";
import { ensurePermits, userDecrypt } from "../chain/zama.ts";
import { POOL_ADDRESS } from "../config.ts";

export interface DecryptedAccount {
  score: number;
  creditLimit: bigint;
  deposit: bigint;
  debt: bigint;
  principal: bigint;
  lastWithdrawn: bigint;
}

const ZERO32 = ("0x" + "0".repeat(64)) as Hex;

export function useDecryptedAccount(args: {
  walletClient: WalletClient | null;
  address: Address | null;
  data: AccountView | null;
  enabled: boolean;
}) {
  const { walletClient, address, data, enabled } = args;
  const [values, setValues] = useState<DecryptedAccount | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ClassifiedError | null>(null);
  const [permitState, setPermitState] = useState<"idle" | "prompting" | "ready" | "error">("idle");
  const cacheRef = useRef<Map<string, bigint>>(new Map());

  const refresh = useCallback(async () => {
    if (!enabled || !walletClient || !address || !data?.opened) {
      setValues(null);
      return;
    }
    setLoading(true);
    try {
      setPermitState("prompting");
      await ensurePermits(walletClient, address, [POOL_ADDRESS]);
      setPermitState("ready");
      const fields: [keyof DecryptedAccount, Hex][] = [
        ["score", data.score],
        ["creditLimit", data.creditLimit],
        ["deposit", data.deposit],
        ["debt", data.debt],
        ["principal", data.principal],
        ["lastWithdrawn", data.lastWithdrawn],
      ];
      const missing = fields
        .map(([, handle]) => handle)
        .filter((h) => h !== ZERO32 && !cacheRef.current.has(h));
      if (missing.length > 0) {
        const dec = await userDecrypt(
          walletClient,
          address,
          missing.map((encryptedValue) => ({ encryptedValue, contractAddress: POOL_ADDRESS })),
        );
        for (const [h, v] of Object.entries(dec)) cacheRef.current.set(h, v);
      }
      const get = (h: Hex): bigint => (h === ZERO32 ? 0n : (cacheRef.current.get(h) ?? 0n));
      setValues({
        score: Number(get(data.score)),
        creditLimit: get(data.creditLimit),
        deposit: get(data.deposit),
        debt: get(data.debt),
        principal: get(data.principal),
        lastWithdrawn: get(data.lastWithdrawn),
      });
      setError(null);
    } catch (e) {
      setPermitState("error");
      setError(classifyError(e));
    } finally {
      setLoading(false);
    }
  }, [enabled, walletClient, address, data]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Keep block-time fresh for countdowns in callers via publicClient block reads elsewhere.
  void publicClient;

  return { values, loading, error, permitState, refresh };
}
