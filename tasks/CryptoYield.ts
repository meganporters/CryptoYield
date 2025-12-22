import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("task:yield:address", "Prints deployed CryptoYield and MockUSDT addresses").setAction(
  async function (_taskArguments: TaskArguments, hre) {
    const { deployments } = hre;
    const usdt = await deployments.get("MockUSDT");
    const yieldContract = await deployments.get("CryptoYield");

    console.log("MockUSDT address    :", usdt.address);
    console.log("CryptoYield address :", yieldContract.address);
  },
);

task("task:yield:stake", "Stake ETH into CryptoYield")
  .addParam("eth", "ETH amount to stake (e.g. 0.1)")
  .addOptionalParam("address", "Optionally specify the CryptoYield contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;

    const valueWei = ethers.parseEther(taskArguments.eth);
    const yieldDeployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("CryptoYield");

    const [signer] = await ethers.getSigners();
    const yieldContract = await ethers.getContractAt("CryptoYield", yieldDeployment.address, signer);

    const tx = await yieldContract.stake({ value: valueWei });
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:yield:decrypt-stake", "Decrypt your encrypted staked amount")
  .addOptionalParam("address", "Optionally specify the CryptoYield contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const yieldDeployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("CryptoYield");
    const [signer] = await ethers.getSigners();

    const yieldContract = await ethers.getContractAt("CryptoYield", yieldDeployment.address, signer);
    const encryptedStake = await yieldContract.stakedWeiOf(signer.address);

    if (encryptedStake === ethers.ZeroHash) {
      console.log("Encrypted stake: 0x00..00");
      console.log("Clear stake    : 0");
      return;
    }

    const clearStake = await fhevm.userDecryptEuint(FhevmType.euint128, encryptedStake, yieldDeployment.address, signer);
    console.log("Encrypted stake:", encryptedStake);
    console.log("Clear stake    :", clearStake.toString());
  });

task("task:yield:claim", "Claim accumulated mUSDT rewards")
  .addOptionalParam("address", "Optionally specify the CryptoYield contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;

    const yieldDeployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("CryptoYield");
    const [signer] = await ethers.getSigners();
    const yieldContract = await ethers.getContractAt("CryptoYield", yieldDeployment.address, signer);

    const tx = await yieldContract.claim();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:usdt:decrypt-balance", "Decrypt your mUSDT balance")
  .addOptionalParam("address", "Optionally specify the MockUSDT contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const usdtDeployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("MockUSDT");
    const [signer] = await ethers.getSigners();
    const usdt = await ethers.getContractAt("MockUSDT", usdtDeployment.address, signer);

    const encryptedBalance = await usdt.confidentialBalanceOf(signer.address);
    if (encryptedBalance === ethers.ZeroHash) {
      console.log("Encrypted balance: 0x00..00");
      console.log("Clear balance    : 0");
      return;
    }

    const clear = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBalance, usdtDeployment.address, signer);
    console.log("Encrypted balance:", encryptedBalance);
    console.log("Clear balance    :", clear.toString());
  });

task("task:yield:request-withdraw", "Make your staked amount publicly decryptable (required for withdrawal)")
  .addOptionalParam("address", "Optionally specify the CryptoYield contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;

    const yieldDeployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("CryptoYield");
    const [signer] = await ethers.getSigners();
    const yieldContract = await ethers.getContractAt("CryptoYield", yieldDeployment.address, signer);

    const tx = await yieldContract.requestWithdraw();
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:yield:withdraw", "Withdraw your staked ETH using relayer public decryption")
  .addOptionalParam("address", "Optionally specify the CryptoYield contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const yieldDeployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("CryptoYield");
    const [signer] = await ethers.getSigners();
    const yieldContract = await ethers.getContractAt("CryptoYield", yieldDeployment.address, signer);

    const reqTx = await yieldContract.requestWithdraw();
    await reqTx.wait();

    const encryptedStake = await yieldContract.stakedWeiOf(signer.address);
    const decrypted = await fhevm.publicDecrypt([encryptedStake]);

    const tx = await yieldContract.withdraw(decrypted.abiEncodedClearValues, decrypted.decryptionProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

