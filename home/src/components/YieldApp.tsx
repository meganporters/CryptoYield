import { useState } from 'react';
import { Contract, ethers } from 'ethers';
import { useAccount, useReadContract } from 'wagmi';

import { Header } from './Header';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { CRYPTO_YIELD_ABI, CRYPTO_YIELD_ADDRESS, MOCK_USDT_ABI, MOCK_USDT_ADDRESS } from '../config/contracts';

import '../styles/YieldApp.css';

function isZeroAddress(address?: string) {
  return !address || address.toLowerCase() === '0x0000000000000000000000000000000000000000';
}

function formatUsdt(value: bigint) {
  const s = ethers.formatUnits(value, 6);
  if (s.includes('.')) return s.replace(/\.?0+$/, '');
  return s;
}

export function YieldApp() {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [stakeEth, setStakeEth] = useState('0.1');
  const [status, setStatus] = useState<string | null>(null);

  const [decryptedUsdt, setDecryptedUsdt] = useState<string | null>(null);
  const [decryptingUsdt, setDecryptingUsdt] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const isConfigured =
    !isZeroAddress(CRYPTO_YIELD_ADDRESS) &&
    !isZeroAddress(MOCK_USDT_ADDRESS) &&
    CRYPTO_YIELD_ABI.length > 0 &&
    MOCK_USDT_ABI.length > 0;

  const stakedRead = useReadContract({
    address: CRYPTO_YIELD_ADDRESS as any,
    abi: CRYPTO_YIELD_ABI as any,
    functionName: 'stakedWeiOf',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) && isConfigured },
  } as any);

  const lastAccruedRead = useReadContract({
    address: CRYPTO_YIELD_ADDRESS as any,
    abi: CRYPTO_YIELD_ABI as any,
    functionName: 'lastAccruedAtOf',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) && isConfigured },
  } as any);

  const usdtBalanceRead = useReadContract({
    address: MOCK_USDT_ADDRESS as any,
    abi: MOCK_USDT_ABI as any,
    functionName: 'confidentialBalanceOf',
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) && isConfigured },
  } as any);

  const encryptedStake = stakedRead.data as `0x${string}` | undefined;
  const encryptedUsdtBalance = usdtBalanceRead.data as `0x${string}` | undefined;

  const requireConfig = () => {
    if (!isConfigured) {
      setStatus('Missing contract config. Run node scripts/sync-frontend-contracts.js sepolia after deployment.');
      return false;
    }
    return true;
  };

  const stake = async () => {
    if (!address || !signerPromise) return;
    if (!requireConfig()) return;

    setStatus(null);
    try {
      const signer = await signerPromise;
      const contract = new Contract(CRYPTO_YIELD_ADDRESS, CRYPTO_YIELD_ABI, signer);
      const tx = await contract.stake({ value: ethers.parseEther(stakeEth || '0') });
      setStatus(`Stake submitted: ${tx.hash}`);
      await tx.wait();
      setStatus('Stake confirmed.');
      await Promise.all([stakedRead.refetch(), lastAccruedRead.refetch()]);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Stake failed');
    }
  };

  const claim = async () => {
    if (!address || !signerPromise) return;
    if (!requireConfig()) return;

    setStatus(null);
    try {
      const signer = await signerPromise;
      const contract = new Contract(CRYPTO_YIELD_ADDRESS, CRYPTO_YIELD_ABI, signer);
      const tx = await contract.claim();
      setStatus(`Claim submitted: ${tx.hash}`);
      await tx.wait();
      setStatus('Claim confirmed.');
      await usdtBalanceRead.refetch();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Claim failed');
    }
  };

  const decryptUsdtBalance = async () => {
    if (!instance || !address || !encryptedUsdtBalance || !signerPromise) return;
    if (!requireConfig()) return;

    setDecryptingUsdt(true);
    setStatus(null);
    try {
      const keypair = instance.generateKeypair();
      const handleContractPairs = [{ handle: encryptedUsdtBalance, contractAddress: MOCK_USDT_ADDRESS }];
      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddresses = [MOCK_USDT_ADDRESS];
      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);

      const signer = await signerPromise;
      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays,
      );

      const clear = result[encryptedUsdtBalance];
      setDecryptedUsdt(typeof clear === 'bigint' ? formatUsdt(clear) : String(clear));
    } catch (e) {
      setDecryptedUsdt(null);
      setStatus(e instanceof Error ? e.message : 'Decryption failed');
    } finally {
      setDecryptingUsdt(false);
    }
  };

  const withdrawAll = async () => {
    if (!instance || !address || !signerPromise) return;
    if (!requireConfig()) return;

    setWithdrawing(true);
    setStatus(null);
    try {
      const signer = await signerPromise;
      const contract = new Contract(CRYPTO_YIELD_ADDRESS, CRYPTO_YIELD_ABI, signer);

      const reqTx = await contract.requestWithdraw();
      setStatus(`Withdraw requested: ${reqTx.hash}`);
      await reqTx.wait();

      const stakedHandle = (await contract.stakedWeiOf(address)) as `0x${string}`;
      const decrypted = await instance.publicDecrypt([stakedHandle]);

      const tx = await contract.withdraw(decrypted.abiEncodedClearValues, decrypted.decryptionProof);
      setStatus(`Withdraw submitted: ${tx.hash}`);
      await tx.wait();
      setStatus('Withdraw confirmed.');

      await Promise.all([stakedRead.refetch(), lastAccruedRead.refetch()]);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Withdraw failed');
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="yield-app">
      <Header />
      <main className="yield-main">
        {!isConfigured && (
          <div className="card warning">
            <div className="card-title">Contract config missing</div>
            <div className="card-body">
              <div className="muted">Deploy contracts, then run:</div>
              <div className="mono">node scripts/sync-frontend-contracts.js sepolia</div>
            </div>
          </div>
        )}

        {zamaError && (
          <div className="card warning">
            <div className="card-title">Encryption service error</div>
            <div className="card-body">{zamaError}</div>
          </div>
        )}

        <div className="grid">
          <div className="card">
            <div className="card-title">Stake ETH</div>
            <div className="card-body">
              <label className="label">Amount (ETH)</label>
              <div className="row">
                <input
                  className="input"
                  inputMode="decimal"
                  value={stakeEth}
                  onChange={(e) => setStakeEth(e.target.value)}
                  placeholder="0.1"
                />
                <button className="button primary" onClick={stake} disabled={!address || !isConfigured}>
                  Stake
                </button>
              </div>
              <div className="muted small">Interest rate: 10 mUSDT / ETH / day</div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">Position</div>
            <div className="card-body">
              <div className="kv">
                <div className="k">Encrypted staked amount</div>
                <div className="v mono">{encryptedStake ?? '—'}</div>
              </div>
              <div className="kv">
                <div className="k">Last accrued</div>
                <div className="v">
                  {lastAccruedRead.data ? new Date(Number(lastAccruedRead.data) * 1000).toLocaleString() : '—'}
                </div>
              </div>
              <div className="row">
                <button className="button" onClick={claim} disabled={!address || !isConfigured}>
                  Claim mUSDT
                </button>
                <button
                  className="button danger"
                  onClick={withdrawAll}
                  disabled={!address || !isConfigured || withdrawing || zamaLoading}
                >
                  {withdrawing ? 'Withdrawing…' : 'Withdraw ETH'}
                </button>
              </div>
              <div className="muted small">Withdraw uses public decryption of your encrypted stake on-chain.</div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">mUSDT Balance</div>
            <div className="card-body">
              <div className="kv">
                <div className="k">Encrypted balance</div>
                <div className="v mono">{encryptedUsdtBalance ?? '—'}</div>
              </div>
              <div className="kv">
                <div className="k">Decrypted balance</div>
                <div className="v">{decryptedUsdt ?? '—'}</div>
              </div>
              <div className="row">
                <button
                  className="button primary"
                  onClick={decryptUsdtBalance}
                  disabled={!address || !instance || decryptingUsdt || zamaLoading || !encryptedUsdtBalance || !isConfigured}
                >
                  {decryptingUsdt ? 'Decrypting…' : 'Decrypt'}
                </button>
                <button className="button" onClick={() => usdtBalanceRead.refetch()} disabled={!address || !isConfigured}>
                  Refresh
                </button>
              </div>
              <div className="muted small">Decryption happens client-side via user decryption.</div>
            </div>
          </div>
        </div>

        {status && (
          <div className="card info">
            <div className="card-title">Status</div>
            <div className="card-body">{status}</div>
          </div>
        )}
      </main>
    </div>
  );
}
