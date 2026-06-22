const WebSocket = require('ws');

const ws = new WebSocket('ws://localhost:3000');

let messageCount = 0;
const expectedTypes = new Set();

ws.on('open', () => {
  console.log('✅ WebSocket 连接成功');
  console.log('\n等待接收消息...\n');
  
  setTimeout(() => {
    console.log('\n=== 测试结果 ===');
    console.log(`接收消息总数: ${messageCount}`);
    console.log(`消息类型: ${Array.from(expectedTypes).join(', ')}`);
    
    const allTypes = ['ap_devices', 'map_config', 'locations_update', 'heatmap_update', 'congestion_update'];
    const missingTypes = allTypes.filter(t => !expectedTypes.has(t));
    
    if (missingTypes.length > 0) {
      console.log(`❌ 缺失消息类型: ${missingTypes.join(', ')}`);
      process.exit(1);
    } else {
      console.log('✅ 所有消息类型正常接收');
      process.exit(0);
    }
  }, 15000);
});

ws.on('message', (data) => {
  try {
    const msg = JSON.parse(data.toString());
    messageCount++;
    expectedTypes.add(msg.type);
    
    switch (msg.type) {
      case 'heatmap_update':
        console.log(`🔥 [热力图] ${msg.points?.length || 0} 个热点, maxValue: ${msg.maxValue?.toFixed(2)}`);
        break;
      case 'congestion_update':
        console.log(`🚨 [拥堵预测] ${msg.congestedAreas?.length || 0} 个预警区域, ${msg.predictions?.length || 0} 个预测`);
        if (msg.congestedAreas && msg.congestedAreas.length > 0) {
          const area = msg.congestedAreas[0];
          console.log(`   例: (${area.x}, ${area.y}) 等级: ${area.level}, 趋势: ${area.isIncreasing ? '上升' : '稳定'}`);
        }
        break;
      case 'locations_update':
        console.log(`📍 [位置更新] ${msg.locations?.length || 0} 个设备`);
        break;
      case 'ap_devices':
        console.log(`📡 [AP设备] ${msg.devices?.length || 0} 个`);
        break;
      case 'map_config':
        console.log(`🗺️ [地图配置] ${msg.config?.width}x${msg.config?.height}`);
        break;
      default:
        console.log(`📦 [其他] ${msg.type}`);
    }
  } catch (e) {
    console.error('❌ 消息解析错误:', e.message);
  }
});

ws.on('error', (error) => {
  console.error('❌ WebSocket 错误:', error.message);
  process.exit(1);
});

ws.on('close', () => {
  console.log('🔌 WebSocket 连接关闭');
});
