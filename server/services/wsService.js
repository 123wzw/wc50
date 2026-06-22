const WebSocket = require('ws');
const config = require('../config/config');

class WebSocketService {
  constructor(locationService, heatmapService, congestionPredictionService) {
    this.locationService = locationService;
    this.heatmapService = heatmapService;
    this.congestionPredictionService = congestionPredictionService;
    this.wss = null;
    this.clients = new Set();
    this.broadcastInterval = null;
    this.heatmapInterval = null;
    this.congestionInterval = null;
  }

  start(server) {
    this.wss = new WebSocket.Server({ server });
    
    this.wss.on('connection', (ws) => {
      console.log('[WS] New client connected');
      this.clients.add(ws);
      
      this.sendInitialData(ws);
      
      ws.on('message', (message) => {
        try {
          const data = JSON.parse(message);
          this.handleMessage(ws, data);
        } catch (e) {
          console.error('[WS] Invalid message:', e.message);
        }
      });
      
      ws.on('close', () => {
        console.log('[WS] Client disconnected');
        this.clients.delete(ws);
      });
      
      ws.on('error', (err) => {
        console.error('[WS] Client error:', err.message);
        this.clients.delete(ws);
      });
    });
    
    this.startBroadcast();
    console.log(`[WS] WebSocket server started`);
  }

  handleMessage(ws, data) {
    switch (data.type) {
      case 'ping':
        ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        break;
      case 'request_locations':
        const locations = this.locationService.getAllActiveLocations();
        ws.send(JSON.stringify({
          type: 'locations_update',
          locations,
          timestamp: Date.now()
        }));
        break;
      case 'request_ap_devices':
        ws.send(JSON.stringify({
          type: 'ap_devices',
          devices: config.apDevices,
          timestamp: Date.now()
        }));
        break;
      case 'request_heatmap':
        const heatmapData = this.heatmapService.getHeatmapData();
        ws.send(JSON.stringify({
          type: 'heatmap_update',
          ...heatmapData,
          timestamp: Date.now()
        }));
        break;
      case 'request_congestion':
        const congestionData = this.congestionPredictionService.predict();
        ws.send(JSON.stringify({
          type: 'congestion_update',
          ...congestionData,
          timestamp: Date.now()
        }));
        break;
      default:
        console.log('[WS] Unknown message type:', data.type);
    }
  }

  sendInitialData(ws) {
    ws.send(JSON.stringify({
      type: 'ap_devices',
      devices: config.apDevices,
      timestamp: Date.now()
    }));
    
    ws.send(JSON.stringify({
      type: 'map_config',
      config: config.mapConfig,
      timestamp: Date.now()
    }));
    
    const locations = this.locationService.getAllActiveLocations();
    ws.send(JSON.stringify({
      type: 'locations_update',
      locations,
      timestamp: Date.now()
    }));
    
    if (config.heatmap.enable) {
      const heatmapData = this.heatmapService.getHeatmapData();
      ws.send(JSON.stringify({
        type: 'heatmap_update',
        ...heatmapData,
        timestamp: Date.now()
      }));
    }
    
    if (config.congestion.enable) {
      const congestionData = this.congestionPredictionService.predict();
      ws.send(JSON.stringify({
        type: 'congestion_update',
        ...congestionData,
        timestamp: Date.now()
      }));
    }
  }

  startBroadcast() {
    this.broadcastInterval = setInterval(() => {
      const locations = this.locationService.getAllActiveLocations();
      this.broadcast({
        type: 'locations_update',
        locations,
        timestamp: Date.now()
      });
    }, 1000);
    
    if (config.heatmap.enable) {
      this.heatmapInterval = setInterval(() => {
        const heatmapData = this.heatmapService.getHeatmapData();
        this.broadcast({
          type: 'heatmap_update',
          ...heatmapData,
          timestamp: Date.now()
        });
      }, config.heatmap.updateInterval || 2000);
    }
    
    if (config.congestion.enable) {
      this.congestionInterval = setInterval(() => {
        const congestionData = this.congestionPredictionService.predict();
        this.broadcast({
          type: 'congestion_update',
          ...congestionData,
          timestamp: Date.now()
        });
      }, config.congestion.updateInterval || 5000);
    }
  }

  broadcast(data) {
    const message = JSON.stringify(data);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  stop() {
    if (this.broadcastInterval) {
      clearInterval(this.broadcastInterval);
    }
    if (this.heatmapInterval) {
      clearInterval(this.heatmapInterval);
    }
    if (this.congestionInterval) {
      clearInterval(this.congestionInterval);
    }
    if (this.wss) {
      this.wss.close();
    }
  }
}

module.exports = WebSocketService;
