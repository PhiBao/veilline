import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { encodeAbiParameters } from "viem";
import {
  type AnyContract,
  type AnyFhevm,
  type AnyWallet,
  approveOperator,
  decryptU32,
  decryptU64,
  deployPool,
  deployTestToken,
  encryptU64,
  fundUser,
  publicDecryptBool,
  setupConnection,
} from "./helpers.ts";

void describe("VeillinePool: credit draw/repay/score/tiers", async () => {
  const s = await setupConnection();
  const wallets = (await s.viem.getWalletClients()) as AnyWallet[];
  const [deployer, alice, bob, carol, dave, eve, frank] = wallets as AnyWallet[];
  let token: AnyContract;
  let pool: AnyContract;

  const view = async (who: AnyWallet): Promise<any> => pool.read.getAccount([who.account.address]);
  const dec = async (who: AnyWallet) => {
    const v = await view(who);
    return {
      raw: v,
      score: await decryptU32(s.fhevm, v.score, pool.address, who.account.address),
      limit: await decryptU64(s.fhevm, v.creditLimit, pool.address, who.account.address),
      debt: await decryptU64(s.fhevm, v.debt, pool.address, who.account.address),
      principal: await decryptU64(s.fhevm, v.principal, pool.address, who.account.address),
    };
  };
  const tokenBal = async (who: AnyWallet): Promise<bigint> =>
    decryptU64(
      s.fhevm,
      (await token.read.confidentialBalanceOf([who.account.address])) as string,
      token.address,
      who.account.address,
    );

  async function fundPool(lender: AnyWallet, amount: bigint): Promise<void> {
    await fundUser(token, lender, amount);
    await approveOperator(token, lender, pool.address);
    const enc = await encryptU64(s.fhevm, amount, pool.address, lender.account.address);
    await pool.write.deposit([enc.externalEuint64, enc.inputProof], { account: lender.account });
  }

  async function drawAs(who: AnyWallet, amount: bigint, termSeconds: bigint): Promise<void> {
    const enc = await encryptU64(s.fhevm, amount, pool.address, who.account.address);
    await pool.write.draw([enc.externalEuint64, enc.inputProof, termSeconds], {
      account: who.account,
    });
  }

  async function repayAs(who: AnyWallet, amount: bigint): Promise<void> {
    await approveOperator(token, who, pool.address);
    const enc = await encryptU64(s.fhevm, amount, pool.address, who.account.address);
    await pool.write.repay([enc.externalEuint64, enc.inputProof], { account: who.account });
  }

  async function finalizeRepayFor(
    who: AnyWallet,
    finalizer: AnyWallet = deployer,
  ): Promise<boolean> {
    const v = await view(who);
    assert.equal(v.repayPending, true);
    const pub = await publicDecryptBool(s.fhevm, v.pendingClosedBit);
    await pool.write.finalizeRepay(
      [who.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      {
        account: finalizer.account,
      },
    );
    return pub.clearValue;
  }

  async function runCycle(who: AnyWallet, drawAmount: bigint, termSeconds: bigint): Promise<void> {
    await drawAs(who, drawAmount, termSeconds);
    const d = await dec(who);
    // Mint (test faucet) enough to cover full debt incl. fee, then repay exactly debt.
    await fundUser(token, who, d.debt);
    await repayAs(who, d.debt);
    const closed = await finalizeRepayFor(who);
    assert.equal(closed, true);
  }

  async function advanceTime(seconds: number): Promise<void> {
    const conn: any = s.connection;
    const provider = conn?.provider;
    if (provider?.request) {
      await provider.request({ method: "evm_increaseTime", params: [seconds] });
      await provider.request({ method: "evm_mine", params: [] });
      return;
    }
    const pub: any = await s.viem.getPublicClient();
    await pub.transport.request({ method: "evm_increaseTime", params: [seconds] });
    await pub.transport.request({ method: "evm_mine", params: [] });
  }

  before(async () => {
    token = await deployTestToken(s.viem);
    pool = await deployPool(s.viem, token.address);
    await fundPool(carol, 10_000_000_000n); // 10,000 cUSDC liquidity
    await pool.write.openAccount([], { account: alice.account });
  });

  void it("draw clamps to starter limit; 1% fee added to debt", async () => {
    await drawAs(alice, 500_000_000n, 3600n); // asks 500, limit 100
    const d = await dec(alice);
    assert.equal(d.principal, 100_000_000n);
    assert.equal(d.debt, 101_000_000n);
    assert.equal(d.raw.loanActive, true);
    assert.ok(d.raw.dueDate > d.raw.drawTime);
    assert.equal(await tokenBal(alice), 100_000_000n);
  });

  void it("draw blocked while active; invalid terms revert", async () => {
    await assert.rejects(drawAs(alice, 10_000_000n, 3600n));
    const enc = await encryptU64(s.fhevm, 10_000_000n, pool.address, bob.account.address);
    await assert.rejects(
      pool.write.draw([enc.externalEuint64, enc.inputProof, 10n], { account: bob.account }),
    );
    await assert.rejects(
      pool.write.draw([enc.externalEuint64, enc.inputProof, 8n * 24n * 3600n], {
        account: bob.account,
      }),
    );
  });

  void it("partial repay finalizes closed=false, no score, loan stays active", async () => {
    await repayAs(alice, 1_000_000n);
    const closed = await finalizeRepayFor(alice);
    assert.equal(closed, false);
    const d = await dec(alice);
    assert.equal(d.debt, 100_000_000n);
    assert.equal(d.principal, 100_000_000n);
    assert.equal(d.score, 0);
    assert.equal(d.raw.loanActive, true);
    assert.equal(d.raw.repaidCount, 0);
  });

  void it("full on-time repay: score 100, limit steps to 250", async () => {
    await fundUser(token, alice, 10_000_000n);
    await repayAs(alice, 100_000_000n);
    const closed = await finalizeRepayFor(alice);
    assert.equal(closed, true);
    const d = await dec(alice);
    assert.equal(d.score, 100);
    assert.equal(d.limit, 250_000_000n);
    assert.equal(d.debt, 0n);
    assert.equal(d.principal, 0n);
    assert.equal(d.raw.loanActive, false);
    assert.equal(d.raw.repaidCount, 1);
  });

  void it("cycles climb tiers 250 -> 600 -> 1500", async () => {
    await runCycle(alice, 250_000_000n, 3600n);
    let d = await dec(alice);
    assert.equal(d.score, 200);
    assert.equal(d.limit, 250_000_000n);

    await runCycle(alice, 250_000_000n, 3600n);
    d = await dec(alice);
    assert.equal(d.score, 300);
    assert.equal(d.limit, 600_000_000n);

    await runCycle(alice, 600_000_000n, 3600n);
    await runCycle(alice, 600_000_000n, 3600n);
    await runCycle(alice, 600_000_000n, 3600n);
    d = await dec(alice);
    assert.equal(d.score, 600);
    assert.equal(d.limit, 1_500_000_000n);
    assert.equal(d.raw.repaidCount, 6);
  });

  void it("pending repay blocks re-repay; tampered finalize reverts; replay reverts", async () => {
    await pool.write.openAccount([], { account: frank.account });
    await drawAs(frank, 100_000_000n, 3600n);
    await fundUser(token, frank, 200_000_000n);
    await repayAs(frank, 50_000_000n);
    await assert.rejects(repayAs(frank, 1_000_000n)); // PendingFlow

    const v = await view(frank);
    const pub = await publicDecryptBool(s.fhevm, v.pendingClosedBit);
    const wrong = encodeAbiParameters([{ type: "bool" }], [true]);
    await assert.rejects(
      pool.write.finalizeRepay([frank.account.address, wrong, pub.decryptionProof], {
        account: deployer.account,
      }),
    );
    assert.equal(pub.clearValue, false); // partial repay -> closed=false
    await pool.write.finalizeRepay(
      [frank.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: deployer.account },
    );
    await assert.rejects(
      pool.write.finalizeRepay(
        [frank.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
        { account: deployer.account },
      ),
    );
    // Close the partial loan fully for cleanliness.
    const d = await dec(frank);
    await repayAs(frank, d.debt);
    assert.equal(await finalizeRepayFor(frank), true);
  });

  void it("small principal (<10 cUSDC) earns no score but closes", async () => {
    await pool.write.openAccount([], { account: carol.account }); // carol is also lender; own file is separate
    await drawAs(carol, 5_000_000n, 3600n);
    const d0 = await dec(carol);
    assert.equal(d0.principal, 5_000_000n);
    assert.equal(d0.debt, 5_050_000n);
    await fundUser(token, carol, 20_000_000n);
    await repayAs(carol, 5_050_000n);
    assert.equal(await finalizeRepayFor(carol), true);
    const d = await dec(carol);
    assert.equal(d.score, 0);
    assert.equal(d.limit, 100_000_000n);
    assert.equal(d.raw.repaidCount, 1);
  });

  void it("zero-liquidity draw opens 0-debt loan; zero repay closes it (fresh pool)", async () => {
    const pool2 = await deployPool(s.viem, token.address);
    await pool2.write.openAccount([], { account: dave.account });
    const enc = await encryptU64(s.fhevm, 50_000_000n, pool2.address, dave.account.address);
    await pool2.write.draw([enc.externalEuint64, enc.inputProof, 3600n], { account: dave.account });
    const v2: any = await pool2.read.getAccount([dave.account.address]);
    assert.equal(v2.loanActive, true);
    assert.equal(await decryptU64(s.fhevm, v2.debt, pool2.address, dave.account.address), 0n);
    assert.equal(await decryptU64(s.fhevm, v2.principal, pool2.address, dave.account.address), 0n);

    await approveOperator(token, dave, pool2.address);
    const enc0 = await encryptU64(s.fhevm, 0n, pool2.address, dave.account.address);
    await pool2.write.repay([enc0.externalEuint64, enc0.inputProof], { account: dave.account });
    const v3: any = await pool2.read.getAccount([dave.account.address]);
    const pub = await publicDecryptBool(s.fhevm, v3.pendingClosedBit);
    assert.equal(pub.clearValue, true);
    await pool2.write.finalizeRepay(
      [dave.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      {
        account: deployer.account,
      },
    );
    const v4: any = await pool2.read.getAccount([dave.account.address]);
    assert.equal(v4.loanActive, false);
    assert.equal(await decryptU32(s.fhevm, v4.score, pool2.address, dave.account.address), 0);
  });

  void it("late full repay closes with no score (time travel)", async () => {
    await pool.write.openAccount([], { account: eve.account });
    await drawAs(eve, 100_000_000n, 60n);
    await advanceTime(120);
    await fundUser(token, eve, 200_000_000n);
    await repayAs(eve, 101_000_000n);
    assert.equal(await finalizeRepayFor(eve), true);
    const d = await dec(eve);
    assert.equal(d.score, 0);
    assert.equal(d.limit, 100_000_000n);
    assert.equal(d.raw.repaidCount, 1);
    assert.equal(d.raw.loanActive, false);
  });
});
