import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import fhevmPlugin from "@fhevm/hardhat-plugin-v3";
import hardhatIgnitionViem from "@nomicfoundation/hardhat-ignition-viem";
import hardhatToolboxViemPlugin from "@nomicfoundation/hardhat-toolbox-viem";
import hardhatVerify from "@nomicfoundation/hardhat-verify";
import { defineConfig } from "hardhat/config";

// Load repo-root .env (values stay in process env, never printed/committed).
{
  const here = dirname(fileURLToPath(import.meta.url));
  for (const p of [join(here, "../../.env"), join(here, ".env")]) {
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#") || !t.includes("=")) continue;
      const i = t.indexOf("=");
      const k = t.slice(0, i).trim();
      if (!process.env[k])
        process.env[k] = t
          .slice(i + 1)
          .trim()
          .replace(/^"|"$/g, "");
    }
    break;
  }
}

const bscTestnetRpc = process.env.BSC_TESTNET_RPC_URL || "https://bsc-testnet-rpc.publicnode.com";
const bscPrivateKey = process.env.BSC_TESTNET_PRIVATE_KEY || process.env.PRIVATE_KEY || undefined;

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin, fhevmPlugin, hardhatIgnitionViem, hardhatVerify],
  verify: {
    etherscan: {
      apiKey: process.env.ETHERSCAN_API_KEY || "",
    },
  },
  solidity: {
    profiles: {
      default: {
        version: "0.8.27",
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
          viaIR: true,
          evmVersion: "cancun",
        },
      },
      production: {
        version: "0.8.27",
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
          viaIR: true,
          evmVersion: "cancun",
        },
      },
    },
  },
  networks: {
    hardhatMainnet: {
      type: "edr-simulated",
      chainType: "l1",
    },
    localhost: {
      type: "http",
      chainType: "l1",
      chainId: 31337,
      url: "http://127.0.0.1:8545",
    },
    bscTestnet: {
      type: "http",
      chainType: "l1",
      chainId: 97,
      url: bscTestnetRpc,
      accounts: bscPrivateKey ? [bscPrivateKey] : [],
    },
  },
});
