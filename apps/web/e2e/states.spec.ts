import { expect, type Page, test } from "@playwright/test";

const STUB_ADDRESS = "0x000000000000000000000000000000000000dEaD";

/** Inject a minimal EIP-1193 wallet stub (reads + chain switch only; no signing flows). */
async function stubWallet(
  page: Page,
  chainHex: "0x61" | "0x1",
  opts: {
    rejectFirstSwitch?: boolean;
    missingChain?: boolean;
    wrappedUnrecognized?: boolean;
    address?: string;
  } = {},
): Promise<void> {
  await page.addInitScript(
    (cfg: {
      addr: string;
      chainHex: string;
      rejectFirstSwitch: boolean;
      missingChain: boolean;
      wrappedUnrecognized: boolean;
    }) => {
      let chain = cfg.chainHex;
      let switchCalls = 0;
      let addCalls = 0;
      let addedChain: Record<string, unknown> | null = null;
      const listeners: Record<string, ((...args: unknown[]) => void)[]> = {};
      const emit = (event: string, arg: unknown) => {
        for (const fn of listeners[event] ?? []) fn(arg);
      };
      (window as unknown as { __switchCalls: () => number }).__switchCalls = () => switchCalls;
      (window as unknown as { __addChainCalls: () => number }).__addChainCalls = () => addCalls;
      (window as unknown as { __addedChain: () => Record<string, unknown> | null }).__addedChain =
        () => addedChain;
      (window as unknown as { ethereum: unknown }).ethereum = {
        request: async ({ method, params }: { method: string; params?: unknown[] }) => {
          switch (method) {
            case "eth_accounts":
            case "eth_requestAccounts":
              return [cfg.addr];
            case "eth_chainId":
              return chain;
            case "wallet_switchEthereumChain": {
              switchCalls += 1;
              if (cfg.missingChain) {
                throw Object.assign(new Error("Unrecognized chain ID"), { code: 4902 });
              }
              if (cfg.wrappedUnrecognized) {
                throw {
                  code: -32603,
                  message:
                    'Unrecognized chain ID "0x61". Try adding the chain using wallet_switchEthereumChain first.',
                  data: {
                    originalError: {
                      message:
                        'Unrecognized chain ID "0x61". Try adding the chain using wallet_switchEthereumChain first.',
                    },
                  },
                };
              }
              if (cfg.rejectFirstSwitch && switchCalls === 1) {
                throw Object.assign(new Error("User rejected the request"), { code: 4001 });
              }
              chain = "0x61";
              emit("chainChanged", chain);
              return null;
            }
            case "wallet_addEthereumChain": {
              addCalls += 1;
              addedChain = (params?.[0] ?? null) as Record<string, unknown> | null;
              chain = "0x61";
              emit("chainChanged", chain);
              return null;
            }
            default:
              throw new Error(`stub: unexpected method ${method}`);
          }
        },
        on: (event: string, fn: (...args: unknown[]) => void) => {
          const arr = listeners[event] ?? [];
          arr.push(fn);
          listeners[event] = arr;
        },
        removeListener: (event: string, fn: (...args: unknown[]) => void) => {
          listeners[event] = (listeners[event] ?? []).filter((f) => f !== fn);
        },
      };
    },
    {
      addr: opts.address ?? STUB_ADDRESS,
      chainHex,
      rejectFirstSwitch: opts.rejectFirstSwitch ?? false,
      missingChain: opts.missingChain ?? false,
      wrappedUnrecognized: opts.wrappedUnrecognized ?? false,
    },
  );
}

test.describe("disconnected states", () => {
  test("home landing: identity, specimen, steps", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "The credit bureau nobody can read." }),
    ).toBeVisible();
    await expect(
      page.getByText("Sealed specimen. Observer view — this is all anyone else sees."),
    ).toBeVisible();
    await expect(page.getByText("Open your file")).toBeVisible();
    await expect(page.getByRole("button", { name: /connect wallet/i }).first()).toBeVisible();
  });

  test("reduced motion keeps layout complete", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Draw with no collateral")).toBeVisible();
  });

  test("pool record loads live counters without a wallet", async ({ page }) => {
    await page.goto("/pool");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const loansRow = page.locator(".ledger-row", { hasText: "Loans" }).first();
    await expect(loansRow).toBeVisible();
    await expect
      .poll(async () => (await loansRow.innerText()).includes("—"), { timeout: 15_000 })
      .toBe(false);
  });

  test("shop page: demo catalogue loads invoices from chain", async ({ page }) => {
    await page.goto("/shop");
    await expect(page.getByRole("heading", { name: "Buy now, reveal nothing." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Desk Lamp" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Studio Headphones" })).toBeVisible();
    await expect(page.getByText("150.00 cUSDC")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Who learns what")).toBeVisible();
  });

  test("how page: boundary table + connect-to-try", async ({ page }) => {
    await page.goto("/how");
    await expect(page.getByRole("heading", { level: 1, name: /What stays sealed/ })).toBeVisible();
    await expect(page.getByText("Privacy boundary")).toBeVisible();
    await expect(page.getByRole("button", { name: /connect wallet to try/i })).toBeVisible();
  });
});

