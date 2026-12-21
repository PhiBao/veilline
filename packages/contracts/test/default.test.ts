import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { encodeAbiParameters } from "viem";
import {
  type AnyContract,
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
  ZERO32,
} from "./helpers.ts";

void describe("VeillinePool: default two-phase settlement", async () => {
  const s = await setupConnection();
  const wallets = (await s.viem.getWalletClients()) as AnyWallet[];
  const [deployer, alice, bob, carol, dave] = wallets as AnyWallet[];
  let token: AnyContract;
  let pool: AnyContract;

  const view = async (who: AnyWallet, p: AnyContract = pool): Promise<any> =>
    p.read.getAccount([who.account.address]);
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

  async function drawAs(
    who: AnyWallet,
    amount: bigint,
    term: bigint,
    p: AnyContract = pool,
  ): Promise<void> {
    const enc = await encryptU64(s.fhevm, amount, p.address, who.account.address);
    await p.write.draw([enc.externalEuint64, enc.inputProof, term], { account: who.account });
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
    // Lender carol funds pool with 10,000 cUSDC.
    await fundUser(token, carol, 10_000_000_000n);
    await approveOperator(token, carol, pool.address);
    const enc = await encryptU64(s.fhevm, 10_000_000_000n, pool.address, carol.account.address);
    await pool.write.deposit([enc.externalEuint64, enc.inputProof], { account: carol.account });
    await pool.write.openAccount([], { account: alice.account });
  });

  void it("default flow: too-early rejects, one-bit finalize collapses file privately", async () => {
    await drawAs(alice, 100_000_000n, 60n);
    await assert.rejects(
      pool.write.requestDefault([alice.account.address], { account: deployer.account }),
    );

    await advanceTime(180); // past dueDate (60s) + grace (60s)
    await pool.write.requestDefault([alice.account.address], { account: bob.account }); // anyone may poke
    const pending = await view(alice);
    assert.equal(pending.defaultPending, true);
    assert.notEqual(pending.pendingDefaultBit, ZERO32);

    // Double request + repay both blocked while pending.
    await assert.rejects(
      pool.write.requestDefault([alice.account.address], { account: deployer.account }),
    );
    await fundUser(token, alice, 200_000_000n);
    await approveOperator(token, alice, pool.address);
    const encRepay = await encryptU64(s.fhevm, 101_000_000n, pool.address, alice.account.address);
    await assert.rejects(
      pool.write.repay([encRepay.externalEuint64, encRepay.inputProof], { account: alice.account }),
    );

    // Tampered cleartext reverts.
    const pub = await publicDecryptBool(s.fhevm, pending.pendingDefaultBit);
    assert.equal(pub.clearValue, true);
    const wrong = encodeAbiParameters([{ type: "bool" }], [false]);
    await assert.rejects(
      pool.write.finalizeDefault([alice.account.address, wrong, pub.decryptionProof], {
        account: deployer.account,
      }),
    );

    await pool.write.finalizeDefault(
      [alice.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: bob.account },
    );
    const d = await dec(alice);
    assert.equal(d.raw.loanActive, false);
    assert.equal(d.raw.defaultCount, 1);
    assert.equal(d.raw.pendingDefaultBit, ZERO32);
    assert.equal(d.score, 0);
    assert.equal(d.limit, 25_000_000n);
    assert.equal(d.debt, 0n);
    assert.equal(d.principal, 0n);
    const counters: any = await pool.read.getPoolCounters();
    assert.equal(counters.totalDefaults, 1n);
    const act: any[] = await pool.read.getRecentActivity();
    assert.equal(act[0].kind, 8);
    assert.equal(String(act[0].account).toLowerCase(), alice.account.address.toLowerCase());

    // Replay reverts.
    await assert.rejects(
      pool.write.finalizeDefault(
        [alice.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
        { account: deployer.account },
      ),
    );
    // No active loan anymore.
    await assert.rejects(
      pool.write.requestDefault([alice.account.address], { account: deployer.account }),
    );
  });

  void it("cleared check: zero-debt expired loan closes with no penalty (fresh empty pool)", async () => {
    const pool2 = await deployPool(s.viem, token.address);
    await pool2.write.openAccount([], { account: dave.account });
    await drawAs(dave, 50_000_000n, 60n, pool2); // no liquidity -> 0 debt, still active
    await advanceTime(180);
    await pool2.write.requestDefault([dave.account.address], { account: deployer.account });
    const pending: any = await pool2.read.getAccount([dave.account.address]);
    const pub = await publicDecryptBool(s.fhevm, pending.pendingDefaultBit);
    assert.equal(pub.clearValue, false);
    await pool2.write.finalizeDefault(
      [dave.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: deployer.account },
    );
    const v: any = await pool2.read.getAccount([dave.account.address]);
    assert.equal(v.loanActive, false);
    assert.equal(v.defaultCount, 0);
    const counters: any = await pool2.read.getPoolCounters();
    assert.equal(counters.totalDefaults, 0n);
    const act: any[] = await pool2.read.getRecentActivity();
    assert.equal(act[0].kind, 7);
  });

  void it("rebuild after default: one eligible repay restores score 100 / limit 250", async () => {
    // Alice's reduced starter limit is 25 cUSDC.
    await drawAs(alice, 100_000_000n, 3600n); // clamps to 25
    let d = await dec(alice);
    assert.equal(d.principal, 25_000_000n);
    assert.equal(d.debt, 25_250_000n);

    await fundUser(token, alice, 100_000_000n);
    await approveOperator(token, alice, pool.address);
    const enc = await encryptU64(s.fhevm, 25_250_000n, pool.address, alice.account.address);
    await pool.write.repay([enc.externalEuint64, enc.inputProof], { account: alice.account });
    const v = await view(alice);
    const pub = await publicDecryptBool(s.fhevm, v.pendingClosedBit);
    assert.equal(pub.clearValue, true);
    await pool.write.finalizeRepay(
      [alice.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      {
        account: deployer.account,
      },
    );
    d = await dec(alice);
    assert.equal(d.score, 100);
    assert.equal(d.limit, 250_000_000n);
    assert.equal(d.raw.defaultCount, 1);
    assert.equal(d.raw.repaidCount, 1);
  });
});
