const config = require('../config/config');

class HeatmapService {
  constructor() {
    this.gridSize = config.heatmap?.gridSize || 40;
    this.historyWindow = config.heatmap?.historyWindow || 60000;
    this.maxGridPoints = config.heatmap?.maxGridPoints || 200;
    
    this.gridHistory = new Map();
    this.lastUpdate = 0;
    
    this.minValue = Infinity;
    this.maxValue = -Infinity;
  }
  
  update(locations) {
    const now = Date.now();
    const gridKey = this._getGridKey(now);
    
    const grid = this._aggregateToGrid(locations);
    
    this.gridHistory.set(gridKey, {
      timestamp: now,
      grid: grid
    });
    
    this._cleanOldData();
    this.lastUpdate = now;
    
    this._updateValueRange(grid);
    
    return grid;
  }
  
  getHeatmapData() {
    const allGrids = [];
    for (const [key, data] of this.gridHistory) {
      allGrids.push(data);
    }
    
    if (allGrids.length === 0) {
      return { points: [], minValue: 0, maxValue: 1 };
    }
    
    const aggregatedGrid = new Map();
    for (const data of allGrids) {
      for (const [cellKey, count] of data.grid) {
        const current = aggregatedGrid.get(cellKey) || 0;
        aggregatedGrid.set(cellKey, current + count);
      }
    }
    
    const points = [];
    const totalSeconds = Math.min(allGrids.length, this.historyWindow / 1000);
    
    for (const [cellKey, totalCount] of aggregatedGrid) {
      const [gx, gy] = cellKey.split(',').map(Number);
      const centerX = gx * this.gridSize + this.gridSize / 2;
      const centerY = gy * this.gridSize + this.gridSize / 2;
      
      const density = totalCount / totalSeconds;
      
      points.push([centerY, centerX, density]);
    }
    
    points.sort((a, b) => b[2] - a[2]);
    
    const topPoints = points.slice(0, this.maxGridPoints);
    
    let minVal = Infinity, maxVal = -Infinity;
    for (const p of topPoints) {
      minVal = Math.min(minVal, p[2]);
      maxVal = Math.max(maxVal, p[2]);
    }
    
    return {
      points: topPoints,
      minValue: minVal === Infinity ? 0 : minVal,
      maxValue: maxVal === -Infinity ? 1 : maxVal
    };
  }
  
  getGridDensity(x, y) {
    const gx = Math.floor(x / this.gridSize);
    const gy = Math.floor(y / this.gridSize);
    const cellKey = `${gx},${gy}`;
    
    let total = 0;
    for (const [key, data] of this.gridHistory) {
      total += data.grid.get(cellKey) || 0;
    }
    
    return total;
  }
  
  getHotspots(threshold = 0.7) {
    const { points, maxValue } = this.getHeatmapData();
    const hotThreshold = maxValue * threshold;
    
    return points.filter(p => p[2] >= hotThreshold).map(p => ({
      x: p[1],
      y: p[0],
      density: p[2]
    }));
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
  
  _getGridKey(timestamp) {
    const interval = 5000;
    return Math.floor(timestamp / interval);
  }
  
  _cleanOldData() {
    const cutoffTime = Date.now() - this.historyWindow;
    const cutoffKey = this._getGridKey(cutoffTime);
    
    for (const key of this.gridHistory.keys()) {
      if (parseInt(key) < cutoffKey) {
        this.gridHistory.delete(key);
      }
    }
  }
  
  _updateValueRange(grid) {
    for (const [key, count] of grid) {
      this.minValue = Math.min(this.minValue, count);
      this.maxValue = Math.max(this.maxValue, count);
    }
  }
}

module.exports = HeatmapService;
