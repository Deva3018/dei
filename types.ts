export type Timeframe = '1m' | '2m' | '3m' | '5m';
export type ChartType = 'candlestick' | 'line' | 'area' | 'bar';
export type PageId = 'chart' | 'positions' | 'journal' | 'strategy' | 'settings' | 'about';
export type OrderSide = 'BUY' | 'SELL';

export interface Candle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Position {
  id: string;
  instrument: string;
  side: OrderSide;
  qty: number;
  entryPrice: number;
  stopLoss: number | null;
  target: number | null;
  openedAt: number;
}

export interface ClosedTrade {
  id: string;
  instrument: string;
  side: OrderSide;
  qty: number;
  entryPrice: number;
  exitPrice: number;
  realizedPnl: number;
  openedAt: number;
  closedAt: number;
  reason: string;
}

export interface JournalNote {
  id: string;
  title: string;
  body: string;
  mood: 'Focused' | 'Cautious' | 'Confident' | 'Tilt';
  createdAt: number;
}

export interface StrategyNote {
  id: string;
  name: string;
  description: string;
  entryConditions: string;
  exitConditions: string;
  riskNotes: string;
  updatedAt: number;
}

export interface AppSettings {
  theme: 'dark' | 'midnight';
  defaultTimeframe: Timeframe;
  defaultSpeed: number;
  showVolume: boolean;
  showGrid: boolean;
  instrument: string;
}

export interface AppState {
  startingBalance: number;
  positions: Position[];
  closedTrades: ClosedTrade[];
  journal: JournalNote[];
  strategies: StrategyNote[];
  settings: AppSettings;
}
