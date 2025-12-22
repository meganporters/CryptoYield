import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";

import { CryptoYield, CryptoYield__factory, MockUSDT, MockUSDT__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const usdtFactory = (await ethers.getContractFactory("MockUSDT")) as MockUSDT__factory;
  const usdt = (await usdtFactory.deploy()) as MockUSDT;
  const usdtAddress = await usdt.getAddress();

  const yieldFactory = (await ethers.getContractFactory("CryptoYield")) as CryptoYield__factory;
  const yieldContract = (await yieldFactory.deploy(usdtAddress)) as CryptoYield;
  const yieldAddress = await yieldContract.getAddress();

  const [deployer] = await ethers.getSigners();
  await (await usdt.connect(deployer).setMinter(yieldAddress, true)).wait();

  return { usdt, usdtAddress, yieldContract, yieldAddress };
}

describe("CryptoYield", function () {
  let signers: Signers;
  let usdt: MockUSDT;
  let usdtAddress: string;
  let yieldContract: CryptoYield;
  let yieldAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ usdt, usdtAddress, yieldContract, yieldAddress } = await deployFixture());
  });

  it("accrues 10 mUSDT per 1 ETH per day", async function () {
    await (await yieldContract.connect(signers.alice).stake({ value: ethers.parseEther("1") })).wait();
    const lastAccrued = await yieldContract.lastAccruedAtOf(signers.alice.address);
    await time.setNextBlockTimestamp(Number(lastAccrued) + 86_400);

    await (await yieldContract.connect(signers.alice).claim()).wait();

    const encryptedBalance = await usdt.confidentialBalanceOf(signers.alice.address);
    const clearBalance = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedBalance,
      usdtAddress,
      signers.alice,
    );

    expect(clearBalance).to.eq(10_000_000n);
  });

  it("withdraws full stake using public decryption proof", async function () {
    await (await yieldContract.connect(signers.alice).stake({ value: ethers.parseEther("1") })).wait();
    const lastAccrued = await yieldContract.lastAccruedAtOf(signers.alice.address);
    await time.setNextBlockTimestamp(Number(lastAccrued) + 86_400);

    await (await yieldContract.connect(signers.alice).requestWithdraw()).wait();

    const encryptedStake = await yieldContract.stakedWeiOf(signers.alice.address);
    const decrypted = await fhevm.publicDecrypt([encryptedStake]);

    await (await yieldContract.connect(signers.alice).withdraw(decrypted.abiEncodedClearValues, decrypted.decryptionProof)).wait();

    expect(await ethers.provider.getBalance(yieldAddress)).to.eq(0n);
    expect(await yieldContract.stakedWeiOf(signers.alice.address)).to.eq(ethers.ZeroHash);

    await (await yieldContract.connect(signers.alice).claim()).wait();
    const encryptedBalance = await usdt.confidentialBalanceOf(signers.alice.address);
    const clearBalance = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedBalance,
      usdtAddress,
      signers.alice,
    );
    expect(clearBalance).to.eq(10_000_000n);
  });
});
