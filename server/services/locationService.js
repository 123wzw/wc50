const config = require('../config/config');
const { DeviceLocation } = require('../models/models');
const PositionFilter = require('../utils/positionFilter');

class LocationService {
  constructor(probeDataService) {
    this.probeDataService = probeDataService;
    this.apMap = new Map();
    this.filters = new Map();
    this.lastLocations = new Map();
    
    for (const ap of config.apDevices) {
      this.apMap.set(ap.id, ap);
    }
    
    this.filterConfig = {
      processNoise: config.positioning.kalmanProcessNoise,
      measurementNoise: config.positioning.kalmanMeasurementNoise,
      maxSpeed: config.positioning.maxSpeed,
      mahalanobisThreshold: config.positioning.mahalanobisThreshold,
      maxConsecutiveRejections: config.positioning.maxConsecutiveRejections,
      stationaryThreshold: config.positioning.stationaryThreshold,
      stationaryMinDuration: config.positioning.stationaryMinDuration,
      stationaryLockThreshold: config.positioning.stationaryLockThreshold
    };
  }

  rssiToDistance(rssi) {
    const { rssiCalibration, pathLossExponent } = config.positioning;
    const ratio = (rssiCalibration - rssi) / (10 * pathLossExponent);
    return Math.pow(10, ratio);
  }

  calculateAoaPosition(probes) {
    const validProbes = probes.filter(p => this.apMap.has(p.apId));
    
    if (validProbes.length < 2) return null;
    
    let xSum = 0, ySum = 0, weightSum = 0;
    
    for (const probe of validProbes) {
      const ap = this.apMap.get(probe.apId);
      const distance = this.rssiToDistance(probe.rssi);
      
      const aoaRad = (probe.aoa * Math.PI) / 180;
      const x = ap.x + distance * Math.cos(aoaRad);
      const y = ap.y + distance * Math.sin(aoaRad);
      
      const weight = 1 / Math.max(distance, 1);
      xSum += x * weight;
      ySum += y * weight;
      weightSum += weight;
    }
    
    if (weightSum === 0) return null;
    
    return {
      x: xSum / weightSum,
      y: ySum / weightSum
    };
  }

  calculateTrilateration(probes) {
    const validProbes = probes.filter(p => this.apMap.has(p.apId));
    
    if (validProbes.length < 3) return null;
    
    const circles = validProbes.map(p => {
      const ap = this.apMap.get(p.apId);
      return {
        x: ap.x,
        y: ap.y,
        r: this.rssiToDistance(p.rssi)
      };
    });
    
    circles.sort((a, b) => a.r - b.r);
    
    const best = this.triangulateThree(circles[0], circles[1], circles[2]);
    
    if (best) return best;
    
    for (let i = 0; i < circles.length - 1; i++) {
      for (let j = i + 1; j < circles.length; j++) {
        const result = this.twoCircleIntersection(circles[i], circles[j]);
        if (result && result.length > 0) {
          return result[0];
        }
      }
    }
    
    return null;
  }

  twoCircleIntersection(c1, c2) {
    const dx = c2.x - c1.x;
    const dy = c2.y - c1.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    
    if (d > c1.r + c2.r || d < Math.abs(c1.r - c2.r)) {
      return null;
    }
    
    if (d === 0 && c1.r === c2.r) {
      return null;
    }
    
    const a = (c1.r * c1.r - c2.r * c2.r + d * d) / (2 * d);
    const h = Math.sqrt(c1.r * c1.r - a * a);
    
    const x2 = c1.x + (a * dx) / d;
    const y2 = c1.y + (a * dy) / d;
    
    const x3 = x2 + (h * dy) / d;
    const y3 = y2 - (h * dx) / d;
    
    const x4 = x2 - (h * dy) / d;
    const y4 = y2 + (h * dx) / d;
    
    return [{ x: x3, y: y3 }, { x: x4, y: y4 }];
  }

  triangulateThree(c1, c2, c3) {
    const intersections12 = this.twoCircleIntersection(c1, c2);
    if (!intersections12) return null;
    
    let bestPoint = null;
    let minError = Infinity;
    
    for (const point of intersections12) {
      const dist3 = Math.sqrt((point.x - c3.x) ** 2 + (point.y - c3.y) ** 2);
      const error = Math.abs(dist3 - c3.r);
      if (error < minError) {
        minError = error;
        bestPoint = { ...point };
      }
    }
    
    return bestPoint;
  }

