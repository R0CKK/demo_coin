'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '../lib/api';
import AnimatedCounter from './AnimatedCounter';
import { showToast } from './Toast';

const Navbar = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [carbonCoins, setCarbonCoins] = useState(0);
  const [userName, setUserName] = useState('');
  const router = useRouter();

  const syncState = () => {
    if (typeof window === 'undefined') return;
    const loggedIn = localStorage.getItem('isLoggedIn') === 'true';
    const coins = parseInt(localStorage.getItem('carbonCoins') || '0', 10);
    const name = localStorage.getItem('userName') || 'User';
    setIsLoggedIn(loggedIn);
    setCarbonCoins(coins);
    setUserName(name);
  };

  useEffect(() => {
    syncState();

    // Custom instant reactive event listener
    const handleCoinUpdate = (e) => {
      if (e.detail !== undefined) {
        setCarbonCoins(Number(e.detail));
      } else {
        syncState();
      }
    };

    window.addEventListener('carbonCoinsUpdated', handleCoinUpdate);
    window.addEventListener('storage', syncState);

    // Light fallback interval to catch any external updates
    const interval = setInterval(syncState, 1500);

    return () => {
      window.removeEventListener('carbonCoinsUpdated', handleCoinUpdate);
      window.removeEventListener('storage', syncState);
      clearInterval(interval);
    };
  }, []);

  const handleLogout = () => {
    api.logout();
    setIsLoggedIn(false);
    setCarbonCoins(0);
    showToast('Logged out of CarbonCoin.', 'info');
    router.push('/login');
  };

  return (
    <nav className="navbar" role="navigation" aria-label="Main navigation">
      <div className="nav-container">
        <div className="nav-logo">
          <Link href="/" className="logo" aria-label="CarbonCoin Home">
            <svg
              className="logo-leaf-svg"
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="currentColor"
              style={{ marginRight: '6px', color: 'var(--primary-green)' }}
            >
              <path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66C7.6 17.27 9.4 12.5 17 10.5V8zm4-6c-6.63 0-12 5.37-12 12 0 .68.06 1.35.17 2 3.83-2.12 7.07-5.36 9.19-9.19.65.11 1.32.17 2 .17.55 0 1-.45 1-1V3c0-.55-.45-1-1-1z"/>
            </svg>
            <span>CarbonCoin</span>
          </Link>
        </div>

        <div className="nav-menu">
        </div>

        <div className="nav-buttons">
          {isLoggedIn ? (
            <>
              <div className="nav-button coins-btn" title="Your Carbon Coins Wallet Balance">
                <span className="coin-icon"></span>
                <span className="coin-count">
                  <AnimatedCounter target={carbonCoins} suffix=" Coins" duration={600} />
                </span>
              </div>
              <Link href="/property-verification" className="nav-button verify-btn">
                + Verify Asset
              </Link>
              <Link href="/dashboard" className="nav-button dashboard-btn">
                Dashboard
              </Link>
              <button onClick={handleLogout} className="nav-button logout-btn" aria-label="Log out">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link href="/" className="nav-button home-btn">Home</Link>
              <Link href="/#about" className="nav-button about-btn">About Us</Link>
              <Link href="/signup" className="nav-button signup-btn">Sign Up</Link>
              <Link href="/login" className="nav-button login-btn">Login</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
