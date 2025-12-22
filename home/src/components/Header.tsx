import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-container">
        <div className="header-content">
          <div className="header-left">
            <h1 className="header-title">
              CryptoYield
            </h1>
            <div className="header-subtitle">Stake ETH privately, earn confidential mUSDT</div>
          </div>
          <ConnectButton />
        </div>
      </div>
    </header>
  );
}
