class KalmanFilter {
  constructor(options = {}) {
    this.dt = options.dt || 1.0;
    
    this.processNoise = options.processNoise || 0.5;
    this.measurementNoise = options.measurementNoise || 5.0;
    
    this.x = [0, 0, 0, 0];
    
    this.P = [
      [100, 0, 0, 0],
      [0, 100, 0, 0],
      [0, 0, 100, 0],
      [0, 0, 0, 100]
    ];
    
    this.isInitialized = false;
  }

  init(initialX, initialY, initialUncertainty) {
    this.x = [initialX, initialY, 0, 0];
    const posUncertainty = initialUncertainty || 1000;
    const velUncertainty = initialUncertainty ? initialUncertainty * 10 : 500;
    this.P = [
      [posUncertainty, 0, 0, 0],
      [0, posUncertainty, 0, 0],
      [0, 0, velUncertainty, 0],
      [0, 0, 0, velUncertainty]
    ];
    this.isInitialized = true;
  }

  predict(dt) {
    if (!this.isInitialized) return;
    
    const d = dt || this.dt;
    
    const F = [
      [1, 0, d, 0],
      [0, 1, 0, d],
      [0, 0, 1, 0],
      [0, 0, 0, 1]
    ];
    
    const xNew = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      xNew[i] = 0;
      for (let j = 0; j < 4; j++) {
        xNew[i] += F[i][j] * this.x[j];
      }
    }
    this.x = xNew;
    
    const Q = [
      [0.25 * d * d * d * d, 0, 0.5 * d * d * d, 0],
      [0, 0.25 * d * d * d * d, 0, 0.5 * d * d * d],
      [0.5 * d * d * d, 0, d * d, 0],
      [0, 0.5 * d * d * d, 0, d * d]
    ];
    
    const q = this.processNoise;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        Q[i][j] *= q;
      }
    }
    
    const FP = this.matMult(F, this.P);
    const FT = this.transpose(F);
    const FPFt = this.matMult(FP, FT);
    this.P = this.matAdd(FPFt, Q);
  }

  update(measX, measY, measurementNoiseStd) {
    if (!this.isInitialized) {
      this.init(measX, measY);
      return;
    }
    
    const noiseStd = measurementNoiseStd || this.measurementNoise;
    const R = noiseStd * noiseStd;
    
    const H = [
      [1, 0, 0, 0],
      [0, 1, 0, 0]
    ];
    
    const z = [measX, measY];
    
    const Hx = [
      H[0][0] * this.x[0] + H[0][1] * this.x[1] + H[0][2] * this.x[2] + H[0][3] * this.x[3],
      H[1][0] * this.x[0] + H[1][1] * this.x[1] + H[1][2] * this.x[2] + H[1][3] * this.x[3]
    ];
    
    const y = [z[0] - Hx[0], z[1] - Hx[1]];
    
    const Ht = this.transpose(H);
    const HP = this.matMult(H, this.P);
    const HPHT = this.matMult(HP, Ht);
    
    const S = [
      [HPHT[0][0] + R, HPHT[0][1]],
      [HPHT[1][0], HPHT[1][1] + R]
    ];
    
    const detS = S[0][0] * S[1][1] - S[0][1] * S[1][0];
    if (Math.abs(detS) < 1e-10) return;
    
    const SInv = [
      [S[1][1] / detS, -S[0][1] / detS],
      [-S[1][0] / detS, S[0][0] / detS]
    ];
    
    const PHt = this.matMult(this.P, Ht);
    const K = this.matMult(PHt, SInv);
    
    const Ky = [
      K[0][0] * y[0] + K[0][1] * y[1],
      K[1][0] * y[0] + K[1][1] * y[1],
      K[2][0] * y[0] + K[2][1] * y[1],
      K[3][0] * y[0] + K[3][1] * y[1]
    ];
    
    for (let i = 0; i < 4; i++) {
      this.x[i] += Ky[i];
    }
    
    const KH = this.matMult(K, H);
    const I = [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1]
    ];
    const IminusKH = this.matSub(I, KH);
    this.P = this.matMult(IminusKH, this.P);
  }

  getPosition() {
    return {
      x: this.x[0],
      y: this.x[1],
      vx: this.x[2],
      vy: this.x[3],
      speed: Math.sqrt(this.x[2] * this.x[2] + this.x[3] * this.x[3])
    };
  }

  getUncertainty() {
    return {
      x: Math.sqrt(Math.max(this.P[0][0], 0)),
      y: Math.sqrt(Math.max(this.P[1][1], 0))
    };
  }

  getMahalanobisDistance(measX, measY) {
    if (!this.isInitialized) return 0;
    
    const dx = measX - this.x[0];
    const dy = measY - this.x[1];
    
    const px = this.P[0][0];
    const py = this.P[1][1];
    const pxy = this.P[0][1];
    
    const det = px * py - pxy * pxy;
    if (Math.abs(det) < 1e-10) return Infinity;
    
    const invPx = py / det;
    const invPy = px / det;
    const invPxy = -pxy / det;
    
    const dist2 = dx * dx * invPx + dy * dy * invPy + 2 * dx * dy * invPxy;
    return Math.sqrt(Math.max(dist2, 0));
  }

  matMult(A, B) {
    const rowsA = A.length;
    const colsA = A[0].length;
    const colsB = B[0].length;
    
    const result = [];
    for (let i = 0; i < rowsA; i++) {
      result[i] = [];
      for (let j = 0; j < colsB; j++) {
        result[i][j] = 0;
        for (let k = 0; k < colsA; k++) {
          result[i][j] += A[i][k] * B[k][j];
        }
      }
    }
    return result;
  }

  matAdd(A, B) {
    const result = [];
    for (let i = 0; i < A.length; i++) {
      result[i] = [];
      for (let j = 0; j < A[0].length; j++) {
        result[i][j] = A[i][j] + B[i][j];
      }
    }
    return result;
  }

  matSub(A, B) {
    const result = [];
    for (let i = 0; i < A.length; i++) {
      result[i] = [];
      for (let j = 0; j < A[0].length; j++) {
        result[i][j] = A[i][j] - B[i][j];
      }
    }
    return result;
  }

  transpose(M) {
    const rows = M.length;
    const cols = M[0].length;
    const result = [];
    for (let j = 0; j < cols; j++) {
      result[j] = [];
      for (let i = 0; i < rows; i++) {
        result[j][i] = M[i][j];
      }
    }
    return result;
  }
}

module.exports = KalmanFilter;
