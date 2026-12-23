import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Address, Hex, WalletClient } from "viem";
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

const ZERO32 = `0x${"0".repeat(64)}` as Hex;

function handlesOf(data: AccountView): Hex[] {
  return [
    data.score,
    data.creditLimit,
    data.deposit,
    data.debt,
    data.principal,
    data.lastWithdrawn,
  ];
}

/**
 * Owner-side decryption of the credit file.
 *
 * Plaintext is keyed by ciphertext handle: the effect re-runs only when the handles themselves
 * change (not on every 20s account poll or new data object), values already decrypted are cached,
 * and a re-decrypt keeps the last values on screen (`updating`) instead of blanking to
 * "Decrypting…". The blank state is used only when there is nothing to display yet.
 */
export function useDecryptedAccount(args: {
  walletClient: WalletClient | null;
  address: Address | null;
  data: AccountView | null;
  enabled: boolean;
}) {
  const { walletClient, address, data, enabled } = args;
  const [values, setValues] = useState<DecryptedAccount | null>(null);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<ClassifiedError | null>(null);
  const [permitState, setPermitState] = useState<"idle" | "prompting" | "ready" | "error">("idle");
  const cacheRef = useRef<Map<string, bigint>>(new Map());
  const valuesRef = useRef<DecryptedAccount | null>(null);
  valuesRef.current = values;
  const permitReadyRef = useRef(false);
  const seqRef = useRef(0);
  const dataRef = useRef(data);
  dataRef.current = data;

  // A different wallet/account must never show the previous account's plaintext.
  // biome-ignore lint/correctness/useExhaustiveDependencies: address is the intentional reset key
  useEffect(() => {
    cacheRef.current = new Map();
    permitReadyRef.current = false;
    seqRef.current += 1;
    setValues(null);
    setError(null);
    setLoading(false);
    setUpdating(false);
    setPermitState("idle");
  }, [address]);

  const handlesKey = useMemo(() => {
    if (!data?.opened) return "";
    return handlesOf(data).join("|");
  }, [data]);

  const run = useCallback(async () => {
    const d = dataRef.current;
    const has = Boolean(enabled && walletClient && address && d?.opened);
    if (!has) {
      // Switching the lens to Observer keeps the already-decrypted values in memory (the UI shows
      // ciphertext anyway); disconnecting or closing the file clears them.
      if (!enabled && address && d?.opened) return;
      seqRef.current += 1;
      if (valuesRef.current !== null) setValues(null);
      setLoading(false);
      setUpdating(false);
      return;
    }
    const seq = ++seqRef.current;
    const src = d as AccountView;
    const handles = handlesOf(src);
    const missing = [...new Set(handles.filter((h) => h !== ZERO32 && !cacheRef.current.has(h)))];
    if (missing.length > 0) {
      if (valuesRef.current === null) setLoading(true);
      setUpdating(true);
      try {
        if (!permitReadyRef.current) setPermitState("prompting");
        await ensurePermits(walletClient as WalletClient, address as Address, [POOL_ADDRESS]);
        if (seq !== seqRef.current) return;
        permitReadyRef.current = true;
        setPermitState("ready");
        const dec = await userDecrypt(
          walletClient as WalletClient,
          address as Address,
          missing.map((encryptedValue) => ({ encryptedValue, contractAddress: POOL_ADDRESS })),
        );
        if (seq !== seqRef.current) return;
        for (const [h, v] of Object.entries(dec)) cacheRef.current.set(h, v);
      } catch (e) {
        if (seq !== seqRef.current) return;
        setPermitState("error");
        setError(classifyError(e));
        setLoading(false);
        setUpdating(false);
        return;
      }
    }
    if (seq !== seqRef.current) return;
    const get = (h: Hex): bigint => (h === ZERO32 ? 0n : (cacheRef.current.get(h) ?? 0n));
    setValues({
      score: Number(get(src.score)),
      creditLimit: get(src.creditLimit),
      deposit: get(src.deposit),
      debt: get(src.debt),
      principal: get(src.principal),
      lastWithdrawn: get(src.lastWithdrawn),
    });
    setError(null);
    setLoading(false);
    setUpdating(false);
    setPermitState("ready");
  }, [enabled, walletClient, address]);

  // Re-run when decryption becomes possible (lens/wallet) or when the ciphertext handles change.
  // biome-ignore lint/correctness/useExhaustiveDependencies: handlesKey is the re-decrypt trigger; run() reads the latest data via ref
  useEffect(() => {
    void run();
  }, [run, handlesKey]);

  return { values, loading, updating, error, permitState, refresh: run };
}
