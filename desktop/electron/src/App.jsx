import React, { useState, useEffect, useRef, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import ChatPanel from './components/ChatPanel';
import ScannerPanel from './components/ScannerPanel';
import BacktestPanel from './components/BacktestPanel';
import ChartView from './components/ChartView';
import StrategyRunner from './components/StrategyRunner';
import SettingsPanel from './components/SettingsPanel';
import AnalysisPanel from './components/AnalysisPanel';

import { API, API_BASE } from './api';

const WS_URL = API_BASE.replace('http', 'ws') + '/api/ws';

export default function App() {
  const [activeView, setActiveView] = useState('dashboard');
  const [account, setAccount] = useState(null);
  const [positions, setPositions] = useState([]);
  const [connected, setConnected] = useState(false);
  const [aiOnline, setAiOnline] = useState(false);
  const [toasts, setToasts] = useState([]);
  const wsRef = useRef(null);
  const pingRef = useRef(null);

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
  }, []);

  // WebSocket connection
  useEffect(() => {
    let reconnectTimer;

    const connect = () => {
      try {
        const ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'account') setAccount(msg.data);
            else if (msg.type === 'positions') setPositions(msg.data || []);
            else if (msg.type === 'trade') {
              addToast('Trade executed!', 'success');
              // Request fresh data
              ws.send('refresh');
            }
          } catch (e) {}
        };

        ws.onopen = () => {
          setConnected(true);
          // Ping every 15s to keep alive
          pingRef.current = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) ws.send('ping');
          }, 15000);
        };

        ws.onclose = () => {
          setConnected(false);
          if (pingRef.current) clearInterval(pingRef.current);
          reconnectTimer = setTimeout(connect, 3000);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch (e) {
        reconnectTimer = setTimeout(connect, 3000);
      }
    };

    connect();
    return () => {
      if (pingRef.current) clearInterval(pingRef.current);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [addToast]);

  // Fallback: HTTP polling if WebSocket fails
  useEffect(() => {
    if (connected) return;

    const check = async () => {
      try {
        const h = await API('/api/health');
        setConnected(h.mt5_connected);
        if (h.mt5_connected) {
          const [acc, pos] = await Promise.all([
            API('/api/account'),
            API('/api/positions'),
          ]);
          setAccount(acc);
          setPositions(pos.positions || []);
        }
      } catch (e) {}
      try {
        const aiStatus = await API('/api/ai/status');
        setAiOnline(aiStatus.ai_online || aiStatus.ollama);
      } catch (e) {
        setAiOnline(false);
      }
    };
    check();
    const interval = setInterval(check, 15000);
    return () => clearInterval(interval);
  }, [connected]);

  const handleTradeExecuted = useCallback(async () => {
    try {
      const [pos, acc] = await Promise.all([
        API('/api/positions'),
        API('/api/account'),
      ]);
      setPositions(pos.positions || []);
      setAccount(acc);
    } catch (e) {}
  }, []);

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <Dashboard account={account} positions={positions} connected={connected} onRefresh={handleTradeExecuted} />;
      case 'chat':
        return <ChatPanel onTradeExecuted={handleTradeExecuted} />;
      case 'ea':
        return <StrategyRunner />;
      case 'analysis':
        return <AnalysisPanel />;
      case 'scanner':
        return <ScannerPanel />;
      case 'chart':
        return <ChartView />;
      case 'backtest':
        return <BacktestPanel />;
      case 'settings':
        return <SettingsPanel />;
      default:
        return <Dashboard account={account} positions={positions} connected={connected} onRefresh={handleTradeExecuted} />;
    }
  };

  return (
    <div className="app">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        connected={connected}
        ollamaOnline={aiOnline}
        account={account}
        positionsCount={positions.length}
      />
      <main className="main-content">
        {toasts.length > 0 && (
          <div className="toast-container">
            {toasts.map(t => (
              <div key={t.id} className={`toast toast-${t.type}`}>
                <i className={`fas ${t.type === 'success' ? 'fa-check-circle' : t.type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}`}></i>
                {t.message}
              </div>
            ))}
          </div>
        )}
        {renderView()}
      </main>
    </div>
  );
}
