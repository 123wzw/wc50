class ProbeData {
  constructor(mac, apId, rssi, aoa, timestamp) {
    this.mac = mac;
    this.apId = apId;
    this.rssi = rssi;
    this.aoa = aoa || 0;
    this.timestamp = timestamp || Date.now();
  }
}

class DeviceLocation {
  constructor(mac, x, y, timestamp, rssi) {
    this.mac = mac;
    this.x = x;
    this.y = y;
    this.timestamp = timestamp || Date.now();
    this.rssi = rssi || -50;
  }
}

class DeviceInfo {
  constructor(mac) {
    this.mac = mac;
    this.currentLocation = null;
    this.probeDataBuffer = new Map();
    this.probeHistory = new Map();
    this.lastUpdate = 0;
    this.history = [];
    this.smoothingWindowSize = 5;
  }
  
  addProbeData(probeData) {
    this.probeDataBuffer.set(probeData.apId, probeData);
    this.lastUpdate = probeData.timestamp;
    
    if (!this.probeHistory.has(probeData.apId)) {
      this.probeHistory.set(probeData.apId, []);
    }
    
    const history = this.probeHistory.get(probeData.apId);
    history.push({ rssi: probeData.rssi, aoa: probeData.aoa, timestamp: probeData.timestamp });
    
    if (history.length > this.smoothingWindowSize) {
      history.shift();
    }
  }
  
  getRecentProbes(maxAge = 5000) {
    const now = Date.now();
    const result = [];
    for (const probe of this.probeDataBuffer.values()) {
      if (now - probe.timestamp < maxAge) {
        result.push(probe);
      }
    }
    return result;
  }
  
  getSmoothedProbes(maxAge = 5000) {
    const now = Date.now();
    const result = [];
    
    for (const [apId, history] of this.probeHistory.entries()) {
      const recent = history.filter(p => now - p.timestamp < maxAge);
      if (recent.length === 0) continue;
      
      const latestProbe = this.probeDataBuffer.get(apId);
      if (!latestProbe) continue;
      
      if (recent.length < 3) {
        result.push(latestProbe);
      } else {
        const rssiValues = recent.map(p => p.rssi).sort((a, b) => a - b);
        const aoaValues = recent.map(p => p.aoa).sort((a, b) => a - b);
        
        const mid = Math.floor(recent.length / 2);
        const smoothedRssi = rssiValues[mid];
        const smoothedAoa = aoaValues[mid];
        
        result.push({
          ...latestProbe,
          rssi: smoothedRssi,
          aoa: smoothedAoa,
          isSmoothed: true
        });
      }
    }
    
    return result;
  }
  
  addHistoryPoint(location) {
    this.history.push(location);
    if (this.history.length > 360) {
      this.history.shift();
    }
  }
}

module.exports = { ProbeData, DeviceLocation, DeviceInfo };