test.describe("stubbed wallet: wrong network", () => {
  test("auto-switches to BSC testnet on load without a click", async ({ page }) => {
    await stubWallet(page, "0x1");
    await page.goto("/");
    await expect(page.getByText(/wrong network/i)).toBeHidden({ timeout: 15_000 });
    const calls = await page.evaluate(() =>
      (window as unknown as { __switchCalls: () => number }).__switchCalls(),
    );
    expect(calls).toBeGreaterThanOrEqual(1);
  });

  test("rejected auto-switch leaves the banner; manual switch then succeeds", async ({ page }) => {
    await stubWallet(page, "0x1", { rejectFirstSwitch: true });
    await page.goto("/");
    await expect(page.getByText(/wrong network/i)).toBeVisible();
    await page.getByRole("button", { name: /switch network/i }).click();
    await expect(page.getByText(/wrong network/i)).toBeHidden({ timeout: 15_000 });
  });

  test("missing chain falls back to add-network with BSC testnet params", async ({ page }) => {
    await stubWallet(page, "0x1", { missingChain: true });
    await page.goto("/");
    await expect(page.getByText(/wrong network/i)).toBeHidden({ timeout: 15_000 });
    const result = await page.evaluate(() => {
      const w = window as unknown as {
        __addChainCalls: () => number;
        __addedChain: () => Record<string, unknown> | null;
      };
      return { addCalls: w.__addChainCalls(), added: w.__addedChain() };
    });
    expect(result.addCalls).toBe(1);
    expect(result.added).toMatchObject({
      chainId: "0x61",
      chainName: "BNB Smart Chain Testnet",
      nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
      rpcUrls: ["https://bsc-testnet-rpc.publicnode.com"],
      blockExplorerUrls: ["https://testnet.bscscan.com"],
    });
  });

  test("wrapped -32603 unrecognized-chain error still triggers add-network", async ({ page }) => {
    await stubWallet(page, "0x1", { wrappedUnrecognized: true });
    await page.goto("/");
    await expect(page.getByText(/wrong network/i)).toBeHidden({ timeout: 15_000 });
    const result = await page.evaluate(() => {
      const w = window as unknown as {
        __addChainCalls: () => number;
        __addedChain: () => Record<string, unknown> | null;
      };
      return { addCalls: w.__addChainCalls(), added: w.__addedChain() };
    });
    expect(result.addCalls).toBe(1);
    expect(result.added).toMatchObject({ chainId: "0x61" });
  });
});

test.describe("stubbed wallet: correct network", () => {
  test("observer lens then My view both show the unopened file state", async ({ page }) => {
    await stubWallet(page, "0x61");
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Credit file" })).toBeVisible();
    await page.getByRole("button", { name: "Observer" }).click();
    await expect(page.getByRole("button", { name: "Observer" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("button", { name: /open your file/i })).toBeVisible();
    await page.getByRole("button", { name: "My view" }).click();
    await expect(page.getByRole("button", { name: "My view" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("button", { name: /open your file/i })).toBeVisible();
  });

  test("opened file: credit journey stays inside the panel and page has no horizontal overflow", async ({
    page,
  }) => {
    // Borrower A from the V2 live bootstrap run has an opened file on chain 97.
    await stubWallet(page, "0x61", { address: "0x2872Bc92Ab6D7fAF2e6535B91Cd208ea4Bf796e9" });
    await page.goto("/");
    await expect(page.locator(".journey-node").first()).toBeVisible({ timeout: 20_000 });
    const bounds = await page.evaluate(() => {
      const panel = document.querySelector(".line-grid section.panel")?.getBoundingClientRect();
      const rows = [...document.querySelectorAll(".journey-node")].map(
        (r) => r.getBoundingClientRect().right,
      );
      return {
        panelRight: panel?.right ?? 0,
        maxRowRight: Math.max(...rows),
        docWidth: document.documentElement.scrollWidth,
        viewport: window.innerWidth,
      };
    });
    expect(bounds.panelRight).toBeGreaterThan(0);
    expect(bounds.maxRowRight).toBeLessThanOrEqual(bounds.panelRight + 1);
    expect(bounds.docWidth).toBeLessThanOrEqual(bounds.viewport + 1);
  });

  test("pool page shows position panel when connected", async ({ page }) => {
    await stubWallet(page, "0x61");
    await page.goto("/pool");
    await expect(page.getByRole("heading", { name: "Your position" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fund pool" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Withdraw" })).toBeVisible();
  });
});
