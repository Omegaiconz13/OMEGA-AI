import React, { useState, useRef, useEffect } from 'react';
import { API, API_BASE } from '../api';

export default function ChatPanel({ onTradeExecuted }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: "Welcome to **TradeHub v2.0**! 🤖 I am Buffy, your local MCP-powered AI trading assistant. Ask me anything in natural language—I can inspect your account, analyze charts, run SMC analyses, scan top gainers, and execute trades on MetaTrader 5."
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  
  // AI Status & Models State
  const [ollamaOnline, setOllamaOnline] = useState(false);
  const [availableModels, setAvailableModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState('llama3.2');
  const [agentStatus, setAgentStatus] = useState('');
  
  const messagesEndRef = useRef(null);

  // Fetch AI status and models on mount
  useEffect(() => {
    const getAiStatus = async () => {
      try {
        const data = await API('/api/ai/status');
        setOllamaOnline(data.ollama);
        setAvailableModels(data.available_models || []);
        if (data.model) {
          setSelectedModel(data.model);
        }
      } catch (e) {
        console.error("Failed to fetch AI status", e);
        setOllamaOnline(false);
      }
    };
    getAiStatus();
  }, []);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, agentStatus]);

  const handleModelChange = (e) => {
    setSelectedModel(e.target.value);
  };

  const sendMessage = async (text) => {
    if (!text.trim() || loading) return;

    // Append user message
    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setInput('');
    setLoading(true);
    setAgentStatus('Connecting to AI agent...');

    // Add empty placeholder assistant message that we'll stream into
    setMessages(prev => [...prev, { role: 'assistant', content: '', toolCalls: [] }]);

    const sessionId = "session_tradehub";

    try {
      const response = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          session_id: sessionId,
          model: selectedModel
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const cleanLine = line.trim();
          if (cleanLine.startsWith('data: ')) {
            const jsonStr = cleanLine.slice(6).trim();
            if (!jsonStr) continue;

            try {
              const data = JSON.parse(jsonStr);

              if (data.type === 'status') {
                setAgentStatus(data.content);
              } else if (data.type === 'error') {
                setMessages(prev => {
                  const copy = [...prev];
                  const last = copy[copy.length - 1];
                  last.content += `\n\n❌ Error: ${data.content}`;
                  return copy;
                });
              } else if (data.type === 'tool_start') {
                setAgentStatus(`Calling tool: ${data.name}...`);
                setMessages(prev => {
                  const copy = [...prev];
                  const last = copy[copy.length - 1];
                  if (!last.toolCalls) last.toolCalls = [];
                  last.toolCalls.push({
                    name: data.name,
                    arguments: data.arguments || {},
                    status: 'running'
                  });
                  return copy;
                });
              } else if (data.type === 'tool_end') {
                setAgentStatus(`Tool ${data.name} returned results.`);
                setMessages(prev => {
                  const copy = [...prev];
                  const last = copy[copy.length - 1];
                  if (last.toolCalls) {
                    const idx = last.toolCalls.findIndex(t => t.name === data.name && t.status === 'running');
                    if (idx !== -1) {
                      last.toolCalls[idx].status = 'done';
                      last.toolCalls[idx].result = data.result;
                    }
                  }
                  return copy;
                });
                
                // If a trade tool was executed, trigger account & positions reload in parent
                if (['place_trade', 'close_position', 'close_all_positions', 'update_sltp'].includes(data.name)) {
                  onTradeExecuted?.();
                }
              } else if (data.type === 'text') {
                setAgentStatus(''); // Clear status when text starts streaming
                setMessages(prev => {
                  const copy = [...prev];
                  const last = copy[copy.length - 1];
                  last.content += data.content;
                  return copy;
                });
              }
            } catch (e) {
              console.error("Failed to parse SSE JSON chunk", cleanLine, e);
            }
          }
        }
      }

      // Final check of remaining buffer
      if (buffer.trim().startsWith('data: ')) {
        const jsonStr = buffer.trim().slice(6).trim();
        try {
          const data = JSON.parse(jsonStr);
          if (data.type === 'text') {
            setMessages(prev => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              last.content += data.content;
              return copy;
            });
          }
        } catch (e) {}
      }

    } catch (e) {
      console.error(e);
      setMessages(prev => {
        const copy = [...prev];
        const last = copy[copy.length - 1];
        last.content = `Error: ${e.message}. Make sure Ollama is running locally and model is pulled.`;
        return copy;
      });
    } finally {
      setLoading(false);
      setAgentStatus('');
    }
  };

  const suggestedPrompts = [
    "What's my account balance?",
    "Analyze BTC for me",
    "What are the top gainers today?",
    "Should I buy or sell ETH right now?"
  ];

  return (
    <div className="chat-panel">
      {/* Dynamic Header with Status and Selector */}
      <div className="chat-header">
        <div className="header-title">
          <h2><i className="fas fa-robot"></i> AI Trading Assistant</h2>
          {ollamaOnline ? (
            <span className="ai-status-pill online">
              <span className="dot"></span> AI Online
            </span>
          ) : (
            <span className="ai-status-pill offline" title="Make sure Ollama is running: ollama serve">
              <span className="dot"></span> Ollama Offline
            </span>
          )}
        </div>

        <div className="chat-config">
          <select 
            value={selectedModel} 
            onChange={handleModelChange} 
            className="model-selector"
            disabled={loading}
          >
            {availableModels.length > 0 ? (
              availableModels.map(m => (
                <option key={m} value={m}>{m}</option>
              ))
            ) : (
              <option value="llama3.2">llama3.2 (default)</option>
            )}
          </select>
        </div>
      </div>

      {/* Suggested Prompts Banner */}
      {!ollamaOnline && (
        <div className="offline-banner">
          <i className="fas fa-exclamation-triangle"></i>
          <div>
            <strong>Ollama is offline or not found.</strong> To chat, launch Ollama locally: 
            <code>ollama serve</code> and download a model: <code>ollama pull llama3.2</code> or <code>ollama pull qwen2.5-coder:1.5b</code>.
          </div>
        </div>
      )}

      {/* Chat Messages Log */}
      <div className="chat-messages">
        {messages.map((msg, i) => (
          <div key={i} className={`message ${msg.role}`}>
            <div className="message-avatar">
              {msg.role === 'assistant' ? '🤖' : '👤'}
            </div>
            <div className="message-content">
              {/* Markdown Content */}
              <Markdown text={msg.content} />

              {/* Tool Execution Logs */}
              {msg.toolCalls && msg.toolCalls.length > 0 && (
                <div className="message-tool-calls">
                  {msg.toolCalls.map((tc, idx) => (
                    <div key={idx} className={`tool-call-status ${tc.status}`}>
                      <span className="tool-icon">
                        {tc.status === 'running' ? (
                          <i className="fas fa-sync fa-spin"></i>
                        ) : (
                          <i className="fas fa-check-circle"></i>
                        )}
                      </span>
                      <span className="tool-info">
                        Called tool <code>{tc.name}</code> {tc.status === 'running' ? 'executing...' : 'completed'}
                      </span>
                      {tc.arguments && Object.keys(tc.arguments).length > 0 && (
                        <div className="tool-args">
                          Args: <code>{JSON.stringify(tc.arguments)}</code>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Temporary Loader/Thinking message */}
        {loading && (
          <div className="message assistant">
            <div className="message-avatar">🤖</div>
            <div className="message-content">
              {agentStatus && <div className="agent-status-msg"><i className="fas fa-cog fa-spin"></i> {agentStatus}</div>}
              {!agentStatus && (
                <div className="typing">
                  <span className="dot"></span>
                  <span className="dot"></span>
                  <span className="dot"></span>
                </div>
              )}
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompts */}
      {messages.length === 1 && (
        <div className="suggested-prompts-container">
          <div className="suggested-title">Suggested Prompts</div>
          <div className="suggested-prompts">
            {suggestedPrompts.map((p, idx) => (
              <button 
                key={idx} 
                className="suggested-btn"
                onClick={() => sendMessage(p)}
                disabled={loading || !ollamaOnline}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Message Input Box */}
      <div className="chat-input">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && sendMessage(input)}
          placeholder={ollamaOnline ? "Ask Buffy anything..." : "Ollama offline - startup Ollama to chat"}
          disabled={loading || !ollamaOnline}
        />
        <button 
          onClick={() => sendMessage(input)} 
          disabled={loading || !input.trim() || !ollamaOnline}
        >
          <i className="fas fa-paper-plane"></i>
        </button>
      </div>
    </div>
  );
}

// Custom Markdown Component
function Markdown({ text }) {
  if (!text) return null;

  // Split by code blocks first
  const parts = text.split(/(```[\s\S]*?```)/g);

  return parts.map((part, index) => {
    if (part.startsWith('```') && part.endsWith('```')) {
      const match = part.match(/```(\w+)?\n([\s\S]*?)```/);
      const language = match ? match[1] : '';
      const code = match ? match[2] : part.slice(3, -3);
      return (
        <pre key={index} className="code-block">
          {language && <div className="code-lang">{language}</div>}
          <code>{code}</code>
        </pre>
      );
    }

    const lines = part.split('\n');
    return lines.map((line, lineIdx) => {
      // Subheadings
      if (line.startsWith('### ')) {
        return <h4 key={`${index}-${lineIdx}`}>{parseInlineElements(line.slice(4))}</h4>;
      }
      if (line.startsWith('## ')) {
        return <h3 key={`${index}-${lineIdx}`}>{parseInlineElements(line.slice(3))}</h3>;
      }
      if (line.startsWith('# ')) {
        return <h2 key={`${index}-${lineIdx}`}>{parseInlineElements(line.slice(2))}</h2>;
      }

      // Lists
      if (line.startsWith('- ') || line.startsWith('* ')) {
        return (
          <li key={`${index}-${lineIdx}`} className="list-item">
            {parseInlineElements(line.slice(2))}
          </li>
        );
      }

      // Paragraph lines
      return (
        <p key={`${index}-${lineIdx}`} className="text-line">
          {parseInlineElements(line)}
        </p>
      );
    });
  });
}

function parseInlineElements(text) {
  if (!text) return '';
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, i) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return <strong key={i}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return <code key={i} className="inline-code">{token.slice(1, -1)}</code>;
    }
    return token;
  });
}
