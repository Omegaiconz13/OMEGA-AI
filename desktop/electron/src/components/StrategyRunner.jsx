import React, { useState, useEffect } from 'react';
import { API } from '../api';

function EaManager() {
  const [repoData, setRepoData] = useState(null);
  const [installedData, setInstalledData] = useState(null);
  const [stats, setStats] = useState(null);
  const [selectedEa, setSelectedEa] = useState(null);
  const [sourceCode, setSourceCode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deployMsg, setDeployMsg] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [eaTab, setEaTab] = useState('repo');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [s, r, i] = await Promise.all([
        API('/api/ea/stats'),
        API('/api/ea/repo'),
        API('/api/ea/installed')
      ]);
      setStats(s);
      setRepoData(r);
      setInstalledData(i);
    } catch (e) {
      console.error('Failed to load EA data', e);
    }
    setLoading(false);
  };

  useEffect(() => { loadAll(); }, []);

  const viewSource = async (ea) => {
    if (ea.extension === '.ex5' || ea.extension === '.ex4') {
      setSelectedEa(ea);
      setSourceCode(null);
      return;
    }
    setSelectedEa(ea);
    setSourceCode('loading...');
    try {
      const result = await API(`/api/ea/source?source_path=${encodeURIComponent(ea.path)}`);
      setSourceCode(result);
    } catch (e) {
      setSourceCode({ error: String(e) });
    }
  };

  const deployEa = async (ea) => {
    setDeployMsg({ type: 'info', text: `Deploying ${ea.filename}...` });
    try {
      const result = await API('/api/ea/deploy', {
        method: 'POST',
        body: { filename: ea.filename, source_path: ea.path }
      });
      setDeployMsg({ type: result.error ? 'error' : 'success', text: result.error || result.message });
      if (!result.error) loadAll();
    } catch (e) {
      setDeployMsg({ type: 'error', text: String(e) });
    }
    setTimeout(() => setDeployMsg(null), 4000);
  };

  const deleteEa = async (filename) => {
    if (!confirm(`Delete ${filename} from MT5 Experts?`)) return;
    try {
      const result = await API(`/api/ea/delete?filename=${encodeURIComponent(filename)}`, { method: 'DELETE' });
      if (result.success) loadAll();
    } catch (e) {}
  };

  const allRepoEas = [];
  if (repoData) {
    for (const [repoName, repo] of Object.entries(repoData)) {
      if (repo.eas) {
        for (const ea of repo.eas) {
          allRepoEas.push({ ...ea, repoDisplay: repoName });
        }
      }
    }
  }

  const installedFiles = installedData?.eas || [];
  const flatDeployed = {};
  for (const f of installedFiles) {
    flatDeployed[f.path?.split('\\').pop() || f.relative_path || ''] = true;
  }

  const getDeployStatus = (ea) => {
    return flatDeployed[ea.filename] ? 'deployed' : null;
  };

  const filteredEas = searchQuery
    ? allRepoEas.filter(e =>
        e.filename.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.repoDisplay.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.category.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : allRepoEas;

  if (loading && !repoData) {
    return (
      <div className="loading-state"><i className="fas fa-spinner fa-spin"></i><p>Scanning EA repositories...</p></div>
    );
  }

  return (
    <div>
      {deployMsg && (
        <div className={`deploy-msg ${deployMsg.type}`}>
          <i className={`fas ${deployMsg.type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}`}></i>
          {deployMsg.text}
        </div>
      )}

      <div className="scan-tabs" style={{marginBottom: '1rem'}}>
        <button className={`scan-tab ${eaTab === 'repo' ? 'active' : ''}`} onClick={() => setEaTab('repo')}>
          <i className="fas fa-code-branch"></i> Repository ({allRepoEas.length})
        </button>
        <button className={`scan-tab ${eaTab === 'installed' ? 'active' : ''}`} onClick={() => setEaTab('installed')}>
          <i className="fas fa-check-double"></i> Deployed ({installedFiles.length})
        </button>
        {selectedEa && (
          <button className={`scan-tab ${eaTab === 'source' ? 'active' : ''}`} onClick={() => setEaTab('source')}>
            <i className="fas fa-code"></i> {selectedEa.filename}
          </button>
        )}
      </div>

      {eaTab === 'repo' && (
        <div>
          <div className="mcp-header-actions" style={{marginBottom: '0.75rem'}}>
            <div className="mcp-search">
              <i className="fas fa-search"></i>
              <input type="text" placeholder="Search EAs..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
            </div>
            <button className="btn-primary btn-sm" onClick={loadAll}><i className="fas fa-sync"></i> Refresh</button>
          </div>
          {filteredEas.length === 0 ? (
            <div className="mcp-empty"><i className="fas fa-search"></i><p>No EAs found.</p></div>
          ) : (
            <div className="ea-grid">
              {filteredEas.map((ea, i) => {
                const status = getDeployStatus(ea);
                return (
                  <div key={i} className={`ea-card ${selectedEa?.path === ea.path ? 'active' : ''} ${status ? 'deployed' : ''}`}
                       onClick={() => viewSource(ea)}>
                    <div className="ea-card-header">
                      <span className={`ea-badge ${ea.compiled ? 'compiled' : 'source'}`}>
                        {ea.extension.replace('.', '').toUpperCase()}
                      </span>
                      <span className="ea-platform">{ea.platform}</span>
                      <span className="ea-category-tag">{ea.category}</span>
                      {status && <span className="ea-badge compiled" style={{marginLeft: 'auto'}}>DEPLOYED</span>}
                    </div>
                    <h4>{ea.filename}</h4>
                    <div className="ea-repo">{ea.repoDisplay}</div>
                    <div className="ea-size">{(ea.size / 1024).toFixed(1)} KB</div>
                    <div className="ea-actions">
                      <button className="ea-btn-deploy" onClick={(e) => { e.stopPropagation(); deployEa(ea); }}>
                        <i className="fas fa-cloud-upload-alt"></i> Deploy
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {eaTab === 'installed' && (
        <div>
          {installedFiles.length === 0 ? (
            <div className="mcp-empty"><i className="fas fa-inbox"></i><p>No EAs deployed.</p></div>
          ) : (
            <div className="ea-grid">
              {installedFiles.map((ea, i) => (
                <div key={i} className="ea-card installed">
                  <div className="ea-card-header">
                    <span className="ea-badge compiled">{ea.platform === 'MT5' ? 'EX5' : 'EX4'}</span>
                    <span className="ea-platform">{ea.platform}</span>
                  </div>
                  <h4>{ea.path?.split('\\').pop() || 'Unknown'}</h4>
                  <div className="ea-size">{(ea.size / 1024).toFixed(1)} KB</div>
                  <div className="ea-actions">
                    <button className="ea-btn-delete" onClick={() => deleteEa(ea.path?.split('\\').pop())}>
                      <i className="fas fa-trash"></i> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {eaTab === 'source' && selectedEa && (
        <div className="ea-source-section">
          <div className="ea-source-view">
            <div className="ea-source-header">
              <h4>{selectedEa.filename}</h4>
              <p>{selectedEa.repoDisplay} | {selectedEa.category}</p>
              {sourceCode?.parameters && sourceCode.parameters.length > 0 && (
                <div className="ea-params">
                  <strong>Input Parameters:</strong>
                  <div className="ea-params-grid">
                    {sourceCode.parameters.map((p, j) => (
                      <span key={j} className="ea-param-tag">{p.name}={p.default || '?'}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {sourceCode?.content ? (
              <pre className="ea-source-pre"><code>{sourceCode.content}</code></pre>
            ) : sourceCode?.error ? (
              <div className="error-state"><i className="fas fa-exclamation-triangle"></i><p>{sourceCode.error}</p></div>
            ) : (
              <div className="loading-state"><i className="fas fa-spinner fa-spin"></i><p>Loading source...</p></div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PythonStrategies() {
  const [available, setAvailable] = useState([]);
  const [running, setRunning] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [params, setParams] = useState({});
  const [msg, setMsg] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [a, r] = await Promise.all([
        API('/api/strategies'),
        API('/api/strategies/running'),
      ]);
      setAvailable(a.strategies || []);
      setRunning(r.running || []);
    } catch (e) {}
    setLoading(false);
  };

  useEffect(() => { loadAll(); }, []);
  useEffect(() => { const t = setInterval(loadAll, 5000); return () => clearInterval(t); }, []);

  const selectStrategy = (s) => {
    setSelected(s);
    setParams({ ...s.default_params, symbol: 'BTCUSDm', timeframe: 'H1' });
  };

  const updateParam = (k, v) => setParams(prev => ({ ...prev, [k]: v }));

  const startStrategy = async () => {
    if (!selected) return;
    setMsg(null);
    try {
      const res = await API('/api/strategies/start', {
        method: 'POST',
        body: { strategy_type: selected.type, params },
      });
      if (res.error) {
        setMsg({ type: 'error', text: res.error });
      } else {
        setMsg({ type: 'success', text: `Started ${selected.name} (${res.strategy_id})` });
        setSelected(null);
        loadAll();
      }
    } catch (e) {
      setMsg({ type: 'error', text: String(e) });
    }
    setTimeout(() => setMsg(null), 3000);
  };

  const stopStrategy = async (id) => {
    try {
      await API(`/api/strategies/stop?strategy_id=${encodeURIComponent(id)}`, { method: 'POST' });
      loadAll();
    } catch (e) {}
  };

  if (loading && available.length === 0) {
    return <div className="loading-state"><i className="fas fa-spinner fa-spin"></i><p>Loading strategies...</p></div>;
  }

  return (
    <div>
      {msg && (
        <div className={`deploy-msg ${msg.type}`}>
          <i className={`fas ${msg.type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}`}></i>
          {msg.text}
        </div>
      )}

      {/* Running strategies */}
      {running.length > 0 && (
        <div style={{marginBottom: '1rem'}}>
          <h4 style={{marginBottom: '0.5rem', color: '#00c897'}}>
            <i className="fas fa-play-circle"></i> Running ({running.length})
          </h4>
          <div className="ea-grid">
            {running.map((s, i) => (
              <div key={i} className="ea-card installed" style={{borderLeftColor: '#00c897'}}>
                <h4>{s.name}</h4>
                <div style={{fontSize: '0.8rem', color: '#8b8fa3'}}>
                  {s.symbol} {s.timeframe} | Trades: {s.trades_count} | P&L: ${s.pnl}
                </div>
                <div className="ea-actions">
                  <button className="ea-btn-delete" onClick={() => stopStrategy(s.id)}>
                    <i className="fas fa-stop"></i> Stop
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Available strategies */}
      <h4 style={{marginBottom: '0.5rem'}}><i className="fas fa-cubes"></i> Available Strategies</h4>
      {available.length === 0 ? (
        <div className="mcp-empty"><i className="fas fa-box-open"></i><p>No strategies available.</p></div>
      ) : (
        <div className="ea-grid">
          {available.map((s, i) => {
            const isRunning = running.some(r => r.name === s.name);
            return (
              <div key={i} className={`ea-card ${selected?.type === s.type ? 'active' : ''}`}
                   onClick={() => selectStrategy(s)}
                   style={isRunning ? {borderLeftColor: '#00c897', opacity: 0.6} : {}}>
                <h4>{s.name}</h4>
                <p style={{fontSize: '0.8rem', color: '#8b8fa3'}}>{s.description}</p>
                {isRunning && <div className="ea-badge compiled">ACTIVE</div>}
              </div>
            );
          })}
        </div>
      )}

      {/* Config panel */}
      {selected && (
        <div className="ea-source-section" style={{marginTop: '1rem'}}>
          <div className="ea-source-view">
            <h4>Configure: {selected.name}</h4>
            <div className="ea-params-grid" style={{gridTemplateColumns: '1fr 1fr'}}>
              <div className="form-field">
                <label>Symbol</label>
                <input value={params.symbol || ''} onChange={e => updateParam('symbol', e.target.value.toUpperCase())} className="chart-input" />
              </div>
              <div className="form-field">
                <label>Timeframe</label>
                <select value={params.timeframe || 'H1'} onChange={e => updateParam('timeframe', e.target.value)} className="chart-select">
                  {['M1','M5','M15','M30','H1','H4','D1'].map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              {Object.entries(selected.default_params || {}).map(([k, v]) => (
                <div key={k} className="form-field">
                  <label>{k.replace(/_/g, ' ')}</label>
                  <input type="number" step="any" value={params[k] ?? v} onChange={e => updateParam(k, parseFloat(e.target.value) || e.target.value)} className="chart-input" />
                </div>
              ))}
            </div>
            <div style={{marginTop: '1rem', display: 'flex', gap: '0.5rem'}}>
              <button className="btn-primary" onClick={startStrategy}>
                <i className="fas fa-play"></i> Start Strategy
              </button>
              <button className="btn-secondary" onClick={() => setSelected(null)}>
                <i className="fas fa-times"></i> Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StrategyRunner() {
  const [tab, setTab] = useState('python');

  return (
    <div className="ea-runner">
      <div className="panel-header">
        <h2><i className="fas fa-robot"></i> Strategy Runner</h2>
      </div>
      <div className="scan-tabs">
        <button className={`scan-tab ${tab === 'python' ? 'active' : ''}`} onClick={() => setTab('python')}>
          <i className="fas fa-code"></i> Python Strategies
        </button>
        <button className={`scan-tab ${tab === 'mt5' ? 'active' : ''}`} onClick={() => setTab('mt5')}>
          <i className="fas fa-chart-line"></i> MT5 EAs
        </button>
      </div>
      <div className="ea-content">
        {tab === 'python' ? <PythonStrategies /> : <EaManager />}
      </div>
    </div>
  );
}
