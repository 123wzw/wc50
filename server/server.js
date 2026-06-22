const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');

const config = require('./config/config');
const ProbeDataService = require('./services/probeDataService');
const LocationService = require('./services/locationService');
const HistoryService = require('./services/historyService');
const HeatmapService = require('./services/heatmapService');
const CongestionPredictionService = require('./services/congestionPredictionService');
const WebSocketService = require('./services/wsService');
const Simulator = require('./utils/simulator');
const createApiRouter = require('./routes/api');

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

const probeDataService = new ProbeDataService();
const locationService = new LocationService(probeDataService);
const historyService = new HistoryService(probeDataService);
const heatmapService = new HeatmapService();
const congestionPredictionService = new CongestionPredictionService(heatmapService);
const wsService = new WebSocketService(locationService, heatmapService, congestionPredictionService);
const simulator = new Simulator(probeDataService);

const apiRouter = createApiRouter(probeDataService, locationService, historyService, heatmapService, congestionPredictionService);
app.use('/api', apiRouter);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

wsService.start(server);

simulator.start();

setInterval(() => {
  probeDataService.cleanupOldDevices();
  historyService.cleanupOldHistory();
  locationService.cleanupOldFilters();
}, 60000);

setInterval(() => {
  const locations = locationService.getAllActiveLocations();
  if (locations.length > 0) {
    heatmapService.update(locations);
    congestionPredictionService.update(locations);
  }
}, 5000);

const PORT = config.port;
server.listen(PORT, () => {
  console.log('========================================');
  console.log('  Wi-Fi 室内定位系统');
  console.log('========================================');
  console.log(`HTTP 服务: http://localhost:${PORT}`);
  console.log(`WebSocket: ws://localhost:${PORT}`);
  console.log(`AP 设备数: ${config.apDevices.length}`);
  console.log(`模拟设备: ${config.simulation.enabled ? '开启 (' + config.simulation.deviceCount + '个)' : '关闭'}`);
  console.log(`热力图: ${config.heatmap.enable ? '开启' : '关闭'}`);
  console.log(`拥堵预测: ${config.congestion.enable ? '开启' : '关闭'}`);
  console.log('========================================');
});
