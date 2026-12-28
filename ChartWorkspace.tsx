import React, { useEffect, useRef, useState } from 'react';
import {
  createChart,
  IChartApi,
  ISeriesApi,
  UTCTimestamp,
  ColorType,
  CrosshairMode
} from 'lightweight-charts';
import { Maximize2, Minimize2, ArrowRightToLine, Scan } from 'lucide-react';
import { Candle, ChartType } from '../types';

interface ChartWorkspaceProps {
  candles: Candle[];
  chartType: ChartType;
  showVolume: boolean;
  showGrid: boolean;
  instrument: string;
}

export const ChartWorkspace: React.FC<ChartWorkspaceProps> = ({
  candles,
  chartType,
  showVolume,
  showGrid,
  instrument
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<any> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const [chartError, setChartError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<Candle | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const latest = candles[candles.length - 1] ?? null;
  const active = hovered ?? latest;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let chart: IChartApi | null = null;
    try {
      chart = createChart(el, {
        width: el.clientWidth || 640,
        height: el.clientHeight || 420,
        layout: {
          background: { type: ColorType.Solid, color: '#0b1020' },
          textColor: '#94a3b8'
        },
        grid: {
          vertLines: { color: showGrid ? '#1e293b' : 'transparent' },
          horzLines: { color: showGrid ? '#1e293b' : 'transparent' }
        },
        crosshair: {
          mode: CrosshairMode.Normal
        },
        rightPriceScale: {
          borderColor: '#1e293b',
          autoScale: true
        },
        timeScale: {
          borderColor: '#1e293b',
          timeVisible: true,
          secondsVisible: false
        }
      });

      chartRef.current = chart;

      const common = {
        priceLineVisible: true,
        lastValueVisible: true
      };

      if (chartType === 'candlestick') {
        mainSeriesRef.current = chart.addCandlestickSeries({
          ...common,
          upColor: '#10b981',
          downColor: '#ef4444',
          borderUpColor: '#10b981',
          borderDownColor: '#ef4444',
          wickUpColor: '#10b981',
          wickDownColor: '#ef4444'
        });
      } else if (chartType === 'bar') {
        mainSeriesRef.current = chart.addBarSeries({
          ...common,
          upColor: '#10b981',
          downColor: '#ef4444'
        });
      } else if (chartType === 'line') {
        mainSeriesRef.current = chart.addLineSeries({
          ...common,
          color: '#8b5cf6',
          lineWidth: 2
        });
      } else {
        mainSeriesRef.current = chart.addAreaSeries({
          ...common,
          lineColor: '#8b5cf6',
          topColor: 'rgba(139, 92, 246, 0.35)',
          bottomColor: 'rgba(139, 92, 246, 0.02)',
          lineWidth: 2
        });
      }

      if (showVolume) {
        volumeSeriesRef.current = chart.addHistogramSeries({
          priceFormat: { type: 'volume' },
          priceScaleId: ''
        });
        chart.priceScale('').applyOptions({
          scaleMargins: { top: 0.82, bottom: 0 }
        });
      } else {
        volumeSeriesRef.current = null;
      }

      chart.subscribeCrosshairMove((param) => {
        if (!param.time || !mainSeriesRef.current) {
          setHovered(null);
          return;
        }
        const t = Number(param.time);
        const found = candles.find((c) => c.time === t);
        if (found) setHovered(found);
      });

      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0 && chartRef.current) {
            chartRef.current.applyOptions({ width, height });
          }
        }
      });
      observer.observe(el);
      setChartError(null);

      return () => {
        observer.disconnect();
        if (chart) chart.remove();
        chartRef.current = null;
        mainSeriesRef.current = null;
        volumeSeriesRef.current = null;
      };
    } catch (err: any) {
      setChartError(err?.message || 'Failed to initialize chart.');
    }
  }, [chartType, showVolume, showGrid]);

  useEffect(() => {
    if (!mainSeriesRef.current) return;
    try {
      if (chartType === 'candlestick' || chartType === 'bar') {
        mainSeriesRef.current.setData(
          candles.map((c) => ({
            time: c.time as UTCTimestamp,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close
          }))
        );
      } else {
        mainSeriesRef.current.setData(
          candles.map((c) => ({
            time: c.time as UTCTimestamp,
            value: c.close
          }))
        );
      }

      if (volumeSeriesRef.current) {
        volumeSeriesRef.current.setData(
          candles.map((c) => ({
            time: c.time as UTCTimestamp,
            value: c.volume,
            color: c.close >= c.open ? 'rgba(16,185,129,0.28)' : 'rgba(239,68,68,0.28)'
          }))
        );
      }
    } catch (err: any) {
      setChartError(err?.message || 'Unable to render candle series.');
    }
  }, [candles, chartType]);

  const handleFit = () => chartRef.current?.timeScale().fitContent();
  const handleLatest = () => chartRef.current?.timeScale().scrollToRealTime();
  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await wrapperRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen may be blocked by browser
    }
  };

  if (chartError) {
    return (
      <div className="chart-error-box">
        <h3>Chart Initialization Error</h3>
        <p>{chartError}</p>
        <button className="btn-secondary" onClick={() => setChartError(null)}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="chart-wrapper">
      <div className="chart-hud">
        <div className="ohlc-strip">
          <strong className="symbol-pill">{instrument}</strong>
          {active && (
            <>
              <span>O: <b>{active.open.toFixed(2)}</b></span>
              <span>H: <b>{active.high.toFixed(2)}</b></span>
              <span>L: <b>{active.low.toFixed(2)}</b></span>
              <span className={active.close >= active.open ? 'text-green' : 'text-red'}>
                C: <b>{active.close.toFixed(2)}</b>
              </span>
              <span className="muted-ts">{new Date(active.time * 1000).toLocaleString()}</span>
            </>
          )}
        </div>
        <div className="chart-actions">
          <button className="icon-btn" title="Fit Content" onClick={handleFit}>
            <Scan size={15} />
          </button>
          <button className="icon-btn" title="Latest Candle" onClick={handleLatest}>
            <ArrowRightToLine size={15} />
          </button>
          <button className="icon-btn" title="Fullscreen" onClick={toggleFullscreen}>
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>
      <div ref={containerRef} className="chart-canvas" />
    </div>
  );
};
