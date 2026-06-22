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
  console.log('=== 单个设备位置跟踪（20秒）===\n');
  
  // 先获取一次，拿到一个设备
  const first = await getLocations();
  if (!first.locations || first.locations.length === 0) {
    console.log('没有设备');
    return;
  }
  
  // 选一个看起来波动大的设备（后面再确认）
  const targetMac = first.locations[0].mac;
  console.log(`跟踪设备: ${targetMac}\n`);
  
  // 采集 20 次
  const positions = [];
  for (let i = 0; i < 20; i++) {
    const result = await getLocations();
    const loc = result.locations.find(l => l.mac === targetMac);
    if (loc) {
      positions.push({
        t: i,
        x: loc.x,
        y: loc.y,
        stationary: loc.filterInfo?.stationary,
        rejected: loc.filterInfo?.rejected
      });
      console.log(`第${i.toString().padStart(2)}秒: x=${loc.x.toFixed(1)}, y=${loc.y.toFixed(1)}, 静止=${loc.filterInfo?.stationary ? '是' : '否'}, 被拒=${loc.filterInfo?.rejected ? '是' : '否'}`);
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  
  // 统计
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  for (const p of positions) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  
  console.log(`\n=== 统计 ===`);
  console.log(`X范围: ${minX.toFixed(1)} ~ ${maxX.toFixed(1)} (波动 ${(maxX-minX).toFixed(1)}m)`);
  console.log(`Y范围: ${minY.toFixed(1)} ~ ${maxY.toFixed(1)} (波动 ${(maxY-minY).toFixed(1)}m)`);
  
  // 计算每秒的位移
  console.log(`\n=== 每秒位移 ===`);
  for (let i = 1; i < positions.length; i++) {
    const dx = positions[i].x - positions[i-1].x;
    const dy = positions[i].y - positions[i-1].y;
    const dist = Math.sqrt(dx*dx + dy*dy);
    console.log(`${i-1} -> ${i}: ${dist.toFixed(1)}m`);
  }
}

test().catch(console.error);
