const express = require('express');
const config = require('../config/config');

function createApiRouter(probeDataService, locationService, historyService, heatmapService, congestionPredictionService) {
  const router = express.Router();
  
  router.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      timestamp: Date.now(),
      activeDevices: probeDataService.getActiveDevices().length,
      totalDevices: probeDataService.getAllDevices().length
    });
  });
  
  router.get('/ap-devices', (req, res) => {
    res.json({
      devices: config.apDevices,
      mapConfig: config.mapConfig
    });
  });
  
  router.get('/locations', (req, res) => {
    const locations = locationService.getAllActiveLocations();
    res.json({
      locations,
      count: locations.length,
      timestamp: Date.now()
    });
  });
  
  router.get('/heatmap', (req, res) => {
    const data = heatmapService.getHeatmapData();
    res.json({
      ...data,
      timestamp: Date.now(),
      gridSize: config.heatmap.gridSize
    });
  });
  
  router.get('/heatmap/hotspots', (req, res) => {
    const threshold = parseFloat(req.query.threshold) || 0.7;
    const hotspots = heatmapService.getHotspots(threshold);
    res.json({
      hotspots,
      timestamp: Date.now()
    });
  });
  
  router.get('/congestion/predict', (req, res) => {
    const result = congestionPredictionService.predict();
    res.json({
      ...result,
      timestamp: Date.now(),
      predictionHorizon: config.congestion.predictionHorizon
    });
  });
  
  router.get('/congestion/stats', (req, res) => {
    const stats = congestionPredictionService.getPredictionStats();
    res.json({
      ...stats,
      timestamp: Date.now()
    });
  });
  
  router.get('/location/:mac', (req, res) => {
    const { mac } = req.params;
    const location = locationService.calculatePosition(mac);
    
    if (location) {
      res.json(location);
    } else {
      res.status(404).json({ error: 'Device not found or insufficient data' });
    }
  });
  
  router.get('/history/:mac', (req, res) => {
    const { mac } = req.params;
    const { startTime, endTime } = req.query;
    
    const history = historyService.getDeviceHistory(
      mac,
      startTime ? parseInt(startTime) : null,
      endTime ? parseInt(endTime) : null
    );
    
    res.json({
      mac,
      history,
      count: history.length
    });
  });
  
  router.get('/history', (req, res) => {
    const { startTime, endTime } = req.query;
    
    const historyData = historyService.getAllDevicesHistory(
      startTime ? parseInt(startTime) : null,
      endTime ? parseInt(endTime) : null
    );
    
    const deviceCount = Object.keys(historyData).length;
    let totalPoints = 0;
    for (const mac in historyData) {
      totalPoints += historyData[mac].length;
    }
    
    res.json({
      devices: deviceCount,
      totalPoints,
      history: historyData,
      timestamp: Date.now()
    });
  });
  
  router.get('/trajectory/:mac/summary', (req, res) => {
    const { mac } = req.params;
    const summary = historyService.getTrajectorySummary(mac);
    
    if (summary) {
      res.json(summary);
    } else {
      res.status(404).json({ error: 'Device not found' });
    }
  });
  
  router.post('/probe', (req, res) => {
    const { mac, apId, rssi, aoa, timestamp } = req.body;
    
    if (!mac || !apId || rssi === undefined) {
      return res.status(400).json({ error: 'Missing required fields: mac, apId, rssi' });
    }
    
    const probe = probeDataService.addProbeData(mac, apId, rssi, aoa, timestamp);
    
    res.status(201).json({
      status: 'ok',
      probe
    });
  });
  
  router.post('/probe/batch', (req, res) => {
    const { probes } = req.body;
    
    if (!Array.isArray(probes)) {
      return res.status(400).json({ error: 'probes must be an array' });
    }
    
    let count = 0;
    for (const p of probes) {
      if (p.mac && p.apId && p.rssi !== undefined) {
        probeDataService.addProbeData(p.mac, p.apId, p.rssi, p.aoa, p.timestamp);
        count++;
      }
    }
    
    res.json({
      status: 'ok',
      received: probes.length,
      processed: count
    });
  });
  
  return router;
}

module.exports = createApiRouter;
