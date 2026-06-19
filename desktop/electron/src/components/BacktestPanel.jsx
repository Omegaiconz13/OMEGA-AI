import React, { useState } from 'react';
import { API } from '../api';

export default function BacktestPanel() {
  const [symbol, setSymbol] = useState('BTCUSDm');
  const [strategy, setStrategy] = useState('ma_crossover');
  const [params, setParams] = useState({ fast: 10, slow: 30, oversold: 30, overbought: 70 });
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  const runBacktest = async () => {
    setLoading(true);
    setResults(null);
    try {
      const data = await API('/api/backtest', {
        method: 'POST',
        body: { symbol, strategy, ...params }
      });
      setResults(data);
    } catch (e) {
      setResults({ error: e.message });
    }
    setLoading(false);
  };

  return (
    <div className="backtest-panel">
      <div className="panel-header">
        <h2><i className="fas fa-flask"></i> Strategy Backtester</h2>
      </div>

      <div className="backtest-controls">
        <div className="control-group">
          <label>Symbol</label>
          <input value={symbol} onChange={e => setSymbol(e.target.value.toUpperCase())} />
        </div>
        <div className="control-group">
          <label>Strategy</label>
          <select value={strategy} onChange={e => setStrategy(e.target.value)}>
            <option value="ma_crossover">MA Crossover</option>
            <option value="rsi">RSI Mean Reversion</option>
          </select>
        </div>
        {strategy === 'ma_crossover' && (
          <>
            <div className="control-group">
              <label>Fast MA</label>
              <input type="number" value={params.fast} onChange={e => setParams({...params, fast: +e.target.value})} />
            </div>
            <div className="control-group">
              <label>Slow MA</label>
              <input type="number" value={params.slow} onChange={e => setParams({...params, slow: +e.target.value})} />
            </div>
          </>
        )}
        {strategy === 'rsi' && (
          <>
            <div className="control-group">
              <label>Oversold</label>
              <input type="number" value={params.oversold} onChange={e => setParams({...params, oversold: +e.target.value})} />
            </div>
            <div className="control-group">
              <label>Overbought</label>
              <input type="number" value={params.overbought} onChange={e => setParams({...params, overbought: +e.target.value})} />
            </div>
          </>
        )}
        <button className="btn-primary" onClick={runBacktest} disabled={loading}>
          {loading ? <><i className="fas fa-spinner fa-spin"></i> Running...</> : <><i className="fas fa-play"></i> Run Backtest</>}
        </button>
      </div>

      {results && !loading && (
        <div className="backtest-results">
          {results.error ? (
            <div className="error-state">
              <i className="fas fa-exclamation-triangle"></i>
              <p>{results.error}</p>
            </div>
          ) : (
            <>
              <div className="results-grid">
                <div className="result-card">
                  <div className="rc-label">Total Return</div>
                  <div className={`rc-value ${results.total_return_pct >= 0 ? 'profit' : 'loss'}`}>
                    {results.total_return_pct > 0 ? '+' : ''}{results.total_return_pct}%
                  </div>
                </div>
                <div className="result-card">
                  <div className="rc-label">Win Rate</div>
                  <div className="rc-value profit">{results.win_rate}%</div>
                </div>
                <div className="result-card">
                  <div className="rc-label">Total Trades</div>
                  <div className="rc-value">{results.total_trades}</div>
                </div>
                <div className="result-card">
                  <div className="rc-label">Wins / Losses</div>
                  <div className="rc-value">{results.winning_trades} / {results.losing_trades}</div>
                </div>
                <div className="result-card">
                  <div className="rc-label">Bars Analyzed</div>
                  <div className="rc-value">{results.bars_analyzed?.toLocaleString()}</div>
                </div>
                <div className="result-card">
                  <div className="rc-label">Strategy</div>
                  <div className="rc-value" style={{fontSize: '0.9rem'}}>{results.strategy}</div>
                </div>
              </div>

              {results.trades?.length > 0 && (
                <div className="trades-section">
                  <h4><i className="fas fa-list"></i> Recent Trades</h4>
                  <div className="trades-table">
                    <div className="table-header">
                      <span>Type</span>
                      <span>Price</span>
                      <span>P&L %</span>
                      <span>RSI</span>
                    </div>
                    {results.trades.map((t, i) => {
                      const isExit = t.pnl_pct !== undefined;
                      const rowClass = isExit ? (t.pnl_pct >= 0 ? 'win' : 'loss') : 'neutral';
                      return (
                        <div key={i} className={`table-row ${rowClass}`}>
                          <span className={t.type === 'BUY' ? 'type-buy' : t.type === 'SELL' ? 'type-sell' : ''}>
                            {t.type}
                          </span>
                          <span>${t.price?.toFixed(2)}</span>
                          <span className={isExit ? (t.pnl_pct >= 0 ? 'profit' : 'loss') : ''}>
                            {isExit ? `${t.pnl_pct > 0 ? '+' : ''}${t.pnl_pct}%` : '-'}
                          </span>
                          <span>{t.rsi || '-'}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
