// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, euint128} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {MockUSDT} from "./MockUSDT.sol";

contract CryptoYield is ZamaEthereumConfig, ReentrancyGuard {
    MockUSDT public immutable usdt;

    uint128 public constant USDT_MICRO_PER_ETH_PER_DAY = 10_000_000; // 10 mUSDT (6 decimals)
    uint128 public constant WEI_PER_ETH = 1e18;
    uint128 public constant SECONDS_PER_DAY = 86_400;

    mapping(address user => euint128) private _stakedWei;
    mapping(address user => uint64) private _lastAccruedAt;
    mapping(address user => euint64) private _pendingRewards;

    event Staked(address indexed user, uint256 amountWei);
    event WithdrawRequested(address indexed user, bytes32 encryptedStakeHandle);
    event Withdrawn(address indexed user, uint256 amountWei);
    event Claimed(address indexed user, bytes32 transferredHandle);

    error ZeroAmount();
    error NoStake();

    constructor(address usdtAddress) {
        usdt = MockUSDT(usdtAddress);
    }

    function stakedWeiOf(address user) external view returns (euint128) {
        return _stakedWei[user];
    }

    function pendingRewardsOf(address user) external view returns (euint64) {
        return _pendingRewards[user];
    }

    function lastAccruedAtOf(address user) external view returns (uint64) {
        return _lastAccruedAt[user];
    }

    function stake() external payable nonReentrant {
        if (msg.value == 0) revert ZeroAmount();

        address user = msg.sender;
        _accrue(user);

        euint128 newStake = FHE.add(_stakedWei[user], uint128(msg.value));
        FHE.allowThis(newStake);
        FHE.allow(newStake, user);
        _stakedWei[user] = newStake;

        emit Staked(user, msg.value);
    }

    function claim() external nonReentrant returns (euint64 transferred) {
        address user = msg.sender;
        _accrue(user);

        euint64 pending = _pendingRewards[user];
        if (!FHE.isInitialized(pending)) {
            return FHE.asEuint64(uint64(0));
        }

        FHE.allow(pending, address(usdt));
        transferred = usdt.mint(user, pending);

        _pendingRewards[user] = euint64.wrap(bytes32(0));
        emit Claimed(user, FHE.toBytes32(transferred));
    }

    function requestWithdraw() external nonReentrant returns (bytes32 encryptedStakeHandle) {
        address user = msg.sender;
        _accrue(user);

        euint128 stakeAmount = _stakedWei[user];
        if (!FHE.isInitialized(stakeAmount)) revert NoStake();

        FHE.makePubliclyDecryptable(stakeAmount);
        encryptedStakeHandle = FHE.toBytes32(stakeAmount);
        emit WithdrawRequested(user, encryptedStakeHandle);
    }

    function withdraw(bytes calldata abiEncodedCleartexts, bytes calldata decryptionProof) external nonReentrant {
        address user = msg.sender;
        euint128 stakeAmount = _stakedWei[user];
        if (!FHE.isInitialized(stakeAmount)) revert NoStake();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(stakeAmount);
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);

        uint128 clearStakeWei = abi.decode(abiEncodedCleartexts, (uint128));
        if (clearStakeWei == 0) revert ZeroAmount();

        _stakedWei[user] = euint128.wrap(bytes32(0));
        _lastAccruedAt[user] = 0;

        (bool ok,) = user.call{value: clearStakeWei}("");
        require(ok, "ETH_TRANSFER_FAILED");

        emit Withdrawn(user, clearStakeWei);
    }

    function _accrue(address user) internal {
        uint64 last = _lastAccruedAt[user];
        uint64 nowTs = uint64(block.timestamp);

        if (last == 0) {
            _lastAccruedAt[user] = nowTs;
            return;
        }

        uint128 elapsed = uint128(nowTs - last);
        if (elapsed == 0) return;

        euint128 stakeAmount = _stakedWei[user];

        euint128 numerator = FHE.mul(stakeAmount, USDT_MICRO_PER_ETH_PER_DAY);
        numerator = FHE.mul(numerator, elapsed);
        euint128 reward128 = FHE.div(numerator, WEI_PER_ETH * SECONDS_PER_DAY);
        euint64 reward64 = FHE.asEuint64(reward128);

        euint64 newPending = FHE.add(_pendingRewards[user], reward64);
        FHE.allowThis(newPending);
        FHE.allow(newPending, user);
        _pendingRewards[user] = newPending;

        _lastAccruedAt[user] = nowTs;
    }
}

