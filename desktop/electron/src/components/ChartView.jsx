import React, { useState, useRef, useEffect } from 'react';
import { API } from '../api';

export default function ChartView() {
  const [symbol, setSymbol] = useState('BTCUSDm');
  const [timeframe, setTimeframe] = useState('H1');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef(null);

  const timeframes = ['M15', 'M30', 'H1', 'H4', 'D1', 'W1'];

  const fetchData = async () => {
    setLoading(true);
    try {
      const result = await API(`/api/chart/${symbol}?timeframe=${timeframe}&bars=200`);
      setData(result);
    } catch (e) {
      setData(null);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [symbol, timeframe]);
  useEffect(() => { if (data) drawChart(); }, [data]);

  const drawChart = () => {
    if (!data || !canvasRef.current) return;
    const bars = data.data || data;
    if (!Array.isArray(bars) || bars.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const pad = { top: 30, right: 20, bottom: 30, left: 60 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;

    ctx.clearRect(0, 0, width, height);

    const prices = bars.map(d => d.close);
    const high = Math.max(...bars.map(d => d.high));
    const low = Math.min(...bars.map(d => d.low));
    const range = high - low || 1;
    const maxVol = Math.max(...bars.map(d => d.tick_volume || d.volume || 1));

    const volHeight = 40;
    const chartHAdj = chartH - volHeight;

    const toX = (i) => pad.left + (i / (bars.length - 1)) * chartW;
    const toY = (p) => pad.top + chartHAdj - ((p - low) / range) * chartHAdj;
    const toVolY = () => pad.top + chartHAdj + 10;

    // Grid
    ctx.strokeStyle = '#2a2f4a';
    ctx.lineWidth = 0.5;
    for (let i = 0; i < 5; i++) {
      const y = pad.top + (chartHAdj / 5) * i;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(width - pad.right, y); ctx.stroke();
    }

    // Candlesticks
    const candleWidth = Math.max(2, chartW / bars.length - 1);
    bars.forEach((d, i) => {
      const x = toX(i);
      const isGreen = d.close >= d.open;
      ctx.fillStyle = isGreen ? '#00c897' : '#ff4757';
      ctx.strokeStyle = isGreen ? '#00c897' : '#ff4757';
      ctx.lineWidth = 1;

      ctx.beginPath();
      ctx.moveTo(x, toY(d.high));
      ctx.lineTo(x, toY(d.low));
      ctx.stroke();

      const bodyTop = toY(Math.max(d.open, d.close));
      const bodyBottom = toY(Math.min(d.open, d.close));
      const bodyH = Math.max(1, bodyBottom - bodyTop);
      ctx.fillRect(x - candleWidth / 2, bodyTop, candleWidth, bodyH);

      // Volume bar
      const vol = d.tick_volume || d.volume || 0;
      const volBarH = (vol / maxVol) * (volHeight - 10);
      ctx.fillStyle = isGreen ? 'rgba(0,200,151,0.3)' : 'rgba(255,71,87,0.3)';
      ctx.fillRect(x - candleWidth / 2, toVolY() + (volHeight - 10 - volBarH), candleWidth, volBarH);
    });

    // SMA lines from the response (server-calculated)
    if (Array.isArray(data.sma20) && data.sma20.length > 0) {
      drawLine(ctx, data.sma20, toX, toY, '#60a5fa', 1.5);
    }
    if (Array.isArray(data.sma50) && data.sma50.length > 0) {
      drawLine(ctx, data.sma50, toX, toY, '#f59e0b', 1.5);
    }

    // Price labels
    ctx.fillStyle = '#8b8fa3';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i < 5; i++) {
      const price = low + (range / 5) * (5 - i);
      const y = pad.top + (chartHAdj / 5) * i;
      ctx.fillText(`$${price.toFixed(0)}`, pad.left - 5, y + 4);
    }

    // Labels
    ctx.fillStyle = '#8b8fa3';
    ctx.textAlign = 'left';
    ctx.fillText(`${symbol} (${timeframe})`, pad.left, 15);
    ctx.fillText(`H: $${high.toFixed(0)}  L: $${low.toFixed(0)}`, pad.left, 15 + chartHAdj + pad.bottom + volHeight);

    if (Array.isArray(data.sma20) && data.sma20.length > 0) {
      ctx.fillStyle = '#60a5fa'; ctx.fillText('SMA 20', width - pad.right - 120, 15);
    }
    if (Array.isArray(data.sma50) && data.sma50.length > 0) {
      ctx.fillStyle = '#f59e0b'; ctx.fillText('SMA 50', width - pad.right - 50, 15);
    }
  };

  const drawLine = (ctx, values, toX, toY, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    const bars = data.data || data;
    const offset = bars.length - values.length;
    values.forEach((v, i) => {
      const x = toX(i + offset);
      const y = toY(v);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  return (
    <div className="chart-view">
      <div className="panel-header">
        <h2><i className="fas fa-chart-bar"></i> Chart</h2>
        <div className="chart-controls">
          <input
            value={symbol}
            onChange={e => setSymbol(e.target.value.toUpperCase())}
            className="chart-input"
            placeholder="Symbol"
          />
          <select value={timeframe} onChange={e => setTimeframe(e.target.value)} className="chart-select">
            {timeframes.map(tf => <option key={tf} value={tf}>{tf}</option>)}
          </select>
          <button className="btn-primary" onClick={fetchData} disabled={loading}>
            <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-sync'}`}></i>
          </button>
        </div>
      </div>
      <div className="chart-container">
        {loading && <div className="loading-overlay"><i className="fas fa-spinner fa-spin"></i> Loading...</div>}
        <canvas
          ref={canvasRef}
          width={900}
          height={400}
          style={{ width: '100%', height: '400px' }}
        />
      </div>
    </div>
  );
}
