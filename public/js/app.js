class IndoorPositioningApp {
  constructor() {
    this.map = null;
    this.mapWidth = 800;
    this.mapHeight = 600;
    this.apDevices = [];
    this.apMarkers = {};
    this.deviceMarkers = {};
    this.deviceTrails = {};
    this.trailLines = {};
    this.historyData = {};
    this.playbackState = {
      isPlaying: false,
      currentTime: 0,
      totalDuration: 0,
      speed: 1,
      playInterval: null,
      historyMarkers: {},
      historyTrails: {}
    };
    this.selectedDevice = null;
    this.ws = null;
    this.showLabels = true;
    this.showAPs = true;
    this.showTrails = true;
    this.showHeatmap = true;
    this.showCongestion = true;
    this.heatmapLayer = null;
    this.heatmapConfig = {
      radius: 40,
      blur: 25,
      maxOpacity: 0.6,
      max: 8,
      minOpacity: 0.1
    };
    this.congestionMarkers = {};
    this.congestionCircles = {};
    
    this.init();
  }
  
  init() {
    this.initMap();
    this.connectWebSocket();
    this.bindEvents();
  }
  
  initMap() {
    const mapBounds = [[0, 0], [this.mapHeight, this.mapWidth]];
    
    this.map = L.map('map', {
      crs: L.CRS.Simple,
      minZoom: -2,
      maxZoom: 3,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      attributionControl: true,
      zoomControl: true
    });
    
    this.map.setView([this.mapHeight / 2, this.mapWidth / 2], -1);
    this.map.setMaxBounds(mapBounds);
    
    L.rectangle(mapBounds, {
      color: '#334155',
      weight: 2,
      fillColor: '#1e293b',
      fillOpacity: 1
    }).addTo(this.map);
    
    this.drawMapDetails();
    
    this.map.on('mousemove', (e) => {
      const x = Math.round(e.latlng.lng);
      const y = Math.round(e.latlng.lat);
      document.getElementById('mapInfo').textContent = `坐标: (${x}, ${y})`;
    });
    
    this.map.on('click', () => {
      this.selectedDevice = null;
      this.updateDeviceListSelection();
    });
    
    this.initHeatmapLayer();
  }
  
  initHeatmapLayer() {
    this.heatmapLayer = L.heatLayer([], {
      radius: this.heatmapConfig.radius,
      blur: this.heatmapConfig.blur,
      max: this.heatmapConfig.max,
      maxZoom: 10,
      minOpacity: this.heatmapConfig.minOpacity,
      gradient: {
        0.0: 'rgba(0, 0, 255, 0)',
        0.2: 'rgba(0, 255, 255, 0.4)',
        0.4: 'rgba(0, 255, 0, 0.6)',
        0.6: 'rgba(255, 255, 0, 0.8)',
        0.8: 'rgba(255, 128, 0, 0.9)',
        1.0: 'rgba(255, 0, 0, 1)'
      }
    });
    
    if (this.showHeatmap) {
      this.heatmapLayer.addTo(this.map);
    }
  }
  
  drawMapDetails() {
    const storeAreas = [
      { name: '优衣库', bounds: [[50, 50], [150, 250]], color: '#1e3a5f' },
      { name: 'ZARA', bounds: [[50, 280], [150, 480]], color: '#1e3a5f' },
      { name: 'H&M', bounds: [[50, 510], [150, 750]], color: '#1e3a5f' },
      { name: '美食广场', bounds: [[400, 550], [550, 750]], color: '#2d1f3d' },
      { name: '星巴克', bounds: [[200, 50], [300, 180]], color: '#1a2f2a' },
      { name: '中庭广场', bounds: [[200, 250], [400, 550]], color: '#1e293b' },
      { name: '休息区', bounds: [[450, 200], [550, 400]], color: '#1e293b' },
      { name: '儿童乐园', bounds: [[420, 50], [550, 180]], color: '#2d2a1f' }
    ];
    
    for (const area of storeAreas) {
      const rect = L.rectangle(area.bounds, {
        color: '#334155',
        weight: 1,
        fillColor: area.color,
        fillOpacity: 0.6
      }).addTo(this.map);
      
      const centerLat = (area.bounds[0][0] + area.bounds[1][0]) / 2;
      const centerLng = (area.bounds[0][1] + area.bounds[1][1]) / 2;
      
      L.marker([centerLat, centerLng], {
        icon: L.divIcon({
          className: 'store-label',
          html: `<div style="font-size: 12px; color: #94a3b8; text-align: center; 
                   white-space: nowrap; font-weight: 500; text-shadow: 0 1px 2px rgba(0,0,0,0.8);">${area.name}</div>`,
          iconSize: [0, 0]
        }),
        interactive: false
      }).addTo(this.map);
    }
    
    const corridors = [
      [[180, 20], [180, 580]],
      [[380, 20], [380, 580]],
      [[570, 20], [570, 580]],
      [[30, 200], [770, 200]],
      [[30, 350], [770, 350]],
      [[30, 500], [770, 500]]
    ];
    
    for (const corridor of corridors) {
      L.polyline(corridor, {
        color: '#475569',
        weight: 2,
        opacity: 0.5,
        dashArray: '5, 10'
      }).addTo(this.map);
    }
    
    const entrances = [
      { name: '1号门', pos: [5, 300] },
      { name: '2号门', pos: [595, 400] },
      { name: '3号门', pos: [300, 5] }
    ];
    
    for (const entrance of entrances) {
      L.marker(entrance.pos, {
        icon: L.divIcon({
          className: 'entrance-label',
          html: `<div style="font-size: 11px; color: #10b981; background: rgba(16, 185, 129, 0.15);
                   padding: 2px 8px; border-radius: 4px; border: 1px solid rgba(16, 185, 129, 0.3);
                   font-weight: 500;">${entrance.name}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        }),
        interactive: false
      }).addTo(this.map);
    }
  }
  
  connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    
    this.updateConnectionStatus('connecting');
    
    this.ws = new WebSocket(wsUrl);
    
    this.ws.onopen = () => {
      console.log('[WS] Connected');
      this.updateConnectionStatus('connected');
    };
    
    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.handleMessage(data);
      } catch (e) {
        console.error('[WS] Message parse error:', e);
      }
    };
    
    this.ws.onclose = () => {
      console.log('[WS] Disconnected');
      this.updateConnectionStatus('error');
      setTimeout(() => this.connectWebSocket(), 3000);
    };
    
    this.ws.onerror = (error) => {
      console.error('[WS] Error:', error);
      this.updateConnectionStatus('error');
    };
  }
  
  handleMessage(data) {
    switch (data.type) {
      case 'ap_devices':
        this.apDevices = data.devices;
        this.renderAPDevices();
        document.getElementById('apCount').textContent = data.devices.length;
        break;
        
      case 'map_config':
        if (data.config) {
          this.mapWidth = data.config.width;
          this.mapHeight = data.config.height;
        }
        break;
        
      case 'locations_update':
        this.handleLocationsUpdate(data.locations);
        break;
        
      case 'heatmap_update':
        this.handleHeatmapUpdate(data);
        break;
        
      case 'congestion_update':
        this.handleCongestionUpdate(data);
        break;
        
      case 'pong':
        break;
    }
  }
  
  renderAPDevices() {
    for (const apId in this.apMarkers) {
      this.map.removeLayer(this.apMarkers[apId]);
    }
    this.apMarkers = {};
    
    if (!this.showAPs) return;
    
    for (const ap of this.apDevices) {
      const apIcon = L.divIcon({
        className: 'ap-marker',
        html: `
          <div style="position: relative;">
            <div style="width: 20px; height: 20px; background: #f59e0b; 
                 border-radius: 50%; box-shadow: 0 0 12px rgba(245, 158, 11, 0.6);
                 display: flex; align-items: center; justify-content: center;
                 font-size: 10px; color: #000; font-weight: bold;">
              📡
            </div>
            <div style="position: absolute; top: -12px; left: 50%; transform: translateX(-50%);
                 width: 6px; height: 6px; background: #f59e0b; border-radius: 50%;
                 animation: ap-pulse 2s ease-in-out infinite;"></div>
          </div>
        `,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      });
      
      const marker = L.marker([ap.y, ap.x], { icon: apIcon }).addTo(this.map);
      marker.bindTooltip(ap.name, {
        permanent: true,
        direction: 'top',
        offset: [0, -8],
        className: 'ap-marker-label'
      });
      
      this.apMarkers[ap.id] = marker;
    }
  }
  
  handleLocationsUpdate(locations) {
    document.getElementById('onlineCount').textContent = locations.length;
    
    const activeMacs = new Set();
    
    for (const loc of locations) {
      activeMacs.add(loc.mac);
      this.updateDeviceMarker(loc);
    }
    
    for (const mac in this.deviceMarkers) {
      if (!activeMacs.has(mac)) {
        this.removeDevice(mac);
      }
    }
    
    this.updateDeviceList(locations);
  }
  
  updateDeviceMarker(location) {
    const { mac, x, y, rssi } = location;
    
    if (!this.deviceMarkers[mac]) {
      const color = this.getDeviceColor(mac);
      
      const deviceIcon = L.divIcon({
        className: 'device-marker',
        html: `
          <div style="position: relative;">
            <div style="width: 14px; height: 14px; background: ${color};
                 border-radius: 50%; box-shadow: 0 0 10px ${color};
                 border: 2px solid #fff;"></div>
            <div style="position: absolute; top: 50%; left: 50%;
                 transform: translate(-50%, -50%);
                 width: 28px; height: 28px; border: 1.5px solid ${color};
                 border-radius: 50%; opacity: 0.4;
                 animation: device-ping 2s ease-out infinite;"></div>
          </div>
        `,
        iconSize: [14, 14],
        iconAnchor: [7, 7]
      });
      
      const marker = L.marker([y, x], { icon: deviceIcon }).addTo(this.map);
      
      const label = L.marker([y, x], {
        icon: L.divIcon({
          className: 'device-label',
          html: `<div class="device-marker-label">${mac.substring(0, 8)}...</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, -14]
        }),
        interactive: false
      }).addTo(this.map);
      
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        this.selectDevice(mac);
      });
      
      this.deviceMarkers[mac] = { marker, label, color };
      
      if (this.showTrails) {
        this.deviceTrails[mac] = [];
        this.trailLines[mac] = L.polyline([], {
          color: color,
          weight: 2,
          opacity: 0.6,
          lineCap: 'round',
          lineJoin: 'round'
        }).addTo(this.map);
      }
    }
    
    const markerData = this.deviceMarkers[mac];
    if (markerData) {
      markerData.marker.setLatLng([y, x]);
      markerData.label.setLatLng([y, x]);
      markerData.label.getElement().style.display = this.showLabels ? 'block' : 'none';
      
      if (this.showTrails && this.trailLines[mac] && this.deviceTrails[mac]) {
        this.deviceTrails[mac].push([y, x]);
        if (this.deviceTrails[mac].length > 30) {
          this.deviceTrails[mac].shift();
        }
        this.trailLines[mac].setLatLngs(this.deviceTrails[mac]);
      }
    }
  }
  
  removeDevice(mac) {
    if (this.deviceMarkers[mac]) {
      this.map.removeLayer(this.deviceMarkers[mac].marker);
      this.map.removeLayer(this.deviceMarkers[mac].label);
      delete this.deviceMarkers[mac];
    }
    if (this.trailLines[mac]) {
      this.map.removeLayer(this.trailLines[mac]);
      delete this.trailLines[mac];
    }
    if (this.deviceTrails[mac]) {
      delete this.deviceTrails[mac];
    }
  }
  
  handleHeatmapUpdate(data) {
    if (!this.heatmapLayer) return;
    
    const points = data.points || [];
    this.heatmapLayer.setLatLngs(points);
  }
  
  handleCongestionUpdate(data) {
    const congestedAreas = data.congestedAreas || [];
    const predictions = data.predictions || [];
    
    document.getElementById('congestionCount').textContent = congestedAreas.length;
    const statEl = document.getElementById('congestionStat');
    if (congestedAreas.length > 0) {
      statEl.classList.add('has-warning');
    } else {
      statEl.classList.remove('has-warning');
    }
    
    if (!this.showCongestion) {
      this.clearCongestionMarkers();
      return;
    }
    
    const activeKeys = new Set();
    
    for (const area of congestedAreas) {
      const key = area.cellKey || `${area.x},${area.y}`;
      activeKeys.add(key);
      
      const isCongested = area.isCongested;
      const isWarning = area.willBeCongested && !isCongested;
      
      if (!this.congestionMarkers[key]) {
        this.createCongestionMarker(key, area);
      }
      
      this.updateCongestionMarker(key, area);
    }
    
    for (const key in this.congestionMarkers) {
      if (!activeKeys.has(key)) {
        this.removeCongestionMarker(key);
      }
    }
  }
  
  createCongestionMarker(key, area) {
    const x = area.x;
    const y = area.y;
    
    const marker = L.marker([y, x], {
      icon: L.divIcon({
        className: 'congestion-marker',
        html: this._getCongestionIconHtml(area),
        iconSize: [0, 0]
      }),
      interactive: true,
      zIndexOffset: 1000
    });
    
    const circle = L.circle([y, x], {
      radius: this._getCongestionRadius(area),
      color: area.isCongested ? '#ef4444' : '#f59e0b',
      weight: 2,
      fillColor: area.isCongested ? '#ef4444' : '#f59e0b',
      fillOpacity: 0.3,
      interactive: false,
      className: 'congestion-circle'
    });
    
    marker.bindTooltip(this._getCongestionTooltip(area), {
      permanent: false,
      direction: 'top',
      offset: [0, -10]
    });
    
    if (this.showCongestion) {
      circle.addTo(this.map);
      marker.addTo(this.map);
    }
    
    this.congestionMarkers[key] = { marker, circle, area };
  }
  
  updateCongestionMarker(key, area) {
    const markerData = this.congestionMarkers[key];
    if (!markerData) return;
    
    markerData.area = area;
    
    const iconHtml = this._getCongestionIconHtml(area);
    markerData.marker.setIcon(L.divIcon({
      className: 'congestion-marker',
      html: iconHtml,
      iconSize: [0, 0]
    }));
    
    markerData.circle.setStyle({
      radius: this._getCongestionRadius(area),
      color: area.isCongested ? '#ef4444' : '#f59e0b',
      fillColor: area.isCongested ? '#ef4444' : '#f59e0b'
    });
    
    markerData.marker.setTooltipContent(this._getCongestionTooltip(area));
  }
  
  removeCongestionMarker(key) {
    const markerData = this.congestionMarkers[key];
    if (!markerData) return;
    
    this.map.removeLayer(markerData.marker);
    this.map.removeLayer(markerData.circle);
    delete this.congestionMarkers[key];
  }
  
  clearCongestionMarkers() {
    for (const key in this.congestionMarkers) {
      this.removeCongestionMarker(key);
    }
  }
  
  _getCongestionIconHtml(area) {
    const isCongested = area.isCongested;
    const color = isCongested ? '#ef4444' : '#f59e0b';
    const severity = area.level || 'medium';
    
    const sizeMap = {
      low: 24,
      medium: 30,
      high: 36,
      severe: 44
    };
    
    const size = sizeMap[severity] || 30;
    
    const label = isCongested ? '拥堵' : '预警';
    const animClass = isCongested ? 'danger-pulse' : 'warning-pulse';
    
    return `
      <div style="position: relative; width: ${size}px; height: ${size}px; transform: translate(-50%, -50%);">
        <div style="
          position: absolute;
          top: 50%;
          left: 50%;
          width: ${size}px;
          height: ${size}px;
          background: ${color};
          border-radius: 50%;
          transform: translate(-50%, -50%);
          animation: ${animClass} 1s ease-in-out infinite;
          box-shadow: 0 0 20px ${color};
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          font-weight: bold;
          color: #fff;
          border: 2px solid #fff;
        ">
          ${label}
        </div>
        <div style="
          position: absolute;
          top: 50%;
          left: 50%;
          width: ${size + 10}px;
          height: ${size + 10}px;
          border: 3px solid ${color};
          border-radius: 50%;
          animation: warning-ring 1.5s ease-out infinite;
          opacity: 0.6;
        "></div>
      </div>
    `;
  }
  
  _getCongestionRadius(area) {
    const severity = area.level || 'medium';
    const radiusMap = {
      low: 25,
      medium: 35,
      high: 45,
      severe: 60
    };
    return radiusMap[severity] || 35;
  }
  
  _getCongestionTooltip(area) {
    const isCongested = area.isCongested;
    const isWarning = area.willBeCongested && !isCongested;
    const statusText = isCongested ? '当前拥堵' : isWarning ? '即将拥堵' : '正常';
    const levelText = {
      low: '轻度',
      medium: '中度',
      high: '高度',
      severe: '严重'
    }[area.level] || '中度';
    
    const trendText = area.isIncreasing ? '📈 上升' : '📊 稳定';
    
    return `
      <div style="font-size: 12px; line-height: 1.5;">
        <strong style="color: ${isCongested ? '#ef4444' : '#f59e0b'};">
          ${statusText} (${levelText})
        </strong><br/>
        <span style="color: #94a3b8;">当前密度:</span> 
        ${area.currentNormalized.toFixed(2)}<br/>
        <span style="color: #94a3b8;">预测密度:</span> 
        ${area.predictedNormalized.toFixed(2)}<br/>
        <span style="color: #94a3b8;">趋势:</span> ${trendText}<br/>
        <span style="color: #64748b; font-size: 10px;">
          预测: 未来10分钟
        </span>
      </div>
    `;
  }
  
  getDeviceColor(mac) {
    const colors = [
      '#38bdf8', '#f472b6', '#34d399', '#fbbf24',
      '#a78bfa', '#fb7185', '#2dd4bf', '#fb923c'
    ];
    let hash = 0;
    for (let i = 0; i < mac.length; i++) {
      hash = mac.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }
  
  updateDeviceList(locations) {
    const listEl = document.getElementById('deviceList');
    
    if (locations.length === 0) {
      listEl.innerHTML = '<div class="empty-hint">暂无设备数据</div>';
      return;
    }
    
    const sorted = [...locations].sort((a, b) => b.rssi - a.rssi);
    
    listEl.innerHTML = sorted.map(loc => {
      const rssiClass = loc.rssi > -50 ? '' : loc.rssi > -70 ? 'weak' : 'poor';
      const selected = this.selectedDevice === loc.mac ? 'selected' : '';
      return `
        <div class="device-item ${selected}" data-mac="${loc.mac}">
          <span class="device-mac">${loc.mac}</span>
          <span class="device-rssi ${rssiClass}">${loc.rssi} dBm</span>
        </div>
      `;
    }).join('');
    
    listEl.querySelectorAll('.device-item').forEach(item => {
      item.addEventListener('click', () => {
        this.selectDevice(item.dataset.mac);
      });
    });
  }
  
  selectDevice(mac) {
    this.selectedDevice = mac;
    this.updateDeviceListSelection();
    
    if (this.deviceMarkers[mac]) {
      const marker = this.deviceMarkers[mac].marker;
      this.map.panTo(marker.getLatLng());
    }
  }
  
  updateDeviceListSelection() {
    document.querySelectorAll('.device-item').forEach(item => {
      item.classList.toggle('selected', item.dataset.mac === this.selectedDevice);
    });
  }
  
  updateConnectionStatus(status) {
    const statusEl = document.getElementById('connectionStatus');
    const textEl = document.getElementById('statusText');
    
    statusEl.classList.remove('connected', 'error');
    
    switch (status) {
      case 'connected':
        statusEl.classList.add('connected');
        textEl.textContent = '已连接';
        break;
      case 'connecting':
        textEl.textContent = '连接中...';
        break;
      case 'error':
        statusEl.classList.add('error');
        textEl.textContent = '连接失败';
        break;
    }
  }
  
  bindEvents() {
    document.getElementById('showAPs').addEventListener('change', (e) => {
      this.showAPs = e.target.checked;
      this.renderAPDevices();
    });
    
    document.getElementById('showLabels').addEventListener('change', (e) => {
      this.showLabels = e.target.checked;
      for (const mac in this.deviceMarkers) {
        const label = this.deviceMarkers[mac].label;
        if (label.getElement()) {
          label.getElement().style.display = this.showLabels ? 'block' : 'none';
        }
      }
    });
    
    document.getElementById('showTrails').addEventListener('change', (e) => {
      this.showTrails = e.target.checked;
      if (this.showTrails) {
        for (const mac in this.deviceMarkers) {
          if (!this.trailLines[mac]) {
            const color = this.deviceMarkers[mac].color;
            this.deviceTrails[mac] = [];
            this.trailLines[mac] = L.polyline([], {
              color: color,
              weight: 2,
              opacity: 0.6
            }).addTo(this.map);
          }
        }
      } else {
        for (const mac in this.trailLines) {
          this.map.removeLayer(this.trailLines[mac]);
        }
        this.trailLines = {};
        this.deviceTrails = {};
      }
    });
    
    document.getElementById('loadHistoryBtn').addEventListener('click', () => {
      this.loadHistoryData();
    });
    
    document.getElementById('playBtn').addEventListener('click', () => {
      this.startPlayback();
    });
    
    document.getElementById('pauseBtn').addEventListener('click', () => {
      this.pausePlayback();
    });
    
    document.getElementById('resetBtn').addEventListener('click', () => {
      this.resetPlayback();
    });
    
    document.getElementById('playbackSpeed').addEventListener('change', (e) => {
      this.playbackState.speed = parseFloat(e.target.value);
      if (this.playbackState.isPlaying) {
        this.pausePlayback();
        this.startPlayback();
      }
    });
    
    document.getElementById('progressSlider').addEventListener('input', (e) => {
      const progress = parseInt(e.target.value) / 100;
      this.seekPlayback(progress);
    });
    
    document.getElementById('showHeatmap').addEventListener('change', (e) => {
      this.showHeatmap = e.target.checked;
      if (this.showHeatmap) {
        if (this.heatmapLayer && !this.map.hasLayer(this.heatmapLayer)) {
          this.heatmapLayer.addTo(this.map);
        }
      } else {
        if (this.heatmapLayer && this.map.hasLayer(this.heatmapLayer)) {
          this.map.removeLayer(this.heatmapLayer);
        }
      }
    });
    
    document.getElementById('showCongestion').addEventListener('change', (e) => {
      this.showCongestion = e.target.checked;
      if (this.showCongestion) {
        for (const key in this.congestionMarkers) {
          const data = this.congestionMarkers[key];
          if (!this.map.hasLayer(data.marker)) {
            data.marker.addTo(this.map);
          }
          if (!this.map.hasLayer(data.circle)) {
            data.circle.addTo(this.map);
          }
        }
      } else {
        for (const key in this.congestionMarkers) {
          const data = this.congestionMarkers[key];
          if (this.map.hasLayer(data.marker)) {
            this.map.removeLayer(data.marker);
          }
          if (this.map.hasLayer(data.circle)) {
            this.map.removeLayer(data.circle);
          }
        }
      }
    });
    
    document.getElementById('heatmapRadius').addEventListener('input', (e) => {
      this.heatmapConfig.radius = parseInt(e.target.value);
      if (this.heatmapLayer) {
        this.heatmapLayer.setOptions({
          radius: this.heatmapConfig.radius
        });
      }
    });
    
    document.getElementById('heatmapOpacity').addEventListener('input', (e) => {
      this.heatmapConfig.maxOpacity = parseFloat(e.target.value);
      if (this.heatmapLayer) {
        this.heatmapLayer.setOptions({
          maxOpacity: this.heatmapConfig.maxOpacity
        });
      }
    });
    
    document.getElementById('heatmapMax').addEventListener('input', (e) => {
      this.heatmapConfig.max = parseInt(e.target.value);
      if (this.heatmapLayer) {
        this.heatmapLayer.setOptions({
          max: this.heatmapConfig.max
        });
      }
    });
  }
  
  async loadHistoryData() {
    const timeRange = parseInt(document.getElementById('timeRange').value);
    const endTime = Date.now();
    const startTime = endTime - timeRange;
    
    try {
      const res = await fetch(`/api/history?startTime=${startTime}&endTime=${endTime}`);
      const data = await res.json();
      
      this.historyData = data.history || {};
      this.playbackState.totalDuration = timeRange;
      this.playbackState.currentTime = 0;
      
      const startTimeStr = new Date(startTime).toLocaleTimeString();
      const endTimeStr = new Date(endTime).toLocaleTimeString();
      document.getElementById('currentTime').textContent = startTimeStr;
      document.getElementById('totalTime').textContent = endTimeStr;
      document.getElementById('progressSlider').value = 0;
      
      console.log(`[History] Loaded ${data.devices} devices, ${data.totalPoints} points`);
      
      this.drawAllTrajectories();
      
    } catch (e) {
      console.error('[History] Load failed:', e);
      alert('加载历史数据失败');
    }
  }
  
  drawAllTrajectories() {
    this.clearHistoryLayers();
    
    for (const mac in this.historyData) {
      const points = this.historyData[mac];
      if (points.length < 2) continue;
      
      const color = this.getDeviceColor(mac);
      
      const latlngs = points.map(p => [p.y, p.x]);
      
      this.drawGradientTrail(latlngs, color, mac);
    }
  }
  
  drawGradientTrail(points, color, mac) {
    if (points.length < 2) return;
    
    const segments = [];
    const segmentCount = Math.min(points.length - 1, 50);
    
    for (let i = 0; i < points.length - 1; i++) {
      const progress = i / (points.length - 1);
      const opacity = 0.1 + progress * 0.7;
      
      const line = L.polyline([points[i], points[i + 1]], {
        color: color,
        weight: 2 + progress * 2,
        opacity: opacity,
        lineCap: 'round',
        lineJoin: 'round',
        className: 'history-trail'
      }).addTo(this.map);
      
      segments.push(line);
    }
    
    if (!this.playbackState.historyTrails[mac]) {
      this.playbackState.historyTrails[mac] = [];
    }
    this.playbackState.historyTrails[mac] = segments;
  }
  
  clearHistoryLayers() {
    for (const mac in this.playbackState.historyTrails) {
      for (const seg of this.playbackState.historyTrails[mac]) {
        this.map.removeLayer(seg);
      }
    }
    this.playbackState.historyTrails = {};
    
    for (const mac in this.playbackState.historyMarkers) {
      this.map.removeLayer(this.playbackState.historyMarkers[mac]);
    }
    this.playbackState.historyMarkers = {};
  }
  
  startPlayback() {
    if (Object.keys(this.historyData).length === 0) {
      alert('请先加载历史数据');
      return;
    }
    
    this.clearRealtimeMarkers();
    this.clearHistoryLayers();
    this.drawAllTrajectories();
    
    this.playbackState.isPlaying = true;
    document.getElementById('playBtn').disabled = true;
    document.getElementById('pauseBtn').disabled = false;
    
    const frameDuration = 50;
    
    this.playbackState.playInterval = setInterval(() => {
      this.playbackState.currentTime += frameDuration * this.playbackState.speed;
      
      if (this.playbackState.currentTime >= this.playbackState.totalDuration) {
        this.pausePlayback();
        this.playbackState.currentTime = this.playbackState.totalDuration;
      }
      
      const progress = this.playbackState.currentTime / this.playbackState.totalDuration;
      document.getElementById('progressSlider').value = progress * 100;
      
      const baseTime = Date.now() - this.playbackState.totalDuration;
      const currentPlayTime = baseTime + this.playbackState.currentTime;
      document.getElementById('currentTime').textContent = 
        new Date(currentPlayTime).toLocaleTimeString();
      
      this.updatePlaybackPositions();
      
    }, frameDuration);
  }
  
  pausePlayback() {
    this.playbackState.isPlaying = false;
    document.getElementById('playBtn').disabled = false;
    document.getElementById('pauseBtn').disabled = true;
    
    if (this.playbackState.playInterval) {
      clearInterval(this.playbackState.playInterval);
      this.playbackState.playInterval = null;
    }
  }
  
  resetPlayback() {
    this.pausePlayback();
    this.playbackState.currentTime = 0;
    document.getElementById('progressSlider').value = 0;
    
    const startTime = Date.now() - this.playbackState.totalDuration;
    document.getElementById('currentTime').textContent = 
      new Date(startTime).toLocaleTimeString();
    
    this.clearHistoryLayers();
    this.showRealtimeMarkers();
  }
  
  seekPlayback(progress) {
    if (Object.keys(this.historyData).length === 0) return;
    
    this.playbackState.currentTime = progress * this.playbackState.totalDuration;
    
    const baseTime = Date.now() - this.playbackState.totalDuration;
    const currentPlayTime = baseTime + this.playbackState.currentTime;
    document.getElementById('currentTime').textContent = 
      new Date(currentPlayTime).toLocaleTimeString();
    
    if (this.playbackState.isPlaying) {
    } else {
      this.clearRealtimeMarkers();
      this.clearHistoryLayers();
      this.drawAllTrajectories();
      this.updatePlaybackPositions();
    }
  }
  
  updatePlaybackPositions() {
    const baseTime = Date.now() - this.playbackState.totalDuration;
    const currentPlayTime = baseTime + this.playbackState.currentTime;
    
    for (const mac in this.historyData) {
      const points = this.historyData[mac];
      if (points.length === 0) continue;
      
      let currentPoint = null;
      let nextPoint = null;
      
      for (let i = 0; i < points.length; i++) {
        if (points[i].timestamp <= currentPlayTime) {
          currentPoint = points[i];
          nextPoint = points[i + 1] || null;
        }
      }
      
      if (currentPoint) {
        let displayPoint = currentPoint;
        
        if (nextPoint && nextPoint.timestamp !== currentPoint.timestamp) {
          const t = (currentPlayTime - currentPoint.timestamp) / 
                    (nextPoint.timestamp - currentPoint.timestamp);
          displayPoint = {
            x: currentPoint.x + (nextPoint.x - currentPoint.x) * t,
            y: currentPoint.y + (nextPoint.y - currentPoint.y) * t
          };
        }
        
        this.updatePlaybackMarker(mac, displayPoint);
      }
    }
  }
  
  updatePlaybackMarker(mac, point) {
    const color = this.getDeviceColor(mac);
    
    if (!this.playbackState.historyMarkers[mac]) {
      const icon = L.divIcon({
        className: 'playback-marker',
        html: `
          <div style="position: relative;">
            <div style="width: 16px; height: 16px; background: ${color};
                 border-radius: 50%; box-shadow: 0 0 15px ${color};
                 border: 2px solid #fff;"></div>
          </div>
        `,
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });
      
      this.playbackState.historyMarkers[mac] = L.marker([point.y, point.x], { icon }).addTo(this.map);
    } else {
      this.playbackState.historyMarkers[mac].setLatLng([point.y, point.x]);
    }
  }
  
  clearRealtimeMarkers() {
    for (const mac in this.deviceMarkers) {
      this.deviceMarkers[mac].marker.setOpacity(0.2);
      this.deviceMarkers[mac].label.setOpacity(0.2);
    }
    for (const mac in this.trailLines) {
      this.trailLines[mac].setStyle({ opacity: 0.1 });
    }
  }
  
  showRealtimeMarkers() {
    for (const mac in this.deviceMarkers) {
      this.deviceMarkers[mac].marker.setOpacity(1);
      this.deviceMarkers[mac].label.setOpacity(1);
    }
    for (const mac in this.trailLines) {
      this.trailLines[mac].setStyle({ opacity: 0.6 });
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes ap-pulse {
      0%, 100% { opacity: 1; transform: translateX(-50%) scale(1); }
      50% { opacity: 0.5; transform: translateX(-50%) scale(1.5); }
    }
    @keyframes device-ping {
      0% { transform: translate(-50%, -50%) scale(0.5); opacity: 0.8; }
      100% { transform: translate(-50%, -50%) scale(2); opacity: 0; }
    }
  `;
  document.head.appendChild(style);
  
  window.app = new IndoorPositioningApp();
});
