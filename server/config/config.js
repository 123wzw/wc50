const path = require('path');

const config = {
  port: 3000,
  wsPort: 3001,
  
  mapConfig: {
    width: 800,
    height: 600,
    scale: 1,
    imagePath: '/assets/map.jpg'
  },
  
  apDevices: [
    { id: 'AP-001', name: '一楼入口AP', x: 100, y: 100, height: 3 },
    { id: 'AP-002', name: '中庭AP', x: 400, y: 300, height: 3 },
    { id: 'AP-003', name: '西侧商铺AP', x: 150, y: 450, height: 3 },
    { id: 'AP-004', name: '东侧餐饮AP', x: 650, y: 200, height: 3 },
    { id: 'AP-005', name: '南侧休息区AP', x: 400, y: 520, height: 3 },
    { id: 'AP-006', name: '北侧入口AP', x: 400, y: 80, height: 3 }
  ],
  
  positioning: {
    rssiCalibration: -40,
    pathLossExponent: 2.5,
    aoaWeight: 0.5,
    rssiWeight: 0.5,
    minAPCount: 3,
    smoothingFactor: 0.3,
    
    enableKalmanFilter: true,
    kalmanProcessNoise: 0.1,
    kalmanMeasurementNoise: 80.0,
    
    enableOutlierDetection: true,
    maxSpeed: 100,
    mahalanobisThreshold: 10.0,
    maxConsecutiveRejections: 30,
    
    enableStationaryDetection: true,
    stationaryThreshold: 200,
    stationaryMinDuration: 1000,
    stationaryLockThreshold: 15,
    
    adaptiveAoaWeight: true,
    minAoaWeight: 0.2,
    maxAoaWeight: 0.6
  },
  
  history: {
    maxAge: 3600000,
    maxPointsPerDevice: 360
  },
  
  simulation: {
    enabled: true,
    deviceCount: 20,
    updateInterval: 1000
  },
  
  heatmap: {
    enable: true,
    gridSize: 40,
    historyWindow: 120000,
    maxGridPoints: 200,
    updateInterval: 2000
  },
  
  congestion: {
    enable: true,
    historyWindow: 300000,
    predictionHorizon: 600000,
    timeStep: 60000,
    threshold: 0.4,
    minHistoryPoints: 3,
    updateInterval: 5000
  }
};

module.exports = config;
