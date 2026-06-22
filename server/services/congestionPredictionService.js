const config = require('../config/config');

class CongestionPredictionService {
  constructor(heatmapService) {
    this.heatmapService = heatmapService;
    this.gridSize = config.heatmap?.gridSize || 40;
    this.historyWindow = config.congestion?.historyWindow || 300000;
    this.predictionHorizon = config.congestion?.predictionHorizon || 600000;
    this.timeStep = config.congestion?.timeStep || 60000;
    this.congestionThreshold = config.congestion?.threshold || 0.8;
    this.minHistoryPoints = config.congestion?.minHistoryPoints || 5;
    
    this.gridTimeSeries = new Map();
    this.lastUpdate = 0;
  }
  
  update(locations, timestamp) {
    const now = timestamp || Date.now();
    const timeKey = this._getTimeKey(now);
    
    const currentGrid = this._aggregateToGrid(locations);
    
    for (const [cellKey, count] of currentGrid) {
      if (!this.gridTimeSeries.has(cellKey)) {
        this.gridTimeSeries.set(cellKey, []);
      }
      
      const series = this.gridTimeSeries.get(cellKey);
      const lastEntry = series[series.length - 1];
      
      if (lastEntry && lastEntry.timeKey === timeKey) {
        lastEntry.count = Math.max(lastEntry.count, count);
        lastEntry.timestamp = now;
      } else {
        series.push({
          timeKey,
          timestamp: now,
          count
        });
      }
    }
    
    this._cleanOldData(now);
    this.lastUpdate = now;
  }
  
  predict() {
    const now = Date.now();
    const predictions = [];
    const allTimeSeries = this._getAllNormalizedSeries();
    
    if (allTimeSeries.length === 0) {
      return { predictions: [], congestedAreas: [] };
    }
    
    const globalMax = this._getGlobalMaxDensity();
    const numSteps = Math.ceil(this.predictionHorizon / this.timeStep);
    
    for (const { cellKey, series } of allTimeSeries) {
      if (series.length < this.minHistoryPoints) continue;
      
      const prediction = this._predictSeries(series, numSteps);
      const [gx, gy] = cellKey.split(',').map(Number);
      const centerX = gx * this.gridSize + this.gridSize / 2;
      const centerY = gy * this.gridSize + this.gridSize / 2;
      
      const maxPredicted = Math.max(...prediction.values);
      const normalizedMax = globalMax > 0 ? maxPredicted / globalMax : 0;
      const currentValue = series[series.length - 1].count;
      const normalizedCurrent = globalMax > 0 ? currentValue / globalMax : 0;
      
      const isCongested = normalizedMax >= this.congestionThreshold;
      const willBeCongested = normalizedMax >= this.congestionThreshold && normalizedCurrent < this.congestionThreshold;
      const isIncreasing = prediction.trend > 0.1;
      
      const level = this._getCongestionLevel(normalizedMax);
      
      predictions.push({
        x: centerX,
        y: centerY,
        cellKey,
        currentDensity: currentValue,
        currentNormalized: normalizedCurrent,
        predictedDensity: maxPredicted,
        predictedNormalized: normalizedMax,
        trend: prediction.trend,
        isCongested,
        willBeCongested,
        isIncreasing,
        level,
        predictedValues: prediction.values,
        predictionTime: now,
        predictionHorizon: this.predictionHorizon
      });
    }
    
    predictions.sort((a, b) => b.predictedNormalized - a.predictedNormalized);
    
    const congestedAreas = predictions.filter(p => p.willBeCongested || p.isCongested);
    
    return {
      predictions: predictions.slice(0, 50),
      congestedAreas: congestedAreas.slice(0, 20)
    };
  }
  
  _predictSeries(series, numSteps) {
    const values = series.map(s => s.count);
    const n = values.length;
    
    const weights = [];
    for (let i = 0; i < n; i++) {
      weights.push(Math.pow(0.9, n - 1 - i));
    }
    const weightSum = weights.reduce((a, b) => a + b, 0);
    
    let weightedSum = 0;
    for (let i = 0; i < n; i++) {
      weightedSum += values[i] * weights[i];
    }
    const weightedMean = weightedSum / weightSum;
    
    let trendSum = 0;
    let trendWeightSum = 0;
    for (let i = 1; i < n; i++) {
      const diff = values[i] - values[i - 1];
      const w = weights[i];
      trendSum += diff * w;
      trendWeightSum += w;
    }
    const trend = trendWeightSum > 0 ? trendSum / trendWeightSum : 0;
    
    const predicted = [];
    for (let i = 0; i < numSteps; i++) {
      const decayFactor = Math.pow(0.95, i);
      const value = Math.max(0, weightedMean + trend * (i + 1) * decayFactor);
      predicted.push(value);
    }
    
    return {
      values: predicted,
      trend,
      baseline: weightedMean
    };
  }
  
  _aggregateToGrid(locations) {
    const grid = new Map();
    
    for (const loc of locations) {
      const gx = Math.floor(loc.x / this.gridSize);
      const gy = Math.floor(loc.y / this.gridSize);
      const cellKey = `${gx},${gy}`;
      
      const current = grid.get(cellKey) || 0;
      grid.set(cellKey, current + 1);
    }
    
    return grid;
  }
  
  _getTimeKey(timestamp) {
    return Math.floor(timestamp / this.timeStep);
  }
  
  _cleanOldData(now) {
    const cutoffTime = now - this.historyWindow;
    
    for (const [cellKey, series] of this.gridTimeSeries) {
      while (series.length > 0 && series[0].timestamp < cutoffTime) {
        series.shift();
      }
      
      if (series.length === 0) {
        this.gridTimeSeries.delete(cellKey);
      }
    }
  }
  
  _getAllNormalizedSeries() {
    const result = [];
    for (const [cellKey, series] of this.gridTimeSeries) {
      if (series.length >= this.minHistoryPoints) {
        result.push({ cellKey, series });
      }
    }
    return result;
  }
  
  _getGlobalMaxDensity() {
    let max = 0;
    for (const [cellKey, series] of this.gridTimeSeries) {
      for (const point of series) {
        max = Math.max(max, point.count);
      }
    }
    return max;
  }
  
  _getCongestionLevel(normalizedValue) {
    if (normalizedValue >= 0.9) return 'severe';
    if (normalizedValue >= 0.75) return 'high';
    if (normalizedValue >= 0.6) return 'medium';
    if (normalizedValue >= 0.4) return 'low';
    return 'normal';
  }
  
  getPredictionStats() {
    const { predictions, congestedAreas } = this.predict();
    return {
      totalCells: this.gridTimeSeries.size,
      predictedCells: predictions.length,
      congestedCells: congestedAreas.filter(a => a.isCongested).length,
      warningCells: congestedAreas.filter(a => a.willBeCongested).length,
      lastUpdate: this.lastUpdate
    };
  }
}

module.exports = CongestionPredictionService;
