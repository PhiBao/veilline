import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import {
  type AnyContract,
  approveOperator,
  decryptU32,
  decryptU64,
  deployPool,
  deployTestToken,
  encryptU64,
  fundUser,
  setupConnection,
  ZERO32,
} from "./helpers.ts";

void describe("VeillinePool: accounts + pool deposit/withdraw", async () => {
  const s = await setupConnection();
  let token: AnyContract;
  let pool: AnyContract;

  const accountOf = async (addr: string): Promise<any> => pool.read.getAccount([addr]);
  const tokenBal = async (who: any): Promise<bigint> =>
    decryptU64(
      s.fhevm,
      (await token.read.confidentialBalanceOf([who.account.address])) as string,
      token.address,
      who.account.address,
    );

  before(async () => {
    token = await deployTestToken(s.viem);
    pool = await deployPool(s.viem, token.address);
  });

  void it("unopened account reads closed; open initializes encrypted file", async () => {
    const beforeOpen = await accountOf(s.bob.account.address);
    assert.equal(beforeOpen.opened, false);
    assert.equal(beforeOpen.score, ZERO32);

    await pool.write.openAccount([], { account: s.alice.account });
    const v = await accountOf(s.alice.account.address);
    assert.equal(v.opened, true);
    assert.equal(v.repaidCount, 0);
    assert.equal(v.defaultCount, 0);
    assert.equal(v.loanActive, false);
    assert.equal(await decryptU32(s.fhevm, v.score, pool.address, s.alice.account.address), 0);
    assert.equal(
      await decryptU64(s.fhevm, v.creditLimit, pool.address, s.alice.account.address),
      100_000_000n,
    );
    assert.equal(await decryptU64(s.fhevm, v.deposit, pool.address, s.alice.account.address), 0n);
    assert.equal(await decryptU64(s.fhevm, v.debt, pool.address, s.alice.account.address), 0n);
  });

  void it("deposit credits actual transferred amount; counters/activity update", async () => {
    await fundUser(token, s.alice, 500_000_000n);
    await approveOperator(token, s.alice, pool.address);
    const enc = await encryptU64(s.fhevm, 200_000_000n, pool.address, s.alice.account.address);
    await pool.write.deposit([enc.externalEuint64, enc.inputProof], { account: s.alice.account });

    const v = await accountOf(s.alice.account.address);
    assert.equal(
      await decryptU64(s.fhevm, v.deposit, pool.address, s.alice.account.address),
      200_000_000n,
    );
    assert.equal(await tokenBal(s.alice), 300_000_000n);
    const counters: any = await pool.read.getPoolCounters();
    assert.equal(counters.totalDeposits, 1n);
    const act: any[] = await pool.read.getRecentActivity();
    assert.equal(act[0].kind, 1);
    assert.equal(String(act[0].account).toLowerCase(), s.alice.account.address.toLowerCase());
  });

  void it("oversized deposit is silent zero (no revert, deposit unchanged)", async () => {
    const enc = await encryptU64(s.fhevm, 999_000_000_000n, pool.address, s.alice.account.address);
    await pool.write.deposit([enc.externalEuint64, enc.inputProof], { account: s.alice.account });
    const v = await accountOf(s.alice.account.address);
    assert.equal(
      await decryptU64(s.fhevm, v.deposit, pool.address, s.alice.account.address),
      200_000_000n,
    );
    assert.equal(await tokenBal(s.alice), 300_000_000n);
  });

  void it("only the owner can decrypt a deposit handle", async () => {
    const v = await accountOf(s.alice.account.address);
    await assert.rejects(
      decryptU64(s.fhevm, v.deposit, pool.address, s.bob.account.address),
      /not authorized/i,
    );
  });

  void it("withdraw clamps to deposit+liquidity and returns actual amount", async () => {
    const enc = await encryptU64(s.fhevm, 500_000_000n, pool.address, s.alice.account.address);
    await pool.write.withdraw([enc.externalEuint64, enc.inputProof], { account: s.alice.account });
    const v = await accountOf(s.alice.account.address);
    assert.equal(await decryptU64(s.fhevm, v.deposit, pool.address, s.alice.account.address), 0n);
    assert.equal(
      await decryptU64(s.fhevm, v.lastWithdrawn, pool.address, s.alice.account.address),
      200_000_000n,
    );
    assert.equal(await tokenBal(s.alice), 500_000_000n);
    const counters: any = await pool.read.getPoolCounters();
    assert.equal(counters.totalWithdrawals, 1n);
  });

  void it("withdraw with zero deposit moves nothing", async () => {
    const enc = await encryptU64(s.fhevm, 50_000_000n, pool.address, s.alice.account.address);
    await pool.write.withdraw([enc.externalEuint64, enc.inputProof], { account: s.alice.account });
    const v = await accountOf(s.alice.account.address);
    assert.equal(
      await decryptU64(s.fhevm, v.lastWithdrawn, pool.address, s.alice.account.address),
      0n,
    );
  });

  void it("activity ring caps at 20, newest first", async () => {
    await fundUser(token, s.bob, 100_000_000n);
    await approveOperator(token, s.bob, pool.address);
    for (let i = 0; i < 21; i++) {
      const enc = await encryptU64(s.fhevm, 1_000_000n, pool.address, s.bob.account.address);
      await pool.write.deposit([enc.externalEuint64, enc.inputProof], { account: s.bob.account });
    }
    const act: any[] = await pool.read.getRecentActivity();
    assert.equal(act.length, 20);
    assert.equal(act[0].kind, 1);
    assert.equal(String(act[0].account).toLowerCase(), s.bob.account.address.toLowerCase());
    const counters: any = await pool.read.getPoolCounters();
    assert.equal(counters.totalDeposits, 23n); // 1 alice + 1 silent-zero + 21 bob
  });
});
