"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const freebuff_client_js_1 = require("./freebuff_client.js");
const app = (0, express_1.default)();
const PORT = parseInt(process.env.BRIDGE_PORT || '8766', 10);
app.use((0, cors_1.default)());
app.use(express_1.default.json({ limit: '10mb' }));
const freebuff = new freebuff_client_js_1.FreebuffClient();
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'omega-freebuff-bridge' });
});
app.post('/analyze', async (req, res) => {
    try {
        const { prompt } = req.body;
        if (!prompt)
            return res.status(400).json({ error: 'prompt is required' });
        const result = await freebuff.analyze(prompt);
        res.json(result);
    }
    catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});
app.post('/trade-decision', async (req, res) => {
    try {
        const { symbol, confluence_data } = req.body;
        if (!symbol)
            return res.status(400).json({ error: 'symbol is required' });
        const result = await freebuff.tradeDecision(symbol, confluence_data);
        res.json(result);
    }
    catch (err) {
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
    }
    catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});
async function start() {
    try {
        await freebuff.ensureInitialized();
        console.log('[Bridge] Freebuff client ready');
    }
    catch (err) {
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
