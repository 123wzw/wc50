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
  console.log('=== 60秒后稳定性测试 ===');
  console.log('');
  
  const samples = [];
  
  for (let i = 0; i < 15; i++) {
    const result = await getLocations();
    samples.push(result.locations);
    await new Promise(r => setTimeout(r, 1000));
  }
  
  const firstDevices = {};
  for (const loc of samples[0]) {
    firstDevices[loc.mac] = { x: loc.x, y: loc.y };
  }
  
  let stationaryCount = 0;
  let movingCount = 0;
  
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
    
    const lastLoc = samples[samples.length - 1].find(l => l.mac === mac);
    const isStationary = lastLoc?.filterInfo?.stationary;
    
    if (isStationary) stationaryCount++;
    else movingCount++;
    
    const xSpread = maxX - minX;
    const ySpread = maxY - minY;
    
    const status = isStationary ? '✅ 静止' : '🔄 移动';
    
    console.log(`${status} ${mac.substring(0, 14)}...`);
    console.log(`   波动: X=${xSpread.toFixed(1)}m, Y=${ySpread.toFixed(1)}m, 最大偏移=${maxDist.toFixed(1)}m`);
    if (lastLoc?.filterInfo) {
      console.log(`   质量: ${(lastLoc.filterInfo.quality * 100).toFixed(0)}%, 被拒: ${lastLoc.filterInfo.rejected ? '是' : '否'}`);
    }
    console.log('');
  }
  
  console.log('=== 总结 ===');
  console.log('静止设备数:', stationaryCount);
  console.log('移动设备数:', movingCount);
}

test().catch(console.error);
