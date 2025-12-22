import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, execute } = hre.deployments;

  const deployedUsdt = await deploy("MockUSDT", {
    from: deployer,
    log: true,
  });

  const deployedYield = await deploy("CryptoYield", {
    from: deployer,
    args: [deployedUsdt.address],
    log: true,
  });

  await execute("MockUSDT", { from: deployer, log: true }, "setMinter", deployedYield.address, true);

  console.log(`MockUSDT contract: `, deployedUsdt.address);
  console.log(`CryptoYield contract: `, deployedYield.address);
};
export default func;
func.id = "deploy_crypto_yield"; // id required to prevent reexecution
func.tags = ["CryptoYield"];
