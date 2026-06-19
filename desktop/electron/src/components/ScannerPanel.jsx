import React, { useState } from 'react';
import { API } from '../api';

export default function ScannerPanel() {
  const [activeScan, setActiveScan] = useState('gainers');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  const scans = [
    { id: 'top_gainers', label: 'Top Gainers', icon: 'fa-arrow-up', color: '#00c897' },
    { id: 'top_losers', label: 'Top Losers', icon: 'fa-arrow-down', color: '#ff4757' },
    { id: 'bollinger', label: 'BB Squeeze', icon: 'fa-compress-alt', color: '#ffa502' },
    { id: 'volume', label: 'Volume Breakout', icon: 'fa-fire', color: '#ff6b81' },
    { id: 'crypto', label: 'Crypto Movers', icon: 'fa-bitcoin', color: '#f7931a' },
  ];

  const runScan = async (type) => {
    setActiveScan(type);
    setLoading(true);
    setResults(null);
    try {
      const data = await API(`/api/scanner/${type}`);
      setResults(data);
    } catch (e) {
      setResults({ error: e.message });
    }
    setLoading(false);
  };

  return (
    <div className="scanner-panel">
      <div className="panel-header">
        <h2><i className="fas fa-search"></i> Market Scanner</h2>
      </div>

      <div className="scan-tabs">
        {scans.map(s => (
          <button
            key={s.id}
            className={`scan-tab ${activeScan === s.id ? 'active' : ''}`}
            onClick={() => runScan(s.id)}
            disabled={loading}
          >
            <i className={`fas ${s.icon}`} style={{color: s.color}}></i>
            {s.label}
          </button>
        ))}
      </div>

      <div className="scan-results">
        {loading && (
          <div className="loading-state">
            <i className="fas fa-spinner fa-spin"></i>
            <p>Scanning markets...</p>
          </div>
        )}

        {results?.error && (
          <div className="error-state">
            <i className="fas fa-exclamation-triangle"></i>
            <p>{results.error}</p>
          </div>
        )}

        {results && !results.error && !loading && (
          <>
            <div className="results-count">
              Found {Array.isArray(results) ? results.length : 0} results
            </div>
            <div className="scanner-table">
              <div className="table-header">
                <span>#</span>
                <span>Symbol</span>
                <span>Name</span>
                <span>Price</span>
                <span>Change</span>
                <span>Volume</span>
                <span>Signal</span>
              </div>
              {results.map((item, i) => (
                <div key={i} className={`table-row ${item.change > 0 ? 'win' : item.change < 0 ? 'loss' : ''}`}>
                  <span>{i + 1}</span>
                  <span className="symbol">{item.symbol || item.name || 'N/A'}</span>
                  <span>{item.name || '-'}</span>
                  <span>${item.price?.toFixed(2) || 'N/A'}</span>
                  <span className={item.change > 0 ? 'profit' : 'loss'}>
                    {item.change > 0 ? '+' : ''}{item.change_pct || item.change || 0}%
                  </span>
                  <span>{item.volume?.toLocaleString() || '-'}</span>
                  <span>
                    {item.bb_width_pct !== undefined ? (
                      <span className="badge-warning">{item.bb_width_pct}% BW</span>
                    ) : item.change > 0 ? (
                      <span className="badge-buy">BULLISH</span>
                    ) : (
                      <span className="badge-sell">BEARISH</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        {!results && !loading && (
          <div className="empty-state">
            <i className="fas fa-chart-line"></i>
            <h3>Select a scan type</h3>
            <p>Choose from the tabs above to scan the markets</p>
          </div>
        )}
      </div>
    </div>
  );
}
