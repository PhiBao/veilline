import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { zeroAddress } from "viem";
import {
  type AnyContract,
  type AnyWallet,
  approveOperator,
  decryptU64,
  deployPool,
  deployTestToken,
  encryptU64,
  fundUser,
  publicDecryptBool,
  setupConnection,
  ZERO32,
} from "./helpers.ts";

void describe("VeillinePool: security regressions", async () => {
  const s = await setupConnection();
  const wallets = (await s.viem.getWalletClients()) as AnyWallet[];
  const [deployer, alice, bob, carol] = wallets as AnyWallet[];
  let token: AnyContract;
  let pool: AnyContract;

  const view = async (who: AnyWallet): Promise<any> => pool.read.getAccount([who.account.address]);

  async function drawAndRepayFull(who: AnyWallet): Promise<void> {
    await pool.write.openAccount([], { account: who.account });
    const encD = await encryptU64(s.fhevm, 100_000_000n, pool.address, who.account.address);
    await pool.write.draw([encD.externalEuint64, encD.inputProof, 3600n], { account: who.account });
    await fundUser(token, who, 200_000_000n);
    await approveOperator(token, who, pool.address);
    const encR = await encryptU64(s.fhevm, 101_000_000n, pool.address, who.account.address);
    await pool.write.repay([encR.externalEuint64, encR.inputProof], { account: who.account });
  }

  before(async () => {
    token = await deployTestToken(s.viem);
    pool = await deployPool(s.viem, token.address);
    await fundUser(token, carol, 10_000_000_000n);
    await approveOperator(token, carol, pool.address);
    const enc = await encryptU64(s.fhevm, 10_000_000_000n, pool.address, carol.account.address);
    await pool.write.deposit([enc.externalEuint64, enc.inputProof], { account: carol.account });
  });

  void it("pending bit handles are masked to zero when no flow is pending", async () => {
    const v = await view(alice);
    assert.equal(v.opened, false);
    assert.equal(v.pendingClosedBit, ZERO32);
    assert.equal(v.pendingDefaultBit, ZERO32);
  });

  void it("finalize/request on zero or unopened accounts revert", async () => {
    const dummyProof = ("0x" + "00".repeat(32)) as `0x${string}`;
    const dummyClear = ("0x" + "00".repeat(32)) as `0x${string}`;
    await assert.rejects(
      pool.write.finalizeRepay([zeroAddress, dummyClear, dummyProof], {
        account: deployer.account,
      }),
    );
    await assert.rejects(
      pool.write.finalizeDefault([zeroAddress, dummyClear, dummyProof], {
        account: deployer.account,
      }),
    );
    await assert.rejects(pool.write.requestDefault([zeroAddress], { account: deployer.account }));
    await assert.rejects(
      pool.write.requestDefault([bob.account.address], { account: deployer.account }),
    );
  });

  void it("third party cannot decrypt score/debt handles", async () => {
    await pool.write.openAccount([], { account: alice.account });
    const enc = await encryptU64(s.fhevm, 100_000_000n, pool.address, alice.account.address);
    await pool.write.draw([enc.externalEuint64, enc.inputProof, 3600n], { account: alice.account });
    const v = await view(alice);
    await assert.rejects(decryptU64(s.fhevm, v.debt, pool.address, bob.account.address));
    await assert.rejects(decryptU64(s.fhevm, v.score, pool.address, bob.account.address));
    // Owner still can.
    assert.equal(
      await decryptU64(s.fhevm, v.debt, pool.address, alice.account.address),
      101_000_000n,
    );
  });

  void it("cross-account KMS proof swap cannot finalize another user's repay", async () => {
    // Alice already has an active loan from previous test; close it via repay flow,
    // and give bob an identical pending repay. Swap proofs -> must revert.
    await fundUser(token, alice, 200_000_000n);
    await approveOperator(token, alice, pool.address);
    const encRA = await encryptU64(s.fhevm, 101_000_000n, pool.address, alice.account.address);
    await pool.write.repay([encRA.externalEuint64, encRA.inputProof], { account: alice.account });

    await drawAndRepayFull(bob);

    const va = await view(alice);
    const vb = await view(bob);
    assert.equal(va.repayPending, true);
    assert.equal(vb.repayPending, true);
    assert.notEqual(va.pendingClosedBit, vb.pendingClosedBit);

    const pubA = await publicDecryptBool(s.fhevm, va.pendingClosedBit);
    // Alice's proof presented for bob must revert (handle mismatch).
    await assert.rejects(
      pool.write.finalizeRepay(
        [bob.account.address, pubA.abiEncodedCleartexts, pubA.decryptionProof],
        {
          account: deployer.account,
        },
      ),
    );

    // Correct finalizes still work for both.
    const pubB = await publicDecryptBool(s.fhevm, vb.pendingClosedBit);
    await pool.write.finalizeRepay(
      [bob.account.address, pubB.abiEncodedCleartexts, pubB.decryptionProof],
      {
        account: deployer.account,
      },
    );
    await pool.write.finalizeRepay(
      [alice.account.address, pubA.abiEncodedCleartexts, pubA.decryptionProof],
      {
        account: deployer.account,
      },
    );
    assert.equal((await view(alice)).loanActive, false);
    assert.equal((await view(bob)).loanActive, false);
  });
});
