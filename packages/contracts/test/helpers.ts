// Shared Hardhat 3 FHEVM test helpers (node:test + plugin-v3 cleartext stack).
import { network } from "hardhat";

export const ZERO32 = "0x0000000000000000000000000000000000000000000000000000000000000000" as const;

// biome-ignore lint/suspicious/noExplicitAny: Hardhat viem contract clients are dynamically typed
export type AnyContract = any;
// biome-ignore lint/suspicious/noExplicitAny: fhevm helper object is dynamically typed
export type AnyFhevm = any;
// biome-ignore lint/suspicious/noExplicitAny: wallet client is dynamically typed
export type AnyWallet = any;

export async function setupConnection() {
  const connection = await network.create();
  const { fhevm, viem } = connection;
  const wallets = await viem.getWalletClients();
  const [deployer, alice, bob, carol] = wallets as AnyWallet[];
  return { connection, fhevm: fhevm as AnyFhevm, viem, deployer, alice, bob, carol };
}

export async function deployTestToken(viem: AnyContract): Promise<AnyContract> {
  return viem.deployContract("TestCusdc");
}

export async function deployPool(viem: AnyContract, tokenAddress: string): Promise<AnyContract> {
  return viem.deployContract("VeillinePool", [tokenAddress]);
}

export async function encryptU64(
  fhevm: AnyFhevm,
  value: bigint,
  contractAddress: string,
  userAddress: string,
): Promise<{ externalEuint64: string; inputProof: string }> {
  return fhevm.helpers.encryptUint64({ value, contractAddress, userAddress });
}

export async function decryptU64(
  fhevm: AnyFhevm,
  handle: string,
  contractAddress: string,
  userAddress: string,
): Promise<bigint> {
  return fhevm.helpers.decryptUint64({ euint64: handle, contractAddress, userAddress });
}

export async function decryptU32(
  fhevm: AnyFhevm,
  handle: string,
  contractAddress: string,
  userAddress: string,
): Promise<number> {
  return fhevm.helpers.decryptUint32({ euint32: handle, contractAddress, userAddress });
}

export async function publicDecryptBool(
  fhevm: AnyFhevm,
  handle: string,
): Promise<{
  clearValue: boolean;
  handlesList: string[];
  abiEncodedCleartexts: string;
  decryptionProof: string;
}> {
  const out = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: handle });
  return {
    clearValue: out.clearValue as boolean,
    handlesList: out.checkSignaturesArgs.handlesList as string[],
    abiEncodedCleartexts: out.checkSignaturesArgs.abiEncodedCleartexts as string,
    decryptionProof: out.checkSignaturesArgs.decryptionProof as string,
  };
}

/** Mint test tokens to a user (cleartext faucet on TestCusdc). */
export async function fundUser(token: AnyContract, user: AnyWallet, amount: bigint): Promise<void> {
  await token.write.mint([user.account.address, amount]);
}

/** Approve `spender` as operator for `holder` for `seconds` (default 30 min). */
export async function approveOperator(
  token: AnyContract,
  holder: AnyWallet,
  spenderAddress: string,
  seconds = 1800,
): Promise<void> {
  const until = BigInt(Math.floor(Date.now() / 1000) + seconds);
  await token.write.setOperator([spenderAddress, until], { account: holder.account });
}
