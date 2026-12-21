import type { Address, Hex, WalletClient } from "viem";
import { ERROR_COPY } from "../chain/errors.ts";
import {
  encryptAmount as encryptAmountSdk,
  ensurePermits as ensurePermitsSdk,
  type PublicDecryptResult,
  publicDecrypt as publicDecryptSdk,
  userDecrypt as userDecryptSdk,
} from "../chain/zama.ts";

export interface BoundZama {
  ensurePermits: (contracts: readonly Address[]) => Promise<void>;
  encryptAmount: (
    value: bigint,
    contractAddress: Address,
  ) => Promise<{ handle: Hex; inputProof: Hex }>;
  userDecrypt: (
    pairs: readonly { encryptedValue: Hex; contractAddress: Address }[],
  ) => Promise<Record<Hex, bigint>>;
  publicDecrypt: (handles: readonly Hex[]) => Promise<PublicDecryptResult>;
}

export function bindZama(walletClient: WalletClient | null, address: Address | null): BoundZama {
  const requireCtx = (): { wc: WalletClient; addr: Address } => {
    if (!walletClient || !address) throw new Error(ERROR_COPY.noWallet);
    return { wc: walletClient, addr: address };
  };
  return {
    ensurePermits: async (contracts) => {
      const { wc, addr } = requireCtx();
      await ensurePermitsSdk(wc, addr, contracts);
    },
    encryptAmount: async (value, contractAddress) => {
      const { wc, addr } = requireCtx();
      return encryptAmountSdk(wc, addr, value, contractAddress);
    },
    userDecrypt: async (pairs) => {
      const { wc, addr } = requireCtx();
      return userDecryptSdk(wc, addr, pairs);
    },
    publicDecrypt: async (handles) => {
      const { wc, addr } = requireCtx();
      return publicDecryptSdk(wc, addr, handles);
    },
  };
}
