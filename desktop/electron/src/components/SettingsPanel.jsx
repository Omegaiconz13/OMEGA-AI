import React, { useState, useEffect } from 'react';
import { API } from '../api';

const PROVIDER_DOCS = {
  gemini: { url: 'https://aistudio.google.com', step: 'Go to AI Studio, click "Get API Key"' },
  openrouter: { url: 'https://openrouter.ai/keys', step: 'Sign up, go to Keys page, create a key' },
  nvidia: { url: 'https://build.nvidia.com', step: 'Sign up, go to API section, get your key' },
  github: { url: 'https://github.com/settings/tokens', step: 'Go to Settings > Developer settings > Personal access tokens' },
  ollama: { url: 'https://ollama.com', step: 'Install Ollama, pull a model: ollama pull llama3.2' },
  openai: { url: '', step: 'Enter your custom OpenAI-compatible endpoint' },
};

export default function SettingsPanel() {
  const [providers, setProviders] = useState({});
  const [settings, setSettings] = useState({
    ai_provider: 'gemini',
    ai_model: '',
    ai_api_key: '',
    ai_base_url: '',
    ai_temperature: 0.3,
    ai_max_tokens: 4096,
  });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [msg, setMsg] = useState(null);
  const [showKey, setShowKey] = useState(false);
  const [keyModified, setKeyModified] = useState(false);

  useEffect(() => {
    Promise.all([
      API('/api/settings'),
      API('/api/settings/providers'),
    ]).then(([s, p]) => {
      setSettings(prev => ({ ...prev, ...s }));
      setProviders(p);
    });
  }, []);

  const provider = providers[settings.ai_provider] || {};

  const save = async () => {
    setSaving(true);
    setMsg(null);
    const payload = { ...settings };
    // Send masked placeholder to tell backend to keep existing key
    if (!keyModified && payload.ai_api_key) {
      payload.ai_api_key = '***';
    }
    try {
      const res = await API('/api/settings', {
        method: 'POST',
        body: payload,
      });
      setMsg({ type: 'success', text: res.message || 'Settings saved' });
      setKeyModified(false);
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
    }
    setSaving(false);
    setTimeout(() => setMsg(null), 3000);
  };

  const testConnection = async () => {
    setTesting(true);
    setTestResult(null);
    // Save current settings first so backend uses the right provider
    try {
      const payload = { ...settings };
      if (!keyModified && payload.ai_api_key) {
        payload.ai_api_key = '***';
      }
      await API('/api/settings', { method: 'POST', body: payload });
    } catch (e) {}
    // Now test the connection
    try {
      const status = await API('/api/ai/status');
      setTestResult(status.ai_online ? 'connected' : 'failed');
    } catch (e) {
      setTestResult('failed');
    }
    setTesting(false);
  };

  const update = (key, value) => setSettings(prev => ({ ...prev, [key]: value }));

  const updateApiKey = (value) => {
    setKeyModified(true);
    setSettings(prev => ({ ...prev, ai_api_key: value }));
  };

  const onProviderChange = (newProvider) => {
    const info = providers[newProvider] || {};
    update('ai_provider', newProvider);
    if (info.base_url) update('ai_base_url', info.base_url);
    if (info.default_model) update('ai_model', info.default_model);
    else update('ai_model', '');
  };

  return (
    <div className="settings-panel">
      <div className="panel-header">
        <h2><i className="fas fa-cog"></i> AI Settings</h2>
      </div>

      {msg && (
        <div className={`toast toast-${msg.type}`}>
          <i className={`fas ${msg.type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}`}></i>
          {msg.text}
        </div>
      )}

      <div className="settings-form">
        <div className="settings-section">
          <h3>AI Provider</h3>
          <p className="settings-desc">Choose a free AI provider for the trading assistant.</p>

          <div className="provider-grid">
            {Object.entries(providers).map(([key, p]) => (
              <button
                key={key}
                className={`provider-card ${settings.ai_provider === key ? 'active' : ''}`}
                onClick={() => onProviderChange(key)}
              >
                <div className="provider-name">{p.name || key}</div>
                {p.free_tier && <span className="provider-badge">FREE</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-section">
          <h3>Connection</h3>

          <label>API Key</label>
          <div className="input-with-toggle">
            <input
              type={showKey ? 'text' : 'password'}
              value={settings.ai_api_key}
              onChange={e => updateApiKey(e.target.value)}
              placeholder={provider.needs_key ? 'Enter your API key' : 'Not required'}
              disabled={!provider.needs_key}
            />
            <button className="btn-icon" onClick={() => setShowKey(!showKey)} title="Toggle visibility">
              <i className={`fas ${showKey ? 'fa-eye-slash' : 'fa-eye'}`}></i>
            </button>
          </div>
          {provider.needs_key && PROVIDER_DOCS[settings.ai_provider] && (
            <p className="settings-hint">
              <i className="fas fa-external-link-alt"></i>
              <a href={PROVIDER_DOCS[settings.ai_provider].url} target="_blank" rel="noopener noreferrer">
                {PROVIDER_DOCS[settings.ai_provider].step}
              </a>
            </p>
          )}
          {!provider.needs_key && (
            <p className="settings-hint"><i className="fas fa-info-circle"></i> No API key needed for this provider.</p>
          )}

          <label>Model</label>
          <input
            type="text"
            value={settings.ai_model}
            onChange={e => update('ai_model', e.target.value)}
            placeholder={provider.default_model || 'Enter model name'}
          />

          <label>Base URL</label>
          <input
            type="text"
            value={settings.ai_base_url}
            onChange={e => update('ai_base_url', e.target.value)}
            placeholder={provider.base_url || 'https://...'}
          />

          <div className="settings-row">
            <div className="settings-field">
              <label>Temperature</label>
              <input
                type="number"
                min="0"
                max="2"
                step="0.1"
                value={settings.ai_temperature}
                onChange={e => update('ai_temperature', parseFloat(e.target.value) || 0.3)}
              />
            </div>
            <div className="settings-field">
              <label>Max Tokens</label>
              <input
                type="number"
                min="256"
                max="65536"
                step="256"
                value={settings.ai_max_tokens}
                onChange={e => update('ai_max_tokens', parseInt(e.target.value) || 4096)}
              />
            </div>
          </div>
        </div>

        <div className="settings-actions">
          <button className="btn-secondary" onClick={testConnection} disabled={testing}>
            {testing ? <><i className="fas fa-spinner fa-spin"></i> Testing...</> : <><i className="fas fa-plug"></i> Test Connection</>}
          </button>
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin"></i> Saving...</> : <><i className="fas fa-save"></i> Save Settings</>}
          </button>
        </div>

        {testResult === 'connected' && (
          <div className="test-result success"><i className="fas fa-check-circle"></i> Connected successfully!</div>
        )}
        {testResult === 'failed' && (
          <div className="test-result error"><i className="fas fa-times-circle"></i> Connection failed. Check your settings.</div>
        )}

        <div className="settings-section settings-info">
          <h3><i className="fas fa-info-circle"></i> About Free Providers</h3>
          <ul>
            <li><strong>Google Gemini</strong> — <strong>Recommended.</strong> Completely free, unlimited requests. Get an API key at Google AI Studio.</li>
            <li><strong>OpenRouter</strong> — Free models available (look for ":free" suffix). Sign up for an account.</li>
            <li><strong>NVIDIA NIM</strong> — Free tier with rate limits. Sign up at build.nvidia.com.</li>
            <li><strong>GitHub Models</strong> — Free with any GitHub account. Rate limited but generous.</li>
            <li><strong>Ollama</strong> — Fully local, no internet needed. Requires running Ollama on your machine.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
