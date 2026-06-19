import React from 'react';

export default function Sidebar({ activeView, onNavigate, connected, ollamaOnline, account, positionsCount }) {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: 'fa-chart-pie' },
    { id: 'chat', label: 'AI Chat', icon: 'fa-robot' },
    { id: 'analysis', label: 'Analysis', icon: 'fa-chart-line' },
    { id: 'scanner', label: 'Scanner', icon: 'fa-search' },
    { id: 'ea', label: 'Strategies', icon: 'fa-robot' },
    { id: 'chart', label: 'Charts', icon: 'fa-chart-bar' },
    { id: 'backtest', label: 'Backtest', icon: 'fa-flask' },
    { id: 'settings', label: 'Settings', icon: 'fa-cog' },
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h1 className="sidebar-logo">
          <i className="fas fa-chart-line"></i> TradeHub
        </h1>
        <span className={`status-badge ${connected ? 'online' : 'offline'}`}>
          {connected ? 'Connected' : 'Disconnected'}
        </span>
      </div>

      <nav className="sidebar-nav">
        {menuItems.map(item => (
          <button
            key={item.id}
            className={`nav-item ${activeView === item.id ? 'active' : ''}`}
            onClick={() => onNavigate(item.id)}
          >
            <i className={`fas ${item.icon}`}></i>
            <span>{item.label}</span>
            {item.id === 'chat' && (
              <span className={`ai-status-dot ${ollamaOnline ? 'online' : 'offline'}`} title={ollamaOnline ? "Ollama AI Online" : "Ollama AI Offline"} />
            )}
            {item.id === 'dashboard' && positionsCount > 0 && (
              <span className="nav-badge">{positionsCount}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        {account && (
          <div className="sidebar-account">
            <div className="account-mini">
              <span className="mini-label">Balance</span>
              <span className="mini-value">${account.balance?.toFixed(2)}</span>
            </div>
            <div className="account-mini">
              <span className="mini-label">Equity</span>
              <span className={`mini-value ${account.profit >= 0 ? 'profit' : 'loss'}`}>
                ${account.equity?.toFixed(2)}
              </span>
            </div>
          </div>
        )}
        <div className="sidebar-version">v2.0 MCP</div>
      </div>
    </aside>
  );
}
