# CryptoYield (FHEVM)

CryptoYield is a privacy-preserving ETH staking dApp built on Zama FHEVM. The staked amount is stored as encrypted data on-chain, rewards accrue at a fixed rate of **10 mUSDT per ETH per day**, and users can claim rewards at any time. Withdrawals require an on-chain public decryption of the encrypted stake amount and verification of the decryption proof before ETH is released.

## Why CryptoYield

Traditional staking exposes user positions and creates a persistent on-chain footprint. CryptoYield solves this by encrypting the stake amount while keeping all operations fully verifiable on-chain. Users keep financial privacy without sacrificing transparency of protocol rules and payouts.

## Advantages

- **On-chain privacy**: staked amounts are encrypted using Zama FHEVM.
- **Verifiable rewards**: deterministic reward rate with on-chain accounting.
- **Anytime claims**: users can claim rewards without waiting for lockups.
- **Secure withdrawals**: public decryption proofs gate the release of ETH.
- **Clear UX**: the frontend surfaces encrypted balances and user-driven decryption.

## Problems Solved

- **Stake visibility**: hides exact staked amounts from public observers.
- **Front-run risk**: reduces attack surface tied to visible position sizes.
- **Data leakage**: prevents third-party analytics from correlating user stakes.
- **Compliance friction**: avoids manual disclosures by keeping stake size private.

## Core Features

- Stake ETH with encrypted on-chain accounting.
- Accrue rewards at a fixed rate (10 mUSDT/ETH/day).
- Claim rewards at any time without locking.
- Withdraw staked ETH through public decryption verification.
- Frontend decryption flow to reveal and display mUSDT balance.

## Architecture Overview

- **Smart contracts**: manage stake, reward accrual, encrypted balances, and decryption proofs.
- **Zama FHEVM**: provides homomorphic encryption primitives and public decryption flow.
- **Frontend**: handles wallet connectivity, encrypted balance display, reward claims, and withdrawal flow.

## Tech Stack

- **Contracts**: Solidity + Hardhat
- **Privacy**: Zama FHEVM
- **Frontend**: React + Vite
- **Wallet**: RainbowKit
- **On-chain reads**: viem
- **On-chain writes**: ethers
- **Package manager**: npm

## Repository Layout

- `contracts/` smart contracts
- `deploy/` deployment scripts
- `tasks/` Hardhat tasks
- `test/` contract tests
- `home/` frontend application

## Prerequisites

- Node.js 20+
- npm

## Contracts

### Configure `.env`

- `PRIVATE_KEY` (no mnemonic; a single private key, with or without `0x`)
- `INFURA_API_KEY`
- `ETHERSCAN_API_KEY` (optional)

### Compile & test

```bash
npm run compile
npm run test
```

### Deploy locally

Start a local node and deploy (requires the deployer private key to exist on the node).

```bash
npx hardhat node
npx hardhat deploy --network localhost
```

### Deploy to Sepolia

```bash
npx hardhat deploy --network sepolia
```

## Frontend (`home/`)

1. Sync addresses + ABI from `deployments/sepolia` into `home/src/config/contracts.ts`:

```bash
node scripts/sync-frontend-contracts.js sepolia
```

2. Install and run the frontend:

```bash
cd home
npm install
npm run dev
```

## Usage Flow

1. Connect a wallet.
2. Stake ETH; the amount is encrypted and stored on-chain.
3. Watch rewards accrue and claim at any time.
4. Trigger public decryption to reveal the stake amount.
5. Withdraw staked ETH once the decryption proof is verified.

## Security Notes

- The contract relies on Zama FHEVM public decryption for withdrawals.
- Reward calculations are deterministic and auditable.
- Never share private keys; use a dedicated deployer key for deployments.

## Future Roadmap

- **Dynamic reward curves** based on utilization and protocol health.
- **Multi-asset staking** with encrypted balances per asset.
- **Batch operations** for reward claims and withdrawals.
- **Enhanced analytics** using privacy-preserving aggregates.
- **Additional networks** beyond Sepolia for broader testing.

## License

See `LICENSE`.
