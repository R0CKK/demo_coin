'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Navbar from '../../../components/Navbar';
import Footer from '../../../components/Footer';
import { api } from '../../../lib/api';

export default function VerifyReceiptPage() {
  const params = useParams();
  const receiptCode = params?.receiptCode;
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!receiptCode) return;
    api.verifyRetirementReceipt(receiptCode)
      .then((data) => {
        setRecord(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Retirement receipt not found');
        setLoading(false);
      });
  }, [receiptCode]);

  return (
    <div className="page-container">
      <Navbar />
      <main id="main-content" className="main-content">
        <div className="container" style={{ maxWidth: '680px', padding: '2rem 1rem' }}>
          <div className="wizard-card">
            <h1 style={{ color: 'var(--primary-green)', marginBottom: '0.5rem' }}>
              Public Carbon Retirement Registry Lookup
            </h1>
            <p style={{ color: '#000000', marginBottom: '1.5rem' }}>
              Independent verification for receipt <code>{receiptCode}</code>
            </p>

            {loading ? (
              <p>Querying PostGIS registry...</p>
            ) : error ? (
              <div className="error-message">{error}</div>
            ) : (
              <div className="receipt-box">
                <p><span className="mrv-badge approved">VERIFIED RETIREMENT RECORD</span></p>
                <p><strong>Receipt Code:</strong> <code>{record.receiptCode}</code></p>
                <p><strong>Batch Serial:</strong> <code>{record.serialId}</code> (Vintage {record.vintageYear})</p>
                <p><strong>Volume Retired:</strong> {record.tco2eRetired} tCO₂e (1 CarbonCoin = 1 tCO₂e)</p>
                <p><strong>Corporate Buyer:</strong> {record.buyerName}</p>
                <p><strong>Parcel Provenance:</strong> {record.species} • {record.district}, {record.state}</p>
                <p><strong>Retired At:</strong> {new Date(record.retiredAt).toLocaleString('en-IN')}</p>
              </div>
            )}

            <div style={{ marginTop: '1.5rem' }}>
              <Link href="/" className="action-button primary">Back to CarbonCoin</Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
