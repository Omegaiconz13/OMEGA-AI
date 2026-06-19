/**
 * Freebuff Client — Wrapper around @codebuff/sdk CodebuffClient
 *
 * OMEGA AI uses this to send prompts to Freebuff's DeepSeek-powered
 * reasoning engine and get structured responses back.
 */
export interface FreebuffResponse {
    success: boolean;
    text: string;
    error?: string;
}
export declare class FreebuffClient {
    private client;
    constructor();
    /**
     * Initialize the Codebuff client.
     */
    ensureInitialized(): Promise<void>;
    /**
     * Send a prompt to Freebuff and get the response text.
     */
    analyze(prompt: string): Promise<FreebuffResponse>;
    /**
     * Quick market check.
     */
    quickAnalyze(symbol: string, question: string): Promise<FreebuffResponse>;
    /**
     * Get trading decision from Freebuff with confluence data.
     */
    tradeDecision(symbol: string, confluenceData: any): Promise<FreebuffResponse>;
}
export default FreebuffClient;
