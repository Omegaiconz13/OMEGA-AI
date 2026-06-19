/**
 * OMEGA AI Tools — Registered as Freebuff tools so DeepSeek can call them.
 *
 * These are the core trading and analysis capabilities that Freebuff
 * exposes to its DeepSeek reasoning engine.
 */
export interface OmegaTool {
    name: string;
    description: string;
    parameters: Record<string, any>;
}
/**
 * All OMEGA AI tools available to Freebuff agents.
 * Each tool maps to a Python endpoint on the OMEGA backend.
 */
export declare const OMEGA_TOOLS: OmegaTool[];
