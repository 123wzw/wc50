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
  console.log('测试定位稳定性 - 连续采集 10 次位置...');
  console.log('');
  
  const samples = [];
  
  for (let i = 0; i < 10; i++) {
    const result = await getLocations();
    samples.push(result.locations);
    await new Promise(r => setTimeout(r, 500));
  }
  
  const firstDevices = {};
  for (const loc of samples[0]) {
    firstDevices[loc.mac] = { x: loc.x, y: loc.y };
  }
  
  console.log('=== 各设备位移统计（10次采样的位置偏移）');
  console.log('');
  
  for (const mac in firstDevices) {
    let maxDist = 0;
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    
    for (const sample of samples) {
      const loc = sample.find(l => l.mac === mac);
      if (loc) {
        const dx = loc.x - firstDevices[mac].x;
        const dy = loc.y - firstDevices[mac].y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        maxDist = Math.max(maxDist, dist);
        minX = Math.min(minX, loc.x);
        maxX = Math.max(maxX, loc.x);
        minY = Math.min(minY, loc.y);
        maxY = Math.max(maxY, loc.y);
      }
    }
    
    const xSpread = maxX - minX;
    const ySpread = maxY - minY;
    
    const lastLoc = samples[samples.length - 1].find(l => l.mac === mac);
    
    console.log(`MAC: ${mac.substring(0, 14)}...`);
    console.log(`  X范围: ${minX.toFixed(1)} ~ ${maxX.toFixed(1)} (波动 ${xSpread.toFixed(1)} 米)`);
    console.log(`  Y范围: ${minY.toFixed(1)} ~ ${maxY.toFixed(1)} (波动 ${ySpread.toFixed(1)} 米)`);
    console.log(`  最大偏移: ${maxDist.toFixed(1)} 米`);
    
    if (lastLoc?.filterInfo) {
      console.log(`  静止状态: ${lastLoc.filterInfo.stationary ? '是' : '否'}`);
      console.log(`  信号质量: ${(lastLoc.filterInfo.quality * 100).toFixed(0)}%`);
      if (lastLoc.filterInfo.rejected) {
        console.log(`  上次被拒原因: ${lastLoc.filterInfo.rejectReason}`);
      }
    }
    console.log('');
  }
}

test().catch(console.error);
