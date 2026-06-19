"use strict";
/**
 * OMEGA AI Tools — Registered as Freebuff tools so DeepSeek can call them.
 *
 * These are the core trading and analysis capabilities that Freebuff
 * exposes to its DeepSeek reasoning engine.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.OMEGA_TOOLS = void 0;
/**
 * All OMEGA AI tools available to Freebuff agents.
 * Each tool maps to a Python endpoint on the OMEGA backend.
 */
exports.OMEGA_TOOLS = [
    {
        name: 'confluence_analysis',
        description: 'Run all 6 analysis engines (SMC, Wyckoff, S/R, Volume Profile, Harmonic, Elliott Wave) on a symbol and return a weighted consensus decision.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string', description: 'Trading symbol e.g. BTCUSDm' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'get_positions',
        description: 'Get all open positions on the MT5 account.',
        parameters: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'get_account_info',
        description: 'Get current account balance, equity, margin level.',
        parameters: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'place_trade',
        description: 'Place a market order on MT5.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string', description: 'Trading symbol' },
                type: { type: 'string', enum: ['BUY', 'SELL'] },
                volume: { type: 'number', description: 'Lot size' },
                sl: { type: 'number', description: 'Stop loss price' },
                tp: { type: 'number', description: 'Take profit price' },
            },
            required: ['symbol', 'type', 'volume'],
        },
    },
    {
        name: 'close_position',
        description: 'Close an open position by ticket number or symbol.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string', description: 'Symbol to close' },
                ticket: { type: 'number', description: 'Optional ticket number' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'update_sltp',
        description: 'Modify stop loss and take profit on an existing position.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string', description: 'Symbol' },
                sl: { type: 'number', description: 'New stop loss' },
                tp: { type: 'number', description: 'New take profit' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'get_market_data',
        description: 'Get current OHLCV data for a symbol.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string', description: 'Trading symbol' },
                timeframe: { type: 'string', enum: ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'] },
                bars: { type: 'number', description: 'Number of bars' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'smc_analysis',
        description: 'Run Smart Money Concepts analysis: order blocks, FVG, liquidity, market structure.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string' },
                timeframe: { type: 'string', default: 'H1' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'wyckoff_analysis',
        description: 'Run Wyckoff phase analysis: accumulation, markup, distribution, markdown.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'volume_profile_analysis',
        description: 'Run Volume Profile analysis: POC, Value Area, High Volume Nodes.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'support_resistance_analysis',
        description: 'Find key support and resistance levels using swing clustering and pivots.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'harmonic_pattern_analysis',
        description: 'Detect harmonic patterns: Gartley, Bat, Butterfly, Crab, Cypher, Shark.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string' },
            },
            required: ['symbol'],
        },
    },
    {
        name: 'elliott_wave_analysis',
        description: 'Count Elliott Wave impulses and project targets.',
        parameters: {
            type: 'object',
            properties: {
                symbol: { type: 'string' },
            },
            required: ['symbol'],
        },
    },
];
