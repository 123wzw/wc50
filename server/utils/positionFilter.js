const KalmanFilter = require('./kalmanFilter');

class PositionFilter {
  constructor(options = {}) {
    this.kalman = new KalmanFilter({
      processNoise: options.processNoise || 0.15,
      measurementNoise: options.measurementNoise || 30.0
    });
    
    this.baseMeasurementNoise = options.measurementNoise || 30.0;
    this.processNoiseBase = options.processNoise || 0.15;
    
    this.maxSpeed = options.maxSpeed || 15;
    this.mahalanobisThreshold = options.mahalanobisThreshold || 3.5;
    this.maxConsecutiveRejections = options.maxConsecutiveRejections || 10;
    
    this.consecutiveRejections = 0;
    this.lastUpdateTime = 0;
    this.lastPosition = null;
    
    this.isStationary = false;
    this.stationaryThreshold = options.stationaryThreshold || 8;
    this.stationaryMinDuration = options.stationaryMinDuration || 3000;
    this.stationaryLockThreshold = options.stationaryLockThreshold || 3;
    this.stationaryStartTime = 0;
    this.stationaryPosition = null;
    this.stationaryPositionInit = false;
    
    this.history = [];
    this.maxHistorySize = 50;
    
    this.rawBuffer = [];
    this.bufferSize = 20;
    
    this.rejectionCount = 0;
    this.acceptanceCount = 0;
    this.updateCount = 0;
    
    this.initialConvergenceCount = 10;
  }

  filter(measX, measY, timestamp) {
    const dt = this.lastUpdateTime > 0 ? (timestamp - this.lastUpdateTime) / 1000 : 1.0;
    
    this.rawBuffer.push({ x: measX, y: measY, t: timestamp });
    if (this.rawBuffer.length > this.bufferSize) {
      this.rawBuffer.shift();
    }
    
    const smoothed = this._applyMedianFilter(measX, measY);
    
    if (!this.kalman.isInitialized) {
      const initialUncertainty = this.baseMeasurementNoise * 3;
      this.kalman.init(smoothed.x, smoothed.y, initialUncertainty);
      this.lastPosition = { x: smoothed.x, y: smoothed.y };
      this.lastUpdateTime = timestamp;
      this._addToHistory(smoothed.x, smoothed.y, timestamp);
      this.updateCount++;
      return {
        x: smoothed.x,
        y: smoothed.y,
        filtered: false,
        rejected: false,
        stationary: false
      };
    }
    
    this.kalman.predict(dt);
    
    const mahaDist = this.kalman.getMahalanobisDistance(smoothed.x, smoothed.y);
    const speed = this._calculateSpeed(smoothed.x, smoothed.y, dt);
    
    const isOutOfSpeedRange = speed > this.maxSpeed;
    const isMahalanobisOutlier = mahaDist > this.mahalanobisThreshold;
    const isOutlier = isOutOfSpeedRange || isMahalanobisOutlier;
    
    let result;
    
    if (isOutlier && this.consecutiveRejections < this.maxConsecutiveRejections) {
      this.consecutiveRejections++;
      this.rejectionCount++;
      
      const pred = this.kalman.getPosition();
      result = {
        x: pred.x,
        y: pred.y,
        filtered: true,
        rejected: true,
        rejectReason: isOutOfSpeedRange ? 'speed' : 'mahalanobis',
        rejectSpeed: speed,
        rejectMahalanobis: mahaDist,
        stationary: this.isStationary
      };
      
    } else {
      if (isOutlier && this.consecutiveRejections >= this.maxConsecutiveRejections) {
        const initialUncertainty = this.baseMeasurementNoise * 3;
        this.kalman.init(smoothed.x, smoothed.y, initialUncertainty);
        this.consecutiveRejections = 0;
      } else {
        let measNoise = this._getAdaptiveMeasurementNoise(smoothed.x, smoothed.y);
        
        if (this.updateCount < this.initialConvergenceCount) {
          measNoise *= 0.5;
        }
        
        this.kalman.update(smoothed.x, smoothed.y, measNoise);
        this.consecutiveRejections = 0;
      }
      
      this.acceptanceCount++;
      
      const pos = this.kalman.getPosition();
      result = {
        x: pos.x,
        y: pos.y,
        filtered: true,
        rejected: false,
        speed: pos.speed,
        stationary: this.isStationary
      };
      
      this.lastPosition = { x: pos.x, y: pos.y };
    }
    
    this._updateStationaryStatus(timestamp);
    this._addToHistory(result.x, result.y, timestamp);
    this.lastUpdateTime = timestamp;
    this.updateCount++;
    
    if (this.isStationary && this.stationaryPosition) {
      result.x = this.stationaryPosition.x;
      result.y = this.stationaryPosition.y;
      result.stationary = true;
    }
    
    return result;
  }

  _applyMedianFilter(x, y) {
    if (this.rawBuffer.length < 3) {
      return { x, y };
    }
    
    const xs = this.rawBuffer.map(p => p.x).sort((a, b) => a - b);
    const ys = this.rawBuffer.map(p => p.y).sort((a, b) => a - b);
    
    const mid = Math.floor(xs.length / 2);
    
    return {
      x: xs[mid],
      y: ys[mid]
    };
  }

