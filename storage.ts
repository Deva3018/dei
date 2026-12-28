import { AppState } from '../types';

const STORAGE_KEY = 'strike_replay_state_v1';

export const DEFAULT_STATE: AppState = {
  startingBalance: 100000,
  positions: [],
  closedTrades: [],
  journal: [
    {
      id: 'welcome-note',
      title: 'Welcome to Strike Replay',
      body: 'Use the built-in NIFTY 50 replay dataset or upload your own OHLCV CSV file to practice execution and track P&L.',
      mood: 'Focused',
      createdAt: Date.now()
    }
  ],
  strategies: [
    {
      id: 'orb-1',
      name: 'Opening Range Breakout (ORB)',
      description: 'Trade the breakout of the first 15-minute high/low with momentum confirmation.',
      entryConditions: '5m candle closes outside the opening range with above-average volume.',
      exitConditions: 'Fixed 1:2 Risk-to-Reward or trailing stop below prior swing.',
      riskNotes: 'Max 1% account risk per simulated trade. Avoid choppy mid-day ranges.',
      updatedAt: Date.now()
    }
  ],
  settings: {
    theme: 'dark',
    defaultTimeframe: '1m',
    defaultSpeed: 1,
    showVolume: true,
    showGrid: true,
    instrument: 'NIFTY 50'
  }
};

export function loadState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;

    return {
      startingBalance:
        typeof parsed.startingBalance === 'number' && Number.isFinite(parsed.startingBalance) && parsed.startingBalance > 0
          ? parsed.startingBalance
          : DEFAULT_STATE.startingBalance,
      positions: Array.isArray(parsed.positions) ? parsed.positions : [],
      closedTrades: Array.isArray(parsed.closedTrades) ? parsed.closedTrades : [],
      journal: Array.isArray(parsed.journal) ? parsed.journal : DEFAULT_STATE.journal,
      strategies: Array.isArray(parsed.strategies) ? parsed.strategies : DEFAULT_STATE.strategies,
      settings: {
        ...DEFAULT_STATE.settings,
        ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {})
      }
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or storage errors safely
  }
}
