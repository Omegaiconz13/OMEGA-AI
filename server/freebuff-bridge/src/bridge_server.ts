/**
 * OMEGA AI -> Freebuff Bridge Server
 *
 * Express HTTP server that lets Python backend call Freebuff's DeepSeek reasoning.
 *
 * Endpoints:
 *   POST /analyze       - Send any prompt
 *   POST /trade-decision - Get structured trading decision
 *   POST /quick-analyze  - Fast market check
 *   GET  /health         - Health check
 */

import express from 'express';
import cors from 'cors';
import { FreebuffClient } from './freebuff_client.js';

const app = express();
const PORT = parseInt(process.env.BRIDGE_PORT || '8766', 10);

app.use(cors());
app.use(express.json({ limit: '10mb' }));

const freebuff = new FreebuffClient();

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'omega-freebuff-bridge' });
});

app.post('/analyze', async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: 'prompt is required' });
    const result = await freebuff.analyze(prompt);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/trade-decision', async (req, res) => {
  try {
    const { symbol, confluence_data } = req.body;
    if (!symbol) return res.status(400).json({ error: 'symbol is required' });
    const result = await freebuff.tradeDecision(symbol, confluence_data);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/quick-analyze', async (req, res) => {
  try {
    const { symbol, question } = req.body;
    if (!symbol || !question) {
      return res.status(400).json({ error: 'symbol and question are required' });
    }
    const result = await freebuff.quickAnalyze(symbol, question);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

async function start() {
  try {
    await freebuff.ensureInitialized();
    console.log('[Bridge] Freebuff client ready');
  } catch (err: any) {
    console.warn('[Bridge] Freebuff init warning:', err.message);
  }

  app.listen(PORT, () => {
    console.log(`[Bridge] OMEGA Freebuff Bridge running on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('[Bridge] Fatal:', err);
  process.exit(1);
});