  calculateAoaQuality(probes, aoaPos, rssiPos) {
    if (!aoaPos || !rssiPos || probes.length < 3) return 0.5;
    
    const dx = aoaPos.x - rssiPos.x;
    const dy = aoaPos.y - rssiPos.y;
    const diff = Math.sqrt(dx * dx + dy * dy);
    
    if (diff < 10) return 1.0;
    if (diff < 25) return 0.7;
    if (diff < 50) return 0.5;
    return 0.3;
  }

  calculatePosition(mac) {
    const device = this.probeDataService.getDevice(mac);
    if (!device) return null;
    
    const probes = device.getSmoothedProbes(5000);
    if (probes.length < config.positioning.minAPCount) return null;
    
    const aoaPos = this.calculateAoaPosition(probes);
    const rssiPos = this.calculateTrilateration(probes);
    
    let rawPos = null;
    let quality = 0.5;
    
    if (aoaPos && rssiPos) {
      const { minAoaWeight, maxAoaWeight } = config.positioning;
      
      if (config.positioning.adaptiveAoaWeight) {
        quality = this.calculateAoaQuality(probes, aoaPos, rssiPos);
        const aoaWeight = minAoaWeight + (maxAoaWeight - minAoaWeight) * quality;
        const rssiWeight = 1 - aoaWeight;
        
        rawPos = {
          x: aoaPos.x * aoaWeight + rssiPos.x * rssiWeight,
          y: aoaPos.y * aoaWeight + rssiPos.y * rssiWeight
        };
      } else {
        const { aoaWeight, rssiWeight } = config.positioning;
        rawPos = {
          x: aoaPos.x * aoaWeight + rssiPos.x * rssiWeight,
          y: aoaPos.y * aoaWeight + rssiPos.y * rssiWeight
        };
      }
    } else if (rssiPos) {
      rawPos = rssiPos;
      quality = 0.6;
    } else if (aoaPos) {
      rawPos = aoaPos;
      quality = 0.4;
    }
    
    if (!rawPos) return null;
    
    const { width, height } = config.mapConfig;
    rawPos.x = Math.max(0, Math.min(width, rawPos.x));
    rawPos.y = Math.max(0, Math.min(height, rawPos.y));
    
    let finalPos = rawPos;
    let filterInfo = null;
    
    if (config.positioning.enableKalmanFilter) {
      if (!this.filters.has(mac)) {
        this.filters.set(mac, new PositionFilter(this.filterConfig));
      }
      
      const filter = this.filters.get(mac);
      const result = filter.filter(rawPos.x, rawPos.y, Date.now());
      
      finalPos = { x: result.x, y: result.y };
      filterInfo = {
        rejected: result.rejected,
        rejectReason: result.rejectReason,
        stationary: result.stationary,
        quality: quality
      };
    } else {
      const lastLoc = this.lastLocations.get(mac);
      if (lastLoc) {
        const { smoothingFactor } = config.positioning;
        finalPos.x = lastLoc.x * (1 - smoothingFactor) + finalPos.x * smoothingFactor;
        finalPos.y = lastLoc.y * (1 - smoothingFactor) + finalPos.y * smoothingFactor;
      }
    }
    
    this.lastLocations.set(mac, { x: finalPos.x, y: finalPos.y });
    
    const avgRssi = probes.reduce((sum, p) => sum + p.rssi, 0) / probes.length;
    
    const location = new DeviceLocation(mac, finalPos.x, finalPos.y, Date.now(), avgRssi);
    location.filterInfo = filterInfo;
    
    device.currentLocation = location;
    device.addHistoryPoint(location);
    
    return location;
  }

  calculateAllPositions() {
    const locations = [];
    const activeDevices = this.probeDataService.getActiveDevices(30000);
    
    for (const device of activeDevices) {
      const location = this.calculatePosition(device.mac);
      if (location) {
        locations.push(location);
      }
    }
    
    return locations;
  }

  getAllActiveLocations() {
    return this.calculateAllPositions();
  }

  getFilterStats(mac) {
    const filter = this.filters.get(mac);
    if (!filter) return null;
    return filter.getStats();
  }

  cleanupOldFilters(maxAge = 300000) {
    const now = Date.now();
    for (const [mac, filter] of this.filters.entries()) {
      const device = this.probeDataService.getDevice(mac);
      if (!device || now - device.lastUpdate > maxAge) {
        this.filters.delete(mac);
      }
    }
  }
}

module.exports = LocationService;
