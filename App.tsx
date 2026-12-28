import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Compass,
  Download,
  FastForward,
  Info,
  Layers,
  Pause,
  Pencil,
  Play,
  Rewind,
  Settings as SettingsIcon,
  SkipBack,
  SkipForward,
  TrendingUp,
  Upload,
  X
} from 'lucide-react';
import {
  AppState,
  Candle,
  ChartType,
  ClosedTrade,
  JournalNote,
  OrderSide,
  PageId,
  Position,
  StrategyNote,
  Timeframe
} from './types';
import { loadState, saveState } from './utils/storage';
import { aggregateTimeframe, exportTradesCsv, generateSampleCandles, parseCsvCandles } from './utils/data';
import { ChartWorkspace } from './components/ChartWorkspace';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [page, setPage] = useState<PageId>('chart');

  const [rawCandles, setRawCandles] = useState<Candle[]>(() => generateSampleCandles(360));
  const [timeframe, setTimeframe] = useState<Timeframe>(state.settings.defaultTimeframe);
  const [chartType, setChartType] = useState<ChartType>('candlestick');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [replayIndex, setReplayIndex] = useState<number>(120);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(state.settings.defaultSpeed);

  const [balanceModalOpen, setBalanceModalOpen] = useState(false);
  const [balanceInput, setBalanceInput] = useState(String(state.startingBalance));

  const [tradeDrawerOpen, setTradeDrawerOpen] = useState(false);
  const [orderSide, setOrderSide] = useState<OrderSide>('BUY');
  const [orderQty, setOrderQty] = useState('50');
  const [orderSL, setOrderSL] = useState('');
  const [orderTP, setOrderTP] = useState('');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteMood, setNoteMood] = useState<JournalNote['mood']>('Focused');

  const [stratName, setStratName] = useState('');
  const [stratDesc, setStratDesc] = useState('');
  const [stratEntry, setStratEntry] = useState('');
  const [stratExit, setStratExit] = useState('');
  const [stratRisk, setStratRisk] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveState(state);
  }, [state]);

  const seriesCandles = useMemo(
    () => aggregateTimeframe(rawCandles, timeframe),
    [rawCandles, timeframe]
  );

  const safeIndex = Math.min(Math.max(1, replayIndex), Math.max(1, seriesCandles.length - 1));
  const visibleCandles = useMemo(
    () => seriesCandles.slice(0, safeIndex + 1),
    [seriesCandles, safeIndex]
  );

  const currentPrice = visibleCandles[visibleCandles.length - 1]?.close ?? 0;

  useEffect(() => {
    if (!isPlaying) return;
    if (safeIndex >= seriesCandles.length - 1) {
      setIsPlaying(false);
      return;
    }
    const interval = Math.max(120, Math.round(1000 / speed));
    const timer = window.setInterval(() => {
      setReplayIndex((prev) => {
        if (prev >= seriesCandles.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, interval);
    return () => window.clearInterval(timer);
  }, [isPlaying, speed, safeIndex, seriesCandles.length]);

  // Auto-check stop-loss / target during replay
  useEffect(() => {
    if (state.positions.length === 0 || currentPrice <= 0) return;
    const triggered: { pos: Position; reason: string; price: number }[] = [];
    for (const pos of state.positions) {
      if (pos.side === 'BUY') {
        if (pos.stopLoss !== null && currentPrice <= pos.stopLoss) {
          triggered.push({ pos, reason: 'Stop Loss', price: currentPrice });
        } else if (pos.target !== null && currentPrice >= pos.target) {
          triggered.push({ pos, reason: 'Target Hit', price: currentPrice });
        }
      } else {
        if (pos.stopLoss !== null && currentPrice >= pos.stopLoss) {
          triggered.push({ pos, reason: 'Stop Loss', price: currentPrice });
        } else if (pos.target !== null && currentPrice <= pos.target) {
          triggered.push({ pos, reason: 'Target Hit', price: currentPrice });
        }
      }
    }
    if (triggered.length > 0) {
      const ids = new Set(triggered.map((t) => t.pos.id));
      const newClosed: ClosedTrade[] = triggered.map(({ pos, reason, price }) => {
        const diff = pos.side === 'BUY' ? price - pos.entryPrice : pos.entryPrice - price;
        return {
          id: `${pos.id}-closed`,
          instrument: pos.instrument,
          side: pos.side,
          qty: pos.qty,
          entryPrice: pos.entryPrice,
          exitPrice: price,
          realizedPnl: diff * pos.qty,
          openedAt: pos.openedAt,
          closedAt: Date.now(),
          reason
        };
      });
      setState((prev) => ({
        ...prev,
        positions: prev.positions.filter((p) => !ids.has(p.id)),
        closedTrades: [...newClosed, ...prev.closedTrades]
      }));
    }
  }, [currentPrice]);

  // P&L calculations
  const realizedPnl = useMemo(
    () => state.closedTrades.reduce((sum, t) => sum + t.realizedPnl, 0),
    [state.closedTrades]
  );

  const unrealizedPnl = useMemo(() => {
    return state.positions.reduce((sum, p) => {
      const diff = p.side === 'BUY' ? currentPrice - p.entryPrice : p.entryPrice - currentPrice;
      return sum + diff * p.qty;
    }, 0);
  }, [state.positions, currentPrice]);

  const totalPnl = realizedPnl + unrealizedPnl;
  const currentEquity = state.startingBalance + totalPnl;
  const deviation = currentEquity - state.startingBalance;
  const deviationPct = state.startingBalance > 0 ? (deviation / state.startingBalance) * 100 : 0;

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = parseCsvCandles(String(reader.result || ''));
      if (result.error) {
        setUploadError(result.error);
      } else {
        setUploadError(null);
        setIsPlaying(false);
        setRawCandles(result.candles);
        setReplayIndex(Math.min(50, Math.max(1, result.candles.length - 1)));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveBalance = () => {
    const val = Number(balanceInput);
    if (!Number.isFinite(val) || val <= 0) return;
    setState((prev) => ({ ...prev, startingBalance: val }));
    setBalanceModalOpen(false);
  };

  const handlePlaceOrder = () => {
    const qty = Number(orderQty);
    if (!Number.isFinite(qty) || qty <= 0 || currentPrice <= 0) return;
    const pos: Position = {
      id: `pos-${Date.now()}`,
      instrument: state.settings.instrument,
      side: orderSide,
      qty,
      entryPrice: currentPrice,
      stopLoss: orderSL.trim() ? Number(orderSL) : null,
      target: orderTP.trim() ? Number(orderTP) : null,
      openedAt: Date.now()
    };
    setState((prev) => ({ ...prev, positions: [pos, ...prev.positions] }));
    setOrderSL('');
    setOrderTP('');
    setTradeDrawerOpen(false);
  };

  const handleClosePosition = (pos: Position) => {
    const diff = pos.side === 'BUY' ? currentPrice - pos.entryPrice : pos.entryPrice - currentPrice;
    const closed: ClosedTrade = {
      id: `tr-${Date.now()}`,
      instrument: pos.instrument,
      side: pos.side,
      qty: pos.qty,
      entryPrice: pos.entryPrice,
      exitPrice: currentPrice,
      realizedPnl: diff * pos.qty,
      openedAt: pos.openedAt,
      closedAt: Date.now(),
      reason: 'Manual Close'
    };
    setState((prev) => ({
      ...prev,
      positions: prev.positions.filter((p) => p.id !== pos.id),
      closedTrades: [closed, ...prev.closedTrades]
    }));
  };

  const handleAddJournal = () => {
    if (!noteTitle.trim() && !noteBody.trim()) return;
    const note: JournalNote = {
      id: `note-${Date.now()}`,
      title: noteTitle.trim() || 'Untitled Observation',
      body: noteBody.trim(),
      mood: noteMood,
      createdAt: Date.now()
    };
    setState((prev) => ({ ...prev, journal: [note, ...prev.journal] }));
    setNoteTitle('');
    setNoteBody('');
  };

  const handleAddStrategy = () => {
    if (!stratName.trim()) return;
    const s: StrategyNote = {
      id: `strat-${Date.now()}`,
      name: stratName.trim(),
      description: stratDesc.trim(),
      entryConditions: stratEntry.trim(),
      exitConditions: stratExit.trim(),
      riskNotes: stratRisk.trim(),
      updatedAt: Date.now()
    };
    setState((prev) => ({ ...prev, strategies: [s, ...prev.strategies] }));
    setStratName('');
    setStratDesc('');
    setStratEntry('');
    setStratExit('');
    setStratRisk('');
  };

  const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const navItems: { id: PageId; label: string; icon: React.ReactNode }[] = [
    { id: 'chart', label: 'Replay', icon: <Activity size={18} /> },
    { id: 'positions', label: 'Positions', icon: <Layers size={18} /> },
    { id: 'journal', label: 'Journal', icon: <BookOpen size={18} /> },
    { id: 'strategy', label: 'Strategy', icon: <Compass size={18} /> },
    { id: 'settings', label: 'Settings', icon: <SettingsIcon size={18} /> },
    { id: 'about', label: 'About', icon: <Info size={18} /> }
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <TrendingUp size={22} className="accent-purple" />
          <span className="brand-text">Strike Replay</span>
        </div>
        <nav className="nav-list">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-btn ${page === item.id ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="balance-group">
            <div className="metric-block">
              <span className="metric-label">Total Balance</span>
              <div className="balance-row">
                <span className="metric-value">₹{fmt(currentEquity)}</span>
                <button
                  className="icon-btn"
                  title="Edit starting balance"
                  onClick={() => {
                    setBalanceInput(String(state.startingBalance));
                    setBalanceModalOpen(true);
                  }}
                >
                  <Pencil size={14} />
                </button>
              </div>
            </div>
            <div className="metric-block">
              <span className="metric-label">Realized P&amp;L</span>
              <span className={`metric-sub ${realizedPnl >= 0 ? 'text-green' : 'text-red'}`}>
                {realizedPnl >= 0 ? '+' : ''}₹{fmt(realizedPnl)}
              </span>
            </div>
            <div className="metric-block">
              <span className="metric-label">Unrealized P&amp;L</span>
              <span className={`metric-sub ${unrealizedPnl >= 0 ? 'text-green' : 'text-red'}`}>
                {unrealizedPnl >= 0 ? '+' : ''}₹{fmt(unrealizedPnl)}
              </span>
            </div>
            <div className="metric-block">
              <span className="metric-label">Deviation</span>
              <span className={`metric-sub ${deviation >= 0 ? 'text-green' : 'text-red'}`}>
                {deviation >= 0 ? '+' : ''}{deviationPct.toFixed(2)}%
              </span>
            </div>
          </div>

          <div className="topbar-actions">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              style={{ display: 'none' }}
              onChange={handleCsvUpload}
            />
            <button className="btn-secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} /> Upload CSV
            </button>
          </div>
        </header>

        {uploadError && (
          <div className="banner-error">
            <span>{uploadError}</span>
            <button className="icon-btn" onClick={() => setUploadError(null)}>
              <X size={14} />
            </button>
          </div>
        )}

        <main className="content-area">
          {page === 'chart' && (
            <div className="chart-page">
              <div className="chart-toolbar">
                <div className="btn-group">
                  {(['1m', '2m', '3m', '5m'] as Timeframe[]).map((tf) => (
                    <button
                      key={tf}
                      className={`chip ${timeframe === tf ? 'active' : ''}`}
                      onClick={() => setTimeframe(tf)}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
                <div className="btn-group">
                  {(['candlestick', 'line', 'area', 'bar'] as ChartType[]).map((ct) => (
                    <button
                      key={ct}
                      className={`chip ${chartType === ct ? 'active' : ''}`}
                      onClick={() => setChartType(ct)}
                    >
                      {ct}
                    </button>
                  ))}
                </div>
              </div>

              <div className="chart-stage">
                <ChartWorkspace
                  candles={visibleCandles}
                  chartType={chartType}
                  showVolume={state.settings.showVolume}
                  showGrid={state.settings.showGrid}
                  instrument={state.settings.instrument}
                />
              </div>

              <div className="replay-bar">
                <div className="replay-controls">
                  <button className="icon-btn" title="First Candle" onClick={() => { setIsPlaying(false); setReplayIndex(1); }}>
                    <SkipBack size={16} />
                  </button>
                  <button className="icon-btn" title="Previous Candle" onClick={() => { setIsPlaying(false); setReplayIndex((i) => Math.max(1, i - 1)); }}>
                    <Rewind size={16} />
                  </button>
                  <button
                    className="btn-play"
                    onClick={() => setIsPlaying((p) => !p)}
                  >
                    {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button className="icon-btn" title="Next Candle" onClick={() => { setIsPlaying(false); setReplayIndex((i) => Math.min(seriesCandles.length - 1, i + 1)); }}>
                    <FastForward size={16} />
                  </button>
                  <button className="icon-btn" title="Latest Candle" onClick={() => { setIsPlaying(false); setReplayIndex(seriesCandles.length - 1); }}>
                    <SkipForward size={16} />
                  </button>
                  <select
                    className="select-input"
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                  >
                    <option value={0.5}>0.5x</option>
                    <option value={1}>1x</option>
                    <option value={2}>2x</option>
                    <option value={4}>4x</option>
                    <option value={8}>8x</option>
                  </select>
                  <span className="replay-pos">
                    {safeIndex + 1} / {seriesCandles.length}
                  </span>
                </div>

                <button className="btn-trade" onClick={() => setTradeDrawerOpen(true)}>
                  Trade
                </button>
              </div>
            </div>
          )}

          {page === 'positions' && (
            <div className="panel-page">
              <div className="section-card">
                <div className="section-head">
                  <h3>Open Positions ({state.positions.length})</h3>
                  <button className="btn-trade" onClick={() => setTradeDrawerOpen(true)}>New Order</button>
                </div>
                {state.positions.length === 0 ? (
                  <p className="empty-text">No open simulated positions.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Instrument</th>
                          <th>Side</th>
                          <th>Qty</th>
                          <th>Entry</th>
                          <th>Current</th>
                          <th>Unrealized P&amp;L</th>
                          <th>SL / Target</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {state.positions.map((p) => {
                          const pnl = (p.side === 'BUY' ? currentPrice - p.entryPrice : p.entryPrice - currentPrice) * p.qty;
                          return (
                            <tr key={p.id}>
                              <td>{p.instrument}</td>
                              <td className={p.side === 'BUY' ? 'text-green' : 'text-red'}>{p.side}</td>
                              <td>{p.qty}</td>
                              <td>{p.entryPrice.toFixed(2)}</td>
                              <td>{currentPrice.toFixed(2)}</td>
                              <td className={pnl >= 0 ? 'text-green' : 'text-red'}>
                                {pnl >= 0 ? '+' : ''}₹{fmt(pnl)}
                              </td>
                              <td>{p.stopLoss ?? '—'} / {p.target ?? '—'}</td>
                              <td>
                                <button className="btn-secondary" onClick={() => handleClosePosition(p)}>Close</button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="section-card">
                <div className="section-head">
                  <h3>Trade History ({state.closedTrades.length})</h3>
                  <button
                    className="btn-secondary"
                    disabled={state.closedTrades.length === 0}
                    onClick={() => exportTradesCsv(state.closedTrades)}
                  >
                    <Download size={14} /> Export CSV
                  </button>
                </div>
                {state.closedTrades.length === 0 ? (
                  <p className="empty-text">No closed trades yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Instrument</th>
                          <th>Side</th>
                          <th>Qty</th>
                          <th>Entry</th>
                          <th>Exit</th>
                          <th>Realized P&amp;L</th>
                          <th>Reason</th>
                          <th>Closed</th>
                        </tr>
                      </thead>
                      <tbody>
                        {state.closedTrades.map((t) => (
                          <tr key={t.id}>
                            <td>{t.instrument}</td>
                            <td className={t.side === 'BUY' ? 'text-green' : 'text-red'}>{t.side}</td>
                            <td>{t.qty}</td>
                            <td>{t.entryPrice.toFixed(2)}</td>
                            <td>{t.exitPrice.toFixed(2)}</td>
                            <td className={t.realizedPnl >= 0 ? 'text-green' : 'text-red'}>
                              {t.realizedPnl >= 0 ? '+' : ''}₹{fmt(t.realizedPnl)}
                            </td>
                            <td>{t.reason}</td>
                            <td>{new Date(t.closedAt).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {page === 'journal' && (
            <div className="panel-page">
              <div className="section-card">
                <h3>New Journal Note</h3>
                <div className="form-grid">
                  <input
                    className="text-input"
                    placeholder="Note title..."
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                  />
                  <select className="select-input" value={noteMood} onChange={(e) => setNoteMood(e.target.value as JournalNote['mood'])}>
                    <option value="Focused">Focused</option>
                    <option value="Confident">Confident</option>
                    <option value="Cautious">Cautious</option>
                    <option value="Tilt">Tilt</option>
                  </select>
                </div>
                <textarea
                  className="text-area"
                  rows={3}
                  placeholder="Write your market observations, execution review, or mistakes..."
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                />
                <button className="btn-primary" onClick={handleAddJournal}>Save Note</button>
              </div>

              <div className="note-list">
                {state.journal.map((n) => (
                  <div key={n.id} className="section-card">
                    <div className="section-head">
                      <strong>{n.title}</strong>
                      <span className="chip active">{n.mood}</span>
                    </div>
                    <p className="note-body">{n.body}</p>
                    <small className="muted-ts">{new Date(n.createdAt).toLocaleString()}</small>
                  </div>
                ))}
              </div>
            </div>
          )}

          {page === 'strategy' && (
            <div className="panel-page">
              <div className="section-card">
                <h3>Add Strategy Playbook</h3>
                <input className="text-input" placeholder="Strategy name" value={stratName} onChange={(e) => setStratName(e.target.value)} />
                <textarea className="text-area" rows={2} placeholder="Description" value={stratDesc} onChange={(e) => setStratDesc(e.target.value)} />
                <textarea className="text-area" rows={2} placeholder="Entry conditions" value={stratEntry} onChange={(e) => setStratEntry(e.target.value)} />
                <textarea className="text-area" rows={2} placeholder="Exit conditions" value={stratExit} onChange={(e) => setStratExit(e.target.value)} />
                <textarea className="text-area" rows={2} placeholder="Risk-management notes" value={stratRisk} onChange={(e) => setStratRisk(e.target.value)} />
                <button className="btn-primary" onClick={handleAddStrategy}>Save Strategy</button>
              </div>

              <div className="note-list">
                {state.strategies.map((s) => (
                  <div key={s.id} className="section-card">
                    <h4>{s.name}</h4>
                    <p className="note-body">{s.description}</p>
                    <p className="note-meta"><b>Entry:</b> {s.entryConditions}</p>
                    <p className="note-meta"><b>Exit:</b> {s.exitConditions}</p>
                    <p className="note-meta"><b>Risk:</b> {s.riskNotes}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {page === 'settings' && (
            <div className="panel-page">
              <div className="section-card">
                <h3>Workspace Settings</h3>
                <div className="settings-list">
                  <label className="setting-row">
                    <span>Instrument Symbol</span>
                    <input
                      className="text-input"
                      value={state.settings.instrument}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, instrument: e.target.value }
                        }))
                      }
                    />
                  </label>
                  <label className="setting-row">
                    <span>Default Timeframe</span>
                    <select
                      className="select-input"
                      value={state.settings.defaultTimeframe}
                      onChange={(e) => {
                        const tf = e.target.value as Timeframe;
                        setTimeframe(tf);
                        setState((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, defaultTimeframe: tf }
                        }));
                      }}
                    >
                      <option value="1m">1m</option>
                      <option value="2m">2m</option>
                      <option value="3m">3m</option>
                      <option value="5m">5m</option>
                    </select>
                  </label>
                  <label className="setting-row">
                    <span>Show Volume Histogram</span>
                    <input
                      type="checkbox"
                      checked={state.settings.showVolume}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, showVolume: e.target.checked }
                        }))
                      }
                    />
                  </label>
                  <label className="setting-row">
                    <span>Show Chart Grid</span>
                    <input
                      type="checkbox"
                      checked={state.settings.showGrid}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, showGrid: e.target.checked }
                        }))
                      }
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {page === 'about' && (
            <div className="panel-page">
              <div className="section-card">
                <h3>Strike Replay</h3>
                <p className="note-meta"><b>Version:</b> 1.0.0</p>
                <p className="note-body">
                  A browser-based index chart replay and paper-trading simulation platform built with React 18,
                  TypeScript, Vite, and Lightweight Charts. All trades, journal notes, strategies, and balances are
                  stored locally in your browser. No backend or broker connection is required.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Edit Balance Modal */}
      {balanceModalOpen && (
        <div className="modal-backdrop" onClick={() => setBalanceModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-head">
              <h3>Edit Starting Balance</h3>
              <button className="icon-btn" onClick={() => setBalanceModalOpen(false)}><X size={16} /></button>
            </div>
            <input
              type="number"
              className="text-input"
              value={balanceInput}
              onChange={(e) => setBalanceInput(e.target.value)}
            />
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setBalanceModalOpen(false)}>Cancel</button>
              <button className="btn-primary" onClick={handleSaveBalance}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-in Trade Drawer */}
      {tradeDrawerOpen && (
        <div className="drawer-backdrop" onClick={() => setTradeDrawerOpen(false)}>
          <div className="trade-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="section-head">
              <h3>Simulated Order</h3>
              <button className="icon-btn" onClick={() => setTradeDrawerOpen(false)}><X size={16} /></button>
            </div>
            <div className="side-toggle">
              <button
                className={`side-btn ${orderSide === 'BUY' ? 'buy-active' : ''}`}
                onClick={() => setOrderSide('BUY')}
              >
                BUY
              </button>
              <button
                className={`side-btn ${orderSide === 'SELL' ? 'sell-active' : ''}`}
                onClick={() => setOrderSide('SELL')}
              >
                SELL
              </button>
            </div>
            <div className="form-stack">
              <label>
                <span>Instrument</span>
                <input className="text-input" value={state.settings.instrument} readOnly />
              </label>
              <label>
                <span>Market Entry Price</span>
                <input className="text-input" value={currentPrice.toFixed(2)} readOnly />
              </label>
              <label>
                <span>Quantity</span>
                <input type="number" className="text-input" value={orderQty} onChange={(e) => setOrderQty(e.target.value)} />
              </label>
              <label>
                <span>Stop Loss (optional)</span>
                <input type="number" className="text-input" placeholder="e.g. 24200" value={orderSL} onChange={(e) => setOrderSL(e.target.value)} />
              </label>
              <label>
                <span>Target (optional)</span>
                <input type="number" className="text-input" placeholder="e.g. 24400" value={orderTP} onChange={(e) => setOrderTP(e.target.value)} />
              </label>
              <button className="btn-primary" onClick={handlePlaceOrder}>
                Confirm Paper {orderSide}
              </button>
              <small className="muted-ts">Simulation only. No real broker orders are placed.</small>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
