const { ProbeData, DeviceInfo } = require('../models/models');

class ProbeDataService {
  constructor() {
    this.devices = new Map();
    this.listeners = [];
  }

  addProbeData(mac, apId, rssi, aoa, timestamp) {
    if (!this.devices.has(mac)) {
      this.devices.set(mac, new DeviceInfo(mac));
    }
    
    const device = this.devices.get(mac);
    const probe = new ProbeData(mac, apId, rssi, aoa, timestamp);
    device.addProbeData(probe);
    
    this.notifyListeners('probe', probe);
    
    return probe;
  }

  getDevice(mac) {
    return this.devices.get(mac);
  }

  getAllDevices() {
    return Array.from(this.devices.values());
  }

  getActiveDevices(maxAge = 30000) {
    const now = Date.now();
    return Array.from(this.devices.values())
      .filter(d => now - d.lastUpdate < maxAge);
  }

  cleanupOldDevices(maxAge = 300000) {
    const now = Date.now();
    for (const [mac, device] of this.devices.entries()) {
      if (now - device.lastUpdate > maxAge) {
        this.devices.delete(mac);
      }
    }
  }

  on(event, callback) {
    this.listeners.push({ event, callback });
  }

  notifyListeners(event, data) {
    for (const listener of this.listeners) {
      if (listener.event === event) {
        try {
          listener.callback(data);
        } catch (e) {
          console.error('Listener error:', e);
        }
      }
    }
  }
}

module.exports = ProbeDataService;
