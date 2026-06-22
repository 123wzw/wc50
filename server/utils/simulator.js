const config = require('../config/config');

class Simulator {
  constructor(probeDataService) {
    this.probeDataService = probeDataService;
    this.devices = [];
    this.intervalId = null;
  }

  init() {
    const { width, height } = config.mapConfig;
    const { deviceCount } = config.simulation;
    
    const hotspots = [
      { x: 650, y: 475, radius: 80, weight: 3 },
      { x: 400, y: 300, radius: 100, weight: 3 },
      { x: 150, y: 250, radius: 60, weight: 2 },
      { x: 400, y: 250, radius: 60, weight: 2 },
      { x: 650, y: 250, radius: 60, weight: 2 },
      { x: 115, y: 100, radius: 40, weight: 1 },
      { x: 475, y: 485, radius: 40, weight: 1 }
    ];
    
    const totalWeight = hotspots.reduce((sum, h) => sum + h.weight, 0);
    
    for (let i = 0; i < deviceCount; i++) {
      const mac = this.generateMac();
      const isStationary = true;
      
      let x, y;
      const rand = Math.random() * totalWeight;
      let cumWeight = 0;
      
      for (const hotspot of hotspots) {
        cumWeight += hotspot.weight;
        if (rand <= cumWeight) {
          const angle = Math.random() * Math.PI * 2;
          const r = Math.random() * hotspot.radius;
          x = hotspot.x + r * Math.cos(angle);
          y = hotspot.y + r * Math.sin(angle);
          break;
        }
      }
      
      if (x === undefined) {
        x = Math.random() * (width - 100) + 50;
        y = Math.random() * (height - 100) + 50;
      }
      
      this.devices.push({
        mac,
        x: Math.max(30, Math.min(width - 30, x)),
        y: Math.max(30, Math.min(height - 30, y)),
        vx: isStationary ? 0 : (Math.random() - 0.5) * 40,
        vy: isStationary ? 0 : (Math.random() - 0.5) * 40,
        rssiBase: -40 + Math.random() * 20,
        isStationary: isStationary,
        aoaBias: 0,
        aoaBiasTimer: 0
      });
    }
  }

  generateMac() {
    const chars = '0123456789ABCDEF';
    let mac = '';
    for (let i = 0; i < 6; i++) {
      if (i > 0) mac += ':';
      mac += chars[Math.floor(Math.random() * 16)] + chars[Math.floor(Math.random() * 16)];
    }
    return mac;
  }

  start() {
    if (!config.simulation.enabled) return;
    
    this.init();
    
    this.intervalId = setInterval(() => {
      this.update();
    }, config.simulation.updateInterval);
    
    console.log(`[Simulator] Started with ${this.devices.length} simulated devices`);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  update() {
    const { width, height } = config.mapConfig;
    
    for (const device of this.devices) {
      device.x += device.vx * (config.simulation.updateInterval / 1000);
      device.y += device.vy * (config.simulation.updateInterval / 1000);
      
      if (device.x < 30 || device.x > width - 30) {
        device.vx *= -1;
        device.x = Math.max(30, Math.min(width - 30, device.x));
      }
      if (device.y < 30 || device.y > height - 30) {
        device.vy *= -1;
        device.y = Math.max(30, Math.min(height - 30, device.y));
      }
      
      if (Math.random() < 0.02) {
        device.vx += (Math.random() - 0.5) * 20;
        device.vy += (Math.random() - 0.5) * 20;
        device.vx = Math.max(-60, Math.min(60, device.vx));
        device.vy = Math.max(-60, Math.min(60, device.vy));
      }
      
      this.generateProbeData(device);
    }
  }

  generateProbeData(device) {
    for (const ap of config.apDevices) {
      const dx = device.x - ap.x;
      const dy = device.y - ap.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      const { rssiCalibration, pathLossExponent } = config.positioning;
      const rssi = rssiCalibration - 10 * pathLossExponent * Math.log10(Math.max(distance, 1));
      
      let rssiNoise = (Math.random() - 0.5) * 8;
      
      if (Math.random() < 0.05) {
        rssiNoise += (Math.random() - 0.5) * 20;
      }
      
      const finalRssi = Math.round(rssi + rssiNoise + device.rssiBase + 40);
      
      const aoa = (Math.atan2(dy, dx) * 180) / Math.PI;
      
      let aoaNoise = (Math.random() - 0.5) * 8;
      
      if (Math.random() < 0.03) {
        aoaNoise += (Math.random() - 0.5) * 60;
      }
      
      if (distance > 300) {
        aoaNoise *= 2;
      }
      
      const finalAoa = aoa + aoaNoise;
      
      const detectionProb = Math.max(0.4, 0.9 - distance / 1000);
      if (Math.random() < detectionProb) {
        this.probeDataService.addProbeData(
          device.mac,
          ap.id,
          finalRssi,
          finalAoa,
          Date.now()
        );
      }
    }
  }
}

module.exports = Simulator;
