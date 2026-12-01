'use client';

import { useState } from 'react';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { validateLoginForm } from '../../lib/validation';
import { api } from '../../lib/api';
import { showToast } from '../../components/Toast';

const LoginPage = () => {
  const [formData, setFormData] = useState({
    emailOrPhone: '',
    password: ''
  });

  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const executeLogin = async (credentials) => {
    setIsLoading(true);
    setErrors({});

    try {
      const result = await api.login(credentials);
      if (result.success) {
        showToast(`Welcome back, ${result.user.name}!`, 'success');
        if (result.user.role === 'reviewer' || result.user.role === 'admin') {
          router.push('/review');
        } else if (result.user.isIdentityVerified) {
          router.push('/dashboard');
        } else {
          router.push('/verify-identity');
        }
      } else {
        const msg = result.error || 'Invalid credentials';
        setErrors({ auth: msg });
        showToast(msg, 'error');
        setIsLoading(false);
      }
    } catch {
      const msg = 'Login failed. Please check your credentials.';
      setErrors({ auth: msg });
      showToast(msg, 'error');
      setIsLoading(false);
    }
  };

  const handle1ClickDemo = () => {
    const demoCreds = {
      emailOrPhone: 'demo@carboncoin.in',
      password: 'password123'
    };
    setFormData(demoCreds);
    showToast('Logging in with pre-seeded demo account...', 'info');
    executeLogin(demoCreds);
  };

  const handle1ClickReviewer = () => {
    const revCreds = {
      emailOrPhone: 'reviewer@carboncoin.in',
      password: 'reviewer123'
    };
    setFormData(revCreds);
    showToast('Logging in as MRV Reviewer...', 'info');
    executeLogin(revCreds);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const newErrors = validateLoginForm(formData);

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      showToast('Please correct form validation errors.', 'warning');
      return;
    }

    await executeLogin(formData);
  };

  return (
    <div className="page-container">
      <Navbar />

      <main id="main-content" className="main-content">
        <div className="auth-container">
          <div className="auth-form">
            <div className="auth-header-row">
              <h1 className="form-title">Log In</h1>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handle1ClickDemo}
                  className="demo-autofill-btn"
                  title="Log in directly with pre-seeded demo account"
                >
                  1-Click Demo Login
                </button>
                <button
                  type="button"
                  onClick={handle1ClickReviewer}
                  className="demo-autofill-btn"
                  title="Log in directly as MRV Reviewer"
                >
                  Reviewer Login
                </button>
              </div>
            </div>

            {errors.auth && (
              <div className="error-message" style={{ textAlign: 'center', marginBottom: '1rem' }}>
                {errors.auth}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="form-group">
                <label htmlFor="emailOrPhone">Email or Phone</label>
                <input
                  type="text"
                  id="emailOrPhone"
                  name="emailOrPhone"
                  value={formData.emailOrPhone}
                  onChange={handleChange}
                  className={errors.emailOrPhone ? 'error' : ''}
                  placeholder="e.g. demo@carboncoin.in"
                  aria-required="true"
                  aria-invalid={!!errors.emailOrPhone}
                />
                {errors.emailOrPhone && <span className="error-message">{errors.emailOrPhone}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  type="password"
                  id="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  className={errors.password ? 'error' : ''}
                  placeholder="Enter your password"
                  aria-required="true"
                  aria-invalid={!!errors.password}
                />
                {errors.password && <span className="error-message">{errors.password}</span>}
              </div>

              <button type="submit" className="submit-button" disabled={isLoading}>
                {isLoading ? 'Authenticating...' : 'Log In'}
              </button>
            </form>

            <div className="auth-footer">
              <p style={{ color: "black" }}>
                New contributor? <Link href="/signup" className="auth-link">Create an account</Link>
              </p>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default LoginPage;
