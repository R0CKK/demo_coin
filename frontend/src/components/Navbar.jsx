'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '../lib/api';
import AnimatedCounter from './AnimatedCounter';
import { showToast } from './Toast';

const Navbar = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState('farmer');
  const [carbonCoins, setCarbonCoins] = useState(0);
  const router = useRouter();
  const pathname = usePathname();

  const syncState = () => {
    if (typeof window === 'undefined') return;
    const loggedIn = localStorage.getItem('isLoggedIn') === 'true';
    const role = localStorage.getItem('userRole') || 'farmer';
    const parsedCoins = parseFloat(localStorage.getItem('carbonCoins') || '0');
    setIsLoggedIn(loggedIn);
    setUserRole(role);
    setCarbonCoins(Number.isFinite(parsedCoins) ? parsedCoins : 0);
  };

  useEffect(() => {
    syncState();

    const handleCoinUpdate = (e) => {
      if (e.detail !== undefined) {
        setCarbonCoins(Number(e.detail) || 0);
      } else {
        syncState();
      }
    };

    window.addEventListener('carbonCoinsUpdated', handleCoinUpdate);
    window.addEventListener('storage', syncState);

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
    setUserRole('farmer');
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
              <path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66C7.6 17.27 9.4 12.5 17 10.5V8zm4-6c-6.63 0-12 5.37-12 12 0 .68.06 1.35.17 2 3.83-2.12 7.07-5.36 9.19-9.19.65.11 1.32.17 2 .17.55 0 1-.45 1-1V3c0-.55-.45-1-1-1z" />
            </svg>
            <span>CarbonCoin</span>
          </Link>
        </div>

        <div className="nav-menu" />

        <div className="nav-buttons">
          <Link
            href="/methodology"
            aria-current={pathname === '/methodology' ? 'page' : undefined}
            className={`nav-button nav-tab-link ${pathname === '/methodology' ? 'nav-tab-active' : ''}`}
          >
            Model &amp; Math
          </Link>
          {isLoggedIn ? (
            <>
              <div className="nav-button coins-btn" title="Your Carbon Coins Balance (1 Coin = 1 tCO2e)">
                <span className="coin-icon" />
                <span className="coin-count">
                  <AnimatedCounter target={carbonCoins} decimals={2} suffix=" tCO2e" duration={600} />
                </span>
              </div>
              {(userRole === 'reviewer' || userRole === 'admin') && (
                <Link href="/review" className="nav-button verify-btn">
                  Review Queue
                </Link>
              )}
              <Link href="/property-verification" className="nav-button verify-btn">
                + Verify Asset
              </Link>
              <Link href="/dashboard" className="nav-button dashboard-btn">
                Dashboard
              </Link>
              <button type="button" onClick={handleLogout} className="nav-button logout-btn" aria-label="Log out">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                href="/"
                aria-current={pathname === '/' ? 'page' : undefined}
                className={`nav-button home-btn ${pathname === '/' ? 'nav-tab-active' : ''}`}
              >
                Home
              </Link>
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
