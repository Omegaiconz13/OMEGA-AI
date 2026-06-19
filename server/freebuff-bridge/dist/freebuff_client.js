"use strict";
/**
 * Freebuff Client — Wrapper around @codebuff/sdk CodebuffClient
 *
 * OMEGA AI uses this to send prompts to Freebuff's DeepSeek-powered
 * reasoning engine and get structured responses back.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.FreebuffClient = void 0;
const sdk_1 = require("@codebuff/sdk");
class FreebuffClient {
    client = null;
    constructor() {
        // Lazy init — client created on first use
    }
    /**
     * Initialize the Codebuff client.
     */
    async ensureInitialized() {
        if (this.client)
            return;
        const apiKey = process.env.CODEBUFF_API_KEY || '';
        try {
            this.client = new sdk_1.CodebuffClient({
                apiKey,
                cwd: process.cwd(),
            });
            console.log('[Freebuff] Client initialized');
        }
        catch (err) {
            console.error('[Freebuff] Client init failed:', err.message);
            throw err;
        }
    }
    /**
     * Send a prompt to Freebuff and get the response text.
     */
    async analyze(prompt) {
        await this.ensureInitialized();
        try {
            console.log(`[Freebuff] Sending prompt (${prompt.length} chars)...`);
            const result = await this.client.run({
                agent: 'base',
                prompt,
                maxAgentSteps: 20,
            });
            const text = typeof result === 'string'
                ? result
                : JSON.stringify(result, null, 2);
            return { success: true, text };
        }
        catch (err) {
            console.error('[Freebuff] Analysis failed:', err.message);
            return { success: false, text: '', error: err.message };
        }
    }
    /**
     * Quick market check.
     */
    async quickAnalyze(symbol, question) {
        return this.analyze(`[OMEGA AI] Symbol: ${symbol}\nQuestion: ${question}\n\nGive a concise BUY/SELL/HOLD recommendation with confidence level.`);
    }
    /**
     * Get trading decision from Freebuff with confluence data.
     */
    async tradeDecision(symbol, confluenceData) {
        const context = JSON.stringify(confluenceData || {}, null, 2);
        return this.analyze(`You are Nova, OMEGA AI's trading assistant.

Given the confluence analysis for ${symbol}, provide a structured trading decision.
Analyze all 6 engines (SMC, Wyckoff, S/R, Volume Profile, Harmonic, Elliott Wave)
and give a weighted recommendation.

Respond with a JSON object:
{
  "decision": "STRONG_BUY|BUY|HOLD|SELL|STRONG_SELL",
  "confidence": 0.0-1.0,
  "reasoning": "Brief explanation",
  "suggested_sl": null or number,
  "suggested_tp": null or number,
  "risk_score": 1-10
}

Symbol: ${symbol}

Confluence Data:
${context}`);
    }
}
exports.FreebuffClient = FreebuffClient;
exports.default = FreebuffClient;
