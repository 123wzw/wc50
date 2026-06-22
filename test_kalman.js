const KalmanFilter = require('./server/utils/kalmanFilter');

const kf = new KalmanFilter({
  processNoise: 0.15,
  measurementNoise: 50.0
});

console.log('=== 卡尔曼滤波测试 ===');
console.log('过程噪声: 0.15 (加速度标准差?)');
console.log('测量噪声: 50.0 (标准差，米)');
console.log('');

// 固定在 (100, 200) 的位置，加 ±30米噪声
const trueX = 100;
const trueY = 200;

kf.init(100 + (Math.random()-0.5)*60, 200 + (Math.random()-0.5)*60);

console.log('初始位置:', kf.getPosition().x.toFixed(1), kf.getPosition().y.toFixed(1));
console.log('初始不确定性:', kf.getUncertainty().x.toFixed(1), kf.getUncertainty().y.toFixed(1));
console.log('');

for (let i = 0; i < 30; i++) {
  kf.predict(1.0);
  const measX = trueX + (Math.random() - 0.5) * 100;
  const measY = trueY + (Math.random() - 0.5) * 100;
  kf.update(measX, measY, 50);
  
  const pos = kf.getPosition();
  const unc = kf.getUncertainty();
  console.log(`第${i+1}秒: 估计=(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}) 不确定性=(${unc.x.toFixed(1)}, ${unc.y.toFixed(1)}) 测量=(${measX.toFixed(1)}, ${measY.toFixed(1)})`);
}
