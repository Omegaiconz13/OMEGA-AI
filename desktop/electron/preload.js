const { contextBridge } = require('electron');

const API_BASE = 'http://127.0.0.1:8765';

contextBridge.exposeInMainWorld('tradehub', {
  api: async (endpoint, options = {}) => {
    const url = `${API_BASE}${endpoint}`;
    const config = {
      headers: { 'Content-Type': 'application/json' },
      ...options
    };
    if (options.body) {
      config.body = JSON.stringify(options.body);
    }
    const response = await fetch(url, config);
    return response.json();
  },
  
  // Core methods
  health: () => fetch(`${API_BASE}/api/health`).then(r => r.json()),
  account: () => fetch(`${API_BASE}/api/account`).then(r => r.json()),
  positions: () => fetch(`${API_BASE}/api/positions`).then(r => r.json()),
  chat: (message) => fetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message })
  }).then(r => r.json()),
  trade: (data) => fetch(`${API_BASE}/api/trade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(r => r.json()),
  analysis: (data) => fetch(`${API_BASE}/api/analysis`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(r => r.json()),

  // MCP methods
  mcpServers: () => fetch(`${API_BASE}/api/mcp/servers`).then(r => r.json()),
  mcpCall: (server, tool, arguments_) => fetch(`${API_BASE}/api/mcp/call`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ server, tool, arguments: arguments_ })
  }).then(r => r.json()),
});
