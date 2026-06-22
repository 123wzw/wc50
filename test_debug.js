const http = require('http');

function getLocations() {
  return new Promise((resolve, reject) => {
    http.get('http://localhost:3000/api/locations', (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}

async function test() {
  console.log('=== 详细状态调试 ===\n');
  
  // 先收集 30 秒的数据
  const allSamples = [];
  for (let i = 0; i < 30; i++) {
    const result = await getLocations();
    allSamples.push(result.locations);
    await new Promise(r => setTimeout(r, 1000));
  }
  
  // 分析每个设备
  const firstSample = allSamples[0];
  const lastSample = allSamples[allSamples.length - 1];
  
  for (const loc0 of firstSample) {
    const mac = loc0.mac;
    
    // 收集所有位置
    const positions = [];
    for (const sample of allSamples) {
      const loc = sample.find(l => l.mac === mac);
      if (loc) positions.push(loc);
    }
    
    // 计算统计
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let sumX = 0, sumY = 0;
    
    for (const p of positions) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
      sumX += p.x;
      sumY += p.y;
    }
    
    const meanX = sumX / positions.length;
    const meanY = sumY / positions.length;
    
    let maxDisp = 0;
    for (const p of positions) {
      const dx = p.x - meanX;
      const dy = p.y - meanY;
      maxDisp = Math.max(maxDisp, Math.sqrt(dx*dx + dy*dy));
    }
    
    const lastLoc = positions[positions.length - 1];
    const isStationary = lastLoc.filterInfo?.stationary;
    const rejected = lastLoc.filterInfo?.rejected;
    const rejectReason = lastLoc.filterInfo?.rejectReason;
    
    const status = isStationary ? '✅ 静止' : '🔄 移动';
    
    console.log(`${status} ${mac.substring(0, 14)}...`);
    console.log(`   X范围: ${minX.toFixed(1)} ~ ${maxX.toFixed(1)} (${(maxX-minX).toFixed(1)}m)`);
    console.log(`   Y范围: ${minY.toFixed(1)} ~ ${maxY.toFixed(1)} (${(maxY-minY).toFixed(1)}m)`);
    console.log(`   最大离散度: ${maxDisp.toFixed(1)}m`);
    console.log(`   被拒: ${rejected ? '是 (' + rejectReason + ')' : '否'}`);
    console.log('');
  }
  
  console.log('=== 静止阈值 ===');
  console.log('stationaryThreshold (进入soft): 50m');
  console.log('stationaryLockThreshold (进入locked): 8m');
  console.log('');
  console.log('离散度 < 50m 应该能进入soft阶段');
}

test().catch(console.error);
