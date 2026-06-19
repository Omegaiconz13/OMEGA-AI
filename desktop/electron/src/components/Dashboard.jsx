import React from 'react';

import { API } from '../api';


export default function Dashboard({ account, positions, connected, onRefresh }) {
  if (!connected) {
    return (
      <div className="dashboard">
        <div className="welcome-screen">
          <i className="fas fa-plug" style={{fontSize: '3rem', color: '#666', marginBottom: '1rem'}}></i>
          <h2>Waiting for Connection</h2>
          <p>The backend is starting up. This usually takes a few seconds...</p>
          <button className="btn-primary" onClick={onRefresh} style={{marginTop: '1rem'}}>
            <i className="fas fa-sync"></i> Try Again
          </button>
        </div>
      </div>
    );
  }

  const totalPnl = positions.reduce((sum, p) => sum + (p.profit || 0), 0);

  const closePosition = async (ticket) => {
    await API('/api/positions/close', { method: 'POST', body: { ticket } });
    onRefresh();
  };

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h2><i className="fas fa-chart-pie"></i> Dashboard</h2>
        <button className="btn-secondary" onClick={onRefresh}>
          <i className="fas fa-sync"></i> Refresh
        </button>
      </div>

      <div className="account-cards">
        <div className="card balance">
          <div className="card-label">Balance</div>
          <div className="card-value">${account?.balance?.toFixed(2)}</div>
          <div className="card-sub">{account?.currency}</div>
        </div>
        <div className="card equity">
          <div className="card-label">Equity</div>
          <div className="card-value">${account?.equity?.toFixed(2)}</div>
          <div className={`card-sub ${totalPnl >= 0 ? 'profit' : 'loss'}`}>
            P&L: ${totalPnl.toFixed(2)}
          </div>
        </div>
        <div className="card margin">
          <div className="card-label">Free Margin</div>
          <div className="card-value">${account?.margin_free?.toFixed(2)}</div>
          <div className="card-sub">Leverage: 1:{account?.leverage}</div>
        </div>
        <div className="card server">
          <div className="card-label">Server</div>
          <div className="card-value" style={{fontSize: '1rem'}}>{account?.server}</div>
          <div className="card-sub">#{account?.login}</div>
        </div>
      </div>

      <div className="positions-section">
        <h3>
          <i className="fas fa-briefcase"></i> Open Positions ({positions.length})
        </h3>
        {positions.length === 0 ? (
          <div className="empty-state">
            <i className="fas fa-inbox"></i>
            <p>No open positions. Use the AI Chat to place a trade!</p>
          </div>
        ) : (
          <div className="positions-table">
            <div className="table-header">
              <span>Ticket</span>
              <span>Symbol</span>
              <span>Type</span>
              <span>Volume</span>
              <span>Entry</span>
              <span>SL / TP</span>
              <span>Profit</span>
              <span>Action</span>
            </div>
            {positions.map(p => (
              <div key={p.ticket} className={`table-row ${p.profit >= 0 ? 'win' : 'loss'}`}>
                <span>#{p.ticket}</span>
                <span className="symbol">{p.symbol}</span>
                <span className={`type-${p.type?.toLowerCase()}`}>{p.type}</span>
                <span>{p.volume}</span>
                <span>{p.open_price?.toFixed(2)}</span>
                <span>{p.sl?.toFixed(2) || '-'} / {p.tp?.toFixed(2) || '-'}</span>
                <span className={`pnl ${p.profit >= 0 ? 'profit' : 'loss'}`}>
                  ${p.profit?.toFixed(2)}
                </span>
                <span>
                  <button 
                    className="btn-close"
                    onClick={() => closePosition(p.ticket)}
                    title="Close position"
                  >
                    <i className="fas fa-times"></i>
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
