const WebSocket = require('ws');
const http = require('http');

const SERVER_URL = 'ws://localhost:3000';
const DEVICES_API = 'http://localhost:3000/api/locations';

let deviceStates = {};
let sampleCount = 0;
const maxSamples = 20;

console.log('=== 静止状态调试 ===\n');

function getDevices() {
  return new Promise((resolve, reject) => {
    http.get(DEVICES_API, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

const ws = new WebSocket(SERVER_URL);

ws.on('open', () => {
  console.log('WebSocket 已连接');
  
  const interval = setInterval(async () => {
    sampleCount++;
    
    const devices = await getDevices();
    
    console.log(`\n--- 第 ${sampleCount} 秒 ---`);
    
    for (const dev of devices) {
      const mac = dev.mac;
      const shortMac = mac.substring(0, 14) + '...';
      
      if (!deviceStates[mac]) {
        deviceStates[mac] = {
          positions: [],
          firstX: dev.x,
          firstY: dev.y
        };
      }
      
      deviceStates[mac].positions.push({ x: dev.x, y: dev.y });
      
      if (deviceStates[mac].positions.length > 20) {
        deviceStates[mac].positions.shift();
      }
      
      const positions = deviceStates[mac].positions;
      
      let sumX = 0, sumY = 0;
      for (const p of positions) {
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
      
      const stationary = dev.filterInfo && dev.filterInfo.stationary;
      const quality = dev.quality != null ? dev.quality : '?';
      
      console.log(`${shortMac}  静止:${stationary ? '✅' : '❌'}  离散度:${maxDisp.toFixed(1)}m  质量:${quality}%`);
    }
    
    if (sampleCount >= maxSamples) {
      clearInterval(interval);
      ws.close();
      console.log('\n=== 测试结束 ===');
    }
  }, 1000);
});

ws.on('error', (err) => {
  console.error('WebSocket 错误:', err.message);
});
