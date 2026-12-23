import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { encodeAbiParameters } from "viem";
import {
  type AnyContract,
  type AnyWallet,
  approveOperator,
  decryptU32,
  decryptU64,
  deployTestToken,
  encryptU64,
  fundUser,
  publicDecryptBool,
  setupConnection,
} from "./helpers.ts";

const C = 1_000_000n; // 1.00 cUSDC in 6-decimal units

void describe("VeillinePoolV2: weighted points, preferred fee, cooldown, merchant, eligibility", async () => {
  const s = await setupConnection();
  const wallets = (await s.viem.getWalletClients()) as AnyWallet[];
  const [deployer, alice, bob, carol] = wallets as AnyWallet[];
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

  async function finalizeRepayFor(who: AnyWallet): Promise<boolean> {
    const v = await view(who);
    assert.equal(v.repayPending, true);
    const pub = await publicDecryptBool(s.fhevm, v.pendingClosedBit);
    await pool.write.finalizeRepay(
      [who.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: deployer.account },
    );
    return pub.clearValue;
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

  async function cycle(who: AnyWallet, amount: bigint): Promise<void> {
    await drawAs(who, amount, 3600n);
    const d = await dec(who);
    await fundUser(token, who, d.debt);
    await repayAs(who, d.debt);
    assert.equal(await finalizeRepayFor(who), true);
  }

  const invoiceView = async (id: bigint): Promise<any> => pool.read.getInvoice([id]);

  before(async () => {
    token = await deployTestToken(s.viem);
    pool = await s.viem.deployContract("VeillinePoolV2", [token.address]);
    await fundUser(token, deployer, 1n * C); // initializes merchant balance handle
    await fundPool(carol, 10_000n * C);
    await pool.write.openAccount([], { account: alice.account });
    await pool.write.openAccount([], { account: bob.account });
  });

  void it("weighted points: 25 cUSDC repay earns 25 pts, limit stays at starter", async () => {
    await cycle(alice, 25n * C);
    const d = await dec(alice);
    assert.equal(Number(d.score), 25);
    assert.equal(d.limit, 100n * C);
  });

  void it("draw during cooldown reverts; after 60s it succeeds", async () => {
    await assert.rejects(drawAs(alice, 10n * C, 3600n));
    await advanceTime(61);
    await drawAs(alice, 10n * C, 3600n);
    const d = await dec(alice);
    await fundUser(token, alice, d.debt);
    await repayAs(alice, d.debt);
    assert.equal(await finalizeRepayFor(alice), true);
  });

  void it("100 cUSDC repay earns full 100 pts and steps limit to 250", async () => {
    await advanceTime(61);
    await cycle(alice, 100n * C);
    const d = await dec(alice);
    assert.equal(Number(d.score), 135); // 25 + 10 + 100
    assert.equal(d.limit, 250n * C);
  });

  void it("established borrower pays the preferred 0.75% fee (encrypted selection)", async () => {
    await advanceTime(61);
    await drawAs(alice, 100n * C, 3600n);
    const d = await dec(alice);
    assert.equal(d.debt, 100n * C + 750_000n); // 0.75% of 100 cUSDC
    await fundUser(token, alice, d.debt);
    await repayAs(alice, d.debt);
    assert.equal(await finalizeRepayFor(alice), true);
    const after = await dec(alice);
    assert.equal(Number(after.score), 235);
  });

  void it("tiny 10 cUSDC loan earns only 10 pts (no farming shortcut)", async () => {
    await cycle(bob, 10n * C);
    const d = await dec(bob);
    assert.equal(Number(d.score), 10);
    assert.equal(d.limit, 100n * C);
  });

  void it("merchant checkout: eligible borrower pays invoice, merchant receives confidential funds", async () => {
    await advanceTime(61);
    await pool.write.createInvoice([150n * C, 100], { account: deployer.account });
    const count: bigint = await pool.read.getInvoiceCount();
    const inv0 = await invoiceView(count);
    assert.equal(inv0.status, 0);
    assert.equal(inv0.merchant.toLowerCase(), deployer.account.address.toLowerCase());

    const merchantBefore = await tokenBal(deployer);
    await pool.write.payInvoice([count], { account: alice.account });

    const processing = await invoiceView(count);
    assert.equal(processing.status, 3);
    const d = await dec(alice);
    assert.equal(d.principal, 150n * C);
    assert.equal(d.debt, 150n * C + 1_125_000n); // 0.75% preferred fee

    const pub = await publicDecryptBool(s.fhevm, processing.bitHandle);
    assert.equal(pub.clearValue, true);
    await pool.write.finalizeMerchantPayment(
      [count, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: deployer.account },
    );
    const settled = await invoiceView(count);
    assert.equal(settled.status, 1);
    assert.equal(await tokenBal(deployer), merchantBefore + 150n * C);

    // Double-pay is rejected.
    await assert.rejects(pool.write.payInvoice([count], { account: bob.account }));

    // Repay the merchant loan: +100 weighted pts (principal 150 caps at 100) -> 335.
    const d2 = await dec(alice);
    await fundUser(token, alice, d2.debt);
    await repayAs(alice, d2.debt);
    assert.equal(await finalizeRepayFor(alice), true);
    assert.equal(Number((await dec(alice)).score), 335);
  });

  void it("merchant checkout: ineligible borrower settles as Failed with zero debt", async () => {
    await pool.write.createInvoice([400n * C, 300], { account: deployer.account });
    const count: bigint = await pool.read.getInvoiceCount();
    const merchantBefore = await tokenBal(deployer);
    await pool.write.payInvoice([count], { account: bob.account });
    const processing = await invoiceView(count);
    const pub = await publicDecryptBool(s.fhevm, processing.bitHandle);
    assert.equal(pub.clearValue, false); // bob: score 10 < 300, limit 100 < 400
    await pool.write.finalizeMerchantPayment(
      [count, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: alice.account },
    );
    const settled = await invoiceView(count);
    assert.equal(settled.status, 2);
    assert.equal(await tokenBal(deployer), merchantBefore);
    const d = await dec(bob);
    assert.equal(d.raw.loanActive, false);
    assert.equal(d.debt, 0n);
  });

  void it("tampered merchant finalize (wrong cleartext) reverts", async () => {
    await pool.write.createInvoice([50n * C, 0], { account: deployer.account });
    const count: bigint = await pool.read.getInvoiceCount();
    await pool.write.payInvoice([count], { account: bob.account });
    const processing = await invoiceView(count);
    const pub = await publicDecryptBool(s.fhevm, processing.bitHandle);
    assert.equal(pub.clearValue, true);
    const tampered = encodeAbiParameters([{ type: "bool" }], [false]);
    await assert.rejects(
      pool.write.finalizeMerchantPayment([count, tampered, pub.decryptionProof], {
        account: deployer.account,
      }),
    );
    // Settle properly so bob's file is clean for later tests.
    await pool.write.finalizeMerchantPayment(
      [count, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: deployer.account },
    );
    const d = await dec(bob);
    await fundUser(token, bob, d.debt);
    await repayAs(bob, d.debt);
    assert.equal(await finalizeRepayFor(bob), true);
  });

  void it("passport eligibility: borrower-initiated verdicts are recorded privately", async () => {
    const d = await dec(alice);
    assert.ok(Number(d.score) >= 300, `alice score ${d.score} >= 300 expected`);
    await pool.write.requestEligibility([300, 400n * C], { account: alice.account });
    let v = await view(alice);
    assert.equal(v.eligibilityPending, true);
    let pub = await publicDecryptBool(s.fhevm, v.pendingEligibilityBit);
    assert.equal(pub.clearValue, true);
    await pool.write.finalizeEligibility(
      [alice.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: bob.account },
    );
    v = await view(alice);
    assert.equal(v.lastEligibilityPassed, true);
    assert.equal(Number(v.eligibilityChecks), 1);

    await pool.write.requestEligibility([600, 1_500n * C], { account: alice.account });
    v = await view(alice);
    pub = await publicDecryptBool(s.fhevm, v.pendingEligibilityBit);
    assert.equal(pub.clearValue, false);
    await pool.write.finalizeEligibility(
      [alice.account.address, pub.abiEncodedCleartexts, pub.decryptionProof],
      { account: deployer.account },
    );
    v = await view(alice);
    assert.equal(v.lastEligibilityPassed, false);
    assert.equal(Number(v.eligibilityChecks), 2);
  });
});
