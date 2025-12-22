const fs = require("fs");
const path = require("path");

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

function main() {
  const network = process.argv[2] || "sepolia";

  const deploymentsDir = path.join(process.cwd(), "deployments", network);
  const usdtJsonPath = path.join(deploymentsDir, "MockUSDT.json");
  const yieldJsonPath = path.join(deploymentsDir, "CryptoYield.json");

  if (!fs.existsSync(usdtJsonPath) || !fs.existsSync(yieldJsonPath)) {
    throw new Error(
      `Missing deployment JSON. Expected:\n- ${usdtJsonPath}\n- ${yieldJsonPath}\n\nRun: npx hardhat deploy --network ${network}`,
    );
  }

  const usdt = readJson(usdtJsonPath);
  const yieldContract = readJson(yieldJsonPath);

  if (!usdt.address || !yieldContract.address) throw new Error("Deployment JSON missing `address` field.");
  if (!usdt.abi || !yieldContract.abi) throw new Error("Deployment JSON missing `abi` field.");

  const outPath = path.join(process.cwd(), "home", "src", "config", "contracts.ts");
  const header = `// Auto-generated from deployments/${network}. Do not edit manually.\n\n`;

  const body =
    `export const NETWORK = ${JSON.stringify(network)} as const;\n\n` +
    `export const MOCK_USDT_ADDRESS = ${JSON.stringify(usdt.address)} as const;\n` +
    `export const CRYPTO_YIELD_ADDRESS = ${JSON.stringify(yieldContract.address)} as const;\n\n` +
    `export const MOCK_USDT_ABI = ${JSON.stringify(usdt.abi, null, 2)} as const;\n\n` +
    `export const CRYPTO_YIELD_ABI = ${JSON.stringify(yieldContract.abi, null, 2)} as const;\n`;

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, header + body, "utf8");

  console.log(`Wrote ${outPath}`);
}

main();