  _calculateSpeed(measX, measY, dt) {
    if (!this.lastPosition || dt <= 0) return 0;
    const dx = measX - this.lastPosition.x;
    const dy = measY - this.lastPosition.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance / dt;
  }

  _getAdaptiveMeasurementNoise(measX, measY) {
    const minNoise = this.baseMeasurementNoise * 0.5;
    const maxNoise = this.baseMeasurementNoise * 5.0;
    
    if (this.rawBuffer.length < 3) {
      return this.baseMeasurementNoise * 2.0;
    }
    
    const xs = this.rawBuffer.map(p => p.x);
    const ys = this.rawBuffer.map(p => p.y);
    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
    
    let variance = 0;
    for (const p of this.rawBuffer) {
      variance += (p.x - meanX) ** 2 + (p.y - meanY) ** 2;
    }
    variance /= this.rawBuffer.length;
    
    const std = Math.sqrt(variance);
    
    let estimatedNoise = std * 2.0;
    
    if (this.updateCount < this.initialConvergenceCount) {
      estimatedNoise = Math.max(estimatedNoise, this.baseMeasurementNoise * 2.0);
    }
    
    return Math.max(minNoise, Math.min(maxNoise, estimatedNoise));
  }

  _updateStationaryStatus(timestamp) {
    const kalmanSpeed = this.kalman.getPosition().speed;
    
    let targetProcessNoiseRatio;
    
    if (kalmanSpeed > 5.0) {
      targetProcessNoiseRatio = 1.0;
    } else if (kalmanSpeed > 2.0) {
      targetProcessNoiseRatio = 0.3;
    } else if (kalmanSpeed > 0.5) {
      targetProcessNoiseRatio = 0.05;
    } else {
      targetProcessNoiseRatio = 0.005;
    }
    
    const currentRatio = this.kalman.processNoise / this.processNoiseBase;
    const newRatio = currentRatio * 0.9 + targetProcessNoiseRatio * 0.1;
    this.kalman.processNoise = this.processNoiseBase * newRatio;
    
    const enterStationarySpeed = 4.0;
    const exitStationarySpeed = 20.0;
    
    if (!this.isStationary) {
      if (kalmanSpeed < enterStationarySpeed) {
        if (this.stationaryStartTime === 0) {
          this.stationaryStartTime = timestamp;
        } else if (timestamp - this.stationaryStartTime > this.stationaryMinDuration) {
          this.isStationary = true;
          
          if (!this.stationaryPositionInit && this.history.length >= 3) {
            const recent = this.history.slice(-20);
            let sumX = 0, sumY = 0;
            for (const p of recent) {
              sumX += p.x;
              sumY += p.y;
            }
            this.stationaryPosition = {
              x: sumX / recent.length,
              y: sumY / recent.length
            };
            this.stationaryPositionInit = true;
          }
        }
      } else {
        this.stationaryStartTime = 0;
      }
    } else {
      if (kalmanSpeed > exitStationarySpeed) {
        this.isStationary = false;
        this.stationaryPosition = null;
        this.stationaryPositionInit = false;
        this.stationaryStartTime = 0;
      } else {
        if (!this.stationaryPositionInit && this.history.length >= 3) {
          const recent = this.history.slice(-20);
          let sumX = 0, sumY = 0;
          for (const p of recent) {
            sumX += p.x;
            sumY += p.y;
          }
          this.stationaryPosition = {
            x: sumX / recent.length,
            y: sumY / recent.length
          };
          this.stationaryPositionInit = true;
        } else if (this.stationaryPosition && this.history.length >= 3) {
          const recent = this.history.slice(-20);
          let sumX = 0, sumY = 0;
          for (const p of recent) {
            sumX += p.x;
            sumY += p.y;
          }
          const meanX = sumX / recent.length;
          const meanY = sumY / recent.length;
          const alpha = 0.01;
          this.stationaryPosition.x = this.stationaryPosition.x * (1 - alpha) + meanX * alpha;
          this.stationaryPosition.y = this.stationaryPosition.y * (1 - alpha) + meanY * alpha;
        }
      }
    }
  }

  _addToHistory(x, y, timestamp) {
    this.history.push({ x, y, timestamp });
    if (this.history.length > this.maxHistorySize) {
      this.history.shift();
    }
  }

  getPosition() {
    if (this.isStationary && this.stationaryPosition) {
      return {
        ...this.kalman.getPosition(),
        x: this.stationaryPosition.x,
        y: this.stationaryPosition.y,
        isStationary: true
      };
    }
    return {
      ...this.kalman.getPosition(),
      isStationary: this.isStationary
    };
  }

  getStats() {
    const total = this.rejectionCount + this.acceptanceCount;
    return {
      rejectionRate: total > 0 ? this.rejectionCount / total : 0,
      rejectionCount: this.rejectionCount,
      acceptanceCount: this.acceptanceCount,
      isStationary: this.isStationary,
      consecutiveRejections: this.consecutiveRejections,
      updateCount: this.updateCount
    };
  }
}

module.exports = PositionFilter;
