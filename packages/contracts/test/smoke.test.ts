import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import {
  type AnyContract,
  approveOperator,
  decryptU64,
  deployPool,
  deployTestToken,
  encryptU64,
  fundUser,
  setupConnection,
} from "./helpers.ts";

void describe("smoke: test token + pool skeleton + helpers", async () => {
  const s = await setupConnection();
  let token: AnyContract;
  let pool: AnyContract | undefined;

  before(async () => {
    token = await deployTestToken(s.viem);
    pool = await deployPool(s.viem, token.address);
  });

  void it("pool token() points at the test token", async () => {
    assert.equal(
      String(await pool.read.token()).toLowerCase(),
      String(token.address).toLowerCase(),
    );
  });

  void it("mint credits an encrypted, owner-decryptable balance", async () => {
    await fundUser(token, s.alice, 500_000_000n);
    const handle = (await token.read.confidentialBalanceOf([s.alice.account.address])) as string;
    const clear = await decryptU64(s.fhevm, handle, token.address, s.alice.account.address);
    assert.equal(clear, 500_000_000n);
  });

  void it("encrypted transfer settles silently (no revert-based leakage)", async () => {
    const enc = await encryptU64(s.fhevm, 100_000_000n, token.address, s.alice.account.address);
    await token.write.confidentialTransfer(
      [s.bob.account.address, enc.externalEuint64, enc.inputProof],
      {
        account: s.alice.account,
      },
    );
    const aliceBal = await decryptU64(
      s.fhevm,
      (await token.read.confidentialBalanceOf([s.alice.account.address])) as string,
      token.address,
      s.alice.account.address,
    );
    const bobBal = await decryptU64(
      s.fhevm,
      (await token.read.confidentialBalanceOf([s.bob.account.address])) as string,
      token.address,
      s.bob.account.address,
    );
    assert.equal(aliceBal, 400_000_000n);
    assert.equal(bobBal, 100_000_000n);
  });

  void it("operator transferFrom pulls funds; oversized pull is silent zero", async () => {
    await approveOperator(token, s.alice, s.deployer.account.address);
    const enc50 = await encryptU64(s.fhevm, 50_000_000n, token.address, s.deployer.account.address);
    // Encrypt-for-caller semantics: direct token calls encrypt for token+spender.
    await token.write.confidentialTransferFrom(
      [
        s.alice.account.address,
        s.deployer.account.address,
        enc50.externalEuint64,
        enc50.inputProof,
      ],
      { account: s.deployer.account },
    );
    const aliceBal = await decryptU64(
      s.fhevm,
      (await token.read.confidentialBalanceOf([s.alice.account.address])) as string,
      token.address,
      s.alice.account.address,
    );
    assert.equal(aliceBal, 350_000_000n);

    const encHuge = await encryptU64(
      s.fhevm,
      999_000_000_000n,
      token.address,
      s.deployer.account.address,
    );
    await token.write.confidentialTransferFrom(
      [
        s.alice.account.address,
        s.deployer.account.address,
        encHuge.externalEuint64,
        encHuge.inputProof,
      ],
      { account: s.deployer.account },
    );
    const aliceBal2 = await decryptU64(
      s.fhevm,
      (await token.read.confidentialBalanceOf([s.alice.account.address])) as string,
      token.address,
      s.alice.account.address,
    );
    assert.equal(aliceBal2, 350_000_000n);
  });
});
