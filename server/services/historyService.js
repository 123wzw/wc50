const config = require('../config/config');

class HistoryService {
  constructor(probeDataService) {
    this.probeDataService = probeDataService;
  }

  getDeviceHistory(mac, startTime, endTime) {
    const device = this.probeDataService.getDevice(mac);
    if (!device) return [];
    
    let history = device.history;
    
    if (startTime) {
      history = history.filter(p => p.timestamp >= startTime);
    }
    if (endTime) {
      history = history.filter(p => p.timestamp <= endTime);
    }
    
    return history;
  }

  getAllDevicesHistory(startTime, endTime) {
    const result = {};
    const devices = this.probeDataService.getAllDevices();
    
    for (const device of devices) {
      const history = this.getDeviceHistory(device.mac, startTime, endTime);
      if (history.length > 0) {
        result[device.mac] = history;
      }
    }
    
    return result;
  }

  getTrajectorySummary(mac) {
    const device = this.probeDataService.getDevice(mac);
    if (!device || device.history.length === 0) {
      return null;
    }
    
    const history = device.history;
    const first = history[0];
    const last = history[history.length - 1];
    
    let totalDistance = 0;
    for (let i = 1; i < history.length; i++) {
      const dx = history[i].x - history[i - 1].x;
      const dy = history[i].y - history[i - 1].y;
      totalDistance += Math.sqrt(dx * dx + dy * dy);
    }
    
    return {
      mac,
      pointCount: history.length,
      startTime: first.timestamp,
      endTime: last.timestamp,
      totalDistance,
      startPoint: { x: first.x, y: first.y },
      endPoint: { x: last.x, y: last.y }
    };
  }

  cleanupOldHistory() {
    const now = Date.now();
    const maxAge = config.history.maxAge;
    const devices = this.probeDataService.getAllDevices();
    
    for (const device of devices) {
      device.history = device.history.filter(p => now - p.timestamp < maxAge);
    }
  }
}

module.exports = HistoryService;
