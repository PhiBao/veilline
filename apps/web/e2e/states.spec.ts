import { expect, type Page, test } from "@playwright/test";

const STUB_ADDRESS = "0x000000000000000000000000000000000000dEaD";

/** Inject a minimal EIP-1193 wallet stub (reads + chain switch only; no signing flows). */
async function stubWallet(page: Page, chainHex: "0x61" | "0x1"): Promise<void> {
  await page.addInitScript(
    (cfg: { addr: string; chainHex: string }) => {
      let chain = cfg.chainHex;
      const listeners: Record<string, ((...args: unknown[]) => void)[]> = {};
      const emit = (event: string, arg: unknown) => {
        for (const fn of listeners[event] ?? []) fn(arg);
      };
      (window as unknown as { ethereum: unknown }).ethereum = {
        request: async ({ method }: { method: string }) => {
          switch (method) {
            case "eth_accounts":
            case "eth_requestAccounts":
              return [cfg.addr];
            case "eth_chainId":
              return chain;
            case "wallet_switchEthereumChain":
              chain = "0x61";
              emit("chainChanged", chain);
              return null;
            case "wallet_addEthereumChain":
              chain = "0x61";
              emit("chainChanged", chain);
              return null;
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
    { addr: STUB_ADDRESS, chainHex },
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

  test("how page: boundary table + connect-to-try", async ({ page }) => {
    await page.goto("/how");
    await expect(page.getByRole("heading", { level: 1, name: /What stays sealed/ })).toBeVisible();
    await expect(page.getByText("Privacy boundary")).toBeVisible();
    await expect(page.getByRole("button", { name: /connect wallet to try/i })).toBeVisible();
  });
});

test.describe("stubbed wallet: wrong network", () => {
  test("banner offers switch and switch clears it", async ({ page }) => {
    await stubWallet(page, "0x1");
    await page.goto("/");
    await expect(page.getByText(/wrong network/i)).toBeVisible();
    await page.getByRole("button", { name: /switch network/i }).click();
    await expect(page.getByText(/wrong network/i)).toBeHidden({ timeout: 15_000 });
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

  test("pool page shows position panel when connected", async ({ page }) => {
    await stubWallet(page, "0x61");
    await page.goto("/pool");
    await expect(page.getByRole("heading", { name: "Your position" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fund pool" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Withdraw" })).toBeVisible();
  });
});
