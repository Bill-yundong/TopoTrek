import { createSignal, onMount } from 'solid-js'
import { motion, AnimatePresence } from 'framer-motion'
import TerrainViewer from './components/TerrainViewer'
import ElevationProfile from './components/ElevationProfile'
import StaminaMonitor from './components/StaminaMonitor'
import {
  state,
  setCurrentLocation,
  setTargetLocation,
  setTerrainCenter,
  setIsLoading,
  setLoadingProgress,
  setCurrentPath,
  setStaminaMetrics,
  setAnalysisResult
} from './store/appStore'
import { generatePathBetween } from './services/elevation'
import { getCacheStats, clearCache } from './services/terrainCache'
import type {
  GeoCoordinate,
  ElevationPoint,
  HikingPath,
  PathAnalysisResult
} from './types'

interface WorkerMessage {
  type: 'analyzePath' | 'calculateStamina'
  payload: any
  requestId: string
}

interface WorkerResponse {
  type: 'success' | 'error' | 'progress'
  payload: any
  requestId: string
  progress?: number
}

const App = () => {
  const [startLat, setStartLat] = createSignal('40.7128')
  const [startLng, setStartLng] = createSignal('-74.0060')
  const [endLat, setEndLat] = createSignal('40.7580')
  const [endLng, setEndLng] = createSignal('-73.9855')
  const [pathPoints, setPathPoints] = createSignal<ElevationPoint[]>([])
  const [analysisWorker, setAnalysisWorker] = createSignal<Worker | null>(null)
  const [cacheInfo, setCacheInfo] = createSignal({ totalTiles: 0, totalSize: 0 })
  const [hoveredPointIndex, setHoveredPointIndex] = createSignal<number | null>(null)

  onMount(async () => {
    const worker = new Worker(new URL('./workers/pathAnalysis.worker.ts', import.meta.url), {
      type: 'module'
    })
    
    worker.onmessage = handleWorkerMessage
    setAnalysisWorker(worker)
    
    const stats = await getCacheStats()
    setCacheInfo(stats)
  })

  const handleWorkerMessage = (e: MessageEvent<WorkerResponse>) => {
    const { type, payload, progress } = e.data
    
    if (type === 'progress') {
      setLoadingProgress(progress || 0)
    } else if (type === 'success') {
      setAnalysisResult(payload as PathAnalysisResult)
      setIsLoading(false)
      setLoadingProgress(100)
    } else if (type === 'error') {
      console.error('Worker error:', payload)
      setIsLoading(false)
    }
  }

  const generatePath = async () => {
    const start: GeoCoordinate = {
      lat: parseFloat(startLat()),
      lng: parseFloat(startLng())
    }
    
    const end: GeoCoordinate = {
      lat: parseFloat(endLat()),
      lng: parseFloat(endLng())
    }
    
    setIsLoading(true)
    setLoadingProgress(0)
    
    try {
      const points = await generatePathBetween(start, end, 60)
      setPathPoints(points)
      
      setCurrentLocation(start)
      setTargetLocation(end)
      
      const centerLat = (start.lat + end.lat) / 2
      const centerLng = (start.lng + end.lng) / 2
      setTerrainCenter({ lat: centerLat, lng: centerLng })
      
      let totalDistance = 0
      let totalGain = 0
      let totalLoss = 0
      
      for (let i = 1; i < points.length; i++) {
        totalDistance += points[i].distance || 0
        const elevationDiff = points[i].elevation - points[i - 1].elevation
        if (elevationDiff > 0) {
          totalGain += elevationDiff
        } else {
          totalLoss += Math.abs(elevationDiff)
        }
      }
      
      const maxGradient = Math.max(...points.map(p => Math.abs(p.gradient || 0)))
      let difficulty: 'easy' | 'moderate' | 'hard' | 'extreme' = 'easy'
      if (maxGradient > 20) difficulty = 'extreme'
      else if (maxGradient > 12) difficulty = 'hard'
      else if (maxGradient > 5) difficulty = 'moderate'
      
      const avgSpeed = 4000
      const estimatedTime = (totalDistance / avgSpeed) * 3600
      
      const path: HikingPath = {
        id: `path_${Date.now()}`,
        name: `路径_新建路径`,
        waypoints: points,
        totalDistance,
        totalElevationGain: totalGain,
        totalElevationLoss: totalLoss,
        difficulty,
        estimatedTime,
        segments: []
      }
      
      setCurrentPath(path)
      
      const worker = analysisWorker()
      if (worker) {
        const requestId = `analysis_${Date.now()}`
        worker.postMessage({
          type: 'analyzePath',
          payload: { waypoints: points },
          requestId
        } as WorkerMessage)
      } else {
        setIsLoading(false)
      }
      
    } catch (error) {
      console.error('Failed to generate path:', error)
      setIsLoading(false)
    }
  }

  const handleStaminaChange = (stamina: number) => {
    setStaminaMetrics({ currentStamina: stamina })
  }

  const handleClearCache = async () => {
    await clearCache()
    const stats = await getCacheStats()
    setCacheInfo(stats)
  }

  const formatDistance = (meters: number): string => {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(2)} km`
    }
    return `${Math.round(meters)} m`
  }

  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    
    if (hours > 0) {
      return `${hours}小时${minutes}分钟`
    }
    return `${minutes}分钟`
  }

  return (
    <div class="app-container">
      <div class="main-panel">
        <TerrainViewer
          center={state.terrainCenter}
          zoom={state.zoomLevel}
          path={pathPoints()}
        />
        
        <AnimatePresence>
          {state.isLoading && (
            <motion.div
              class="loading-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <div class="spinner" />
              <div class="loading-text">
                正在生成路径... {state.loadingProgress}%
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        
        {pathPoints().length > 0 && (
          <div class="hud-overlay">
            <motion.div
              class="hud-item"
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
            >
              <div class="hud-label">总距离</div>
              <div class="hud-value">
                {state.currentPath ? formatDistance(state.currentPath.totalDistance) : '-'}
              </div>
            </motion.div>
            
            <motion.div
              class="hud-item"
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <div class="hud-label">海拔增益</div>
              <div class="hud-value">
                {state.currentPath ? `${Math.round(state.currentPath.totalElevationGain)}m` : '-'}
              </div>
            </motion.div>
            
            <motion.div
              class="hud-item"
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
            >
              <div class="hud-label">预计时间</div>
              <div class="hud-value">
                {state.currentPath ? formatTime(state.currentPath.estimatedTime) : '-'}
              </div>
            </motion.div>
            
            <motion.div
              class="hud-item"
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              style={{
                color: state.currentPath?.difficulty === 'easy' ? '#10b981' :
                       state.currentPath?.difficulty === 'moderate' ? '#f59e0b' :
                       state.currentPath?.difficulty === 'hard' ? '#ef4444' : '#dc2626'
              }}
            >
              <div class="hud-label">难度</div>
              <div class="hud-value">
                {state.currentPath?.difficulty === 'easy' ? '简单' :
                 state.currentPath?.difficulty === 'moderate' ? '中等' :
                 state.currentPath?.difficulty === 'hard' ? '困难' :
                 state.currentPath?.difficulty === 'extreme' ? '极端' : '-'}
              </div>
            </motion.div>
          </div>
        )}
        
        <div class="controls-overlay">
          <motion.button
            class="control-btn"
            onClick={() => setTerrainCenter({
              lat: parseFloat(startLat()),
              lng: parseFloat(startLng())
            })}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.95 }}
            title="回到起点"
          >
            ⌂
          </motion.button>
          
          <motion.button
            class="control-btn"
            onClick={handleClearCache}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.95 }}
            title="清除缓存"
          >
            🗑
          </motion.button>
        </div>
      </div>
      
      <div class="side-panel">
        <div class="panel-header">
          <h1>TopoTrek</h1>
          <p>荒野徒步安全规划系统</p>
        </div>
        
        <div class="panel-content">
          <div class="panel-section">
            <h2>路径规划</h2>
            
            <div style={{ marginBottom: '12px' }}>
              <div style={{ 
                fontSize: '0.8rem', 
                color: '#a0a0a0', 
                marginBottom: '8px' 
              }}>
                起点坐标
              </div>
              <div class="coordinate-input">
                <div class="input-group">
                  <label>纬度</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={startLat()}
                    onInput={(e) => setStartLat(e.currentTarget.value)}
                  />
                </div>
                <div class="input-group">
                  <label>经度</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={startLng()}
                    onInput={(e) => setStartLng(e.currentTarget.value)}
                  />
                </div>
              </div>
            </div>
            
            <div style={{ marginBottom: '16px' }}>
              <div style={{ 
                fontSize: '0.8rem', 
                color: '#a0a0a0', 
                marginBottom: '8px' 
              }}>
                终点坐标
              </div>
              <div class="coordinate-input">
                <div class="input-group">
                  <label>纬度</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={endLat()}
                    onInput={(e) => setEndLat(e.currentTarget.value)}
                  />
                </div>
                <div class="input-group">
                  <label>经度</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={endLng()}
                    onInput={(e) => setEndLng(e.currentTarget.value)}
                  />
                </div>
              </div>
            </div>
            
            <motion.button
              class="btn btn-primary"
              onClick={generatePath}
              disabled={state.isLoading}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              style={{ width: '100%' }}
            >
              {state.isLoading ? '生成中...' : '生成徒步路径'}
            </motion.button>
          </div>
          
          <AnimatePresence>
            {pathPoints().length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
              >
                <div class="panel-section">
                  <h2>海拔剖面</h2>
                  <ElevationProfile
                    points={pathPoints()}
                    onPointHover={setHoveredPointIndex}
                  />
                  
                  {hoveredPointIndex() !== null && pathPoints()[hoveredPointIndex()!] && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      style={{
                        marginTop: '12px',
                        padding: '12px',
                        background: 'rgba(59, 130, 246, 0.1)',
                        border: '1px solid rgba(59, 130, 246, 0.3)',
                        borderRadius: '8px'
                      }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <div>
                          <div style={{ fontSize: '0.75rem', color: '#a0a0a0' }}>海拔</div>
                          <div style={{ fontSize: '1rem', fontWeight: 600 }}>
                            {Math.round(pathPoints()[hoveredPointIndex()!].elevation)}m
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.75rem', color: '#a0a0a0' }}>坡度</div>
                          <div style={{ 
                            fontSize: '1rem', 
                            fontWeight: 600,
                            color: (pathPoints()[hoveredPointIndex()!].gradient || 0) > 0 ? '#ef4444' : '#10b981'
                          }}>
                            {(pathPoints()[hoveredPointIndex()!].gradient || 0).toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </div>
                
                <div class="panel-section">
                  <h2>地形信息</h2>
                  <div class="terrain-info">
                    <div class="terrain-info-item">
                      <div class="terrain-info-label">最高海拔</div>
                      <div class="terrain-info-value">
                        {pathPoints().length > 0 ? 
                          `${Math.round(Math.max(...pathPoints().map(p => p.elevation)))}m` : '-'}
                      </div>
                    </div>
                    <div class="terrain-info-item">
                      <div class="terrain-info-label">最低海拔</div>
                      <div class="terrain-info-value">
                        {pathPoints().length > 0 ? 
                          `${Math.round(Math.min(...pathPoints().map(p => p.elevation)))}m` : '-'}
                      </div>
                    </div>
                    <div class="terrain-info-item">
                      <div class="terrain-info-label">平均坡度</div>
                      <div class="terrain-info-value">
                        {pathPoints().length > 1 ? 
                          `${(pathPoints().slice(1).reduce((sum, p) => sum + Math.abs(p.gradient || 0), 0) / (pathPoints().length - 1)).toFixed(1)}%` : '-'}
                      </div>
                    </div>
                    <div class="terrain-info-item">
                      <div class="terrain-info-label">最大坡度</div>
                      <div class="terrain-info-value">
                        {pathPoints().length > 0 ? 
                          `${Math.max(...pathPoints().map(p => Math.abs(p.gradient || 0))).toFixed(1)}%` : '-'}
                      </div>
                    </div>
                  </div>
                </div>
                
                <div class="panel-section">
                  <h2>体力监测</h2>
                  <StaminaMonitor
                    metrics={state.staminaMetrics}
                    estimate={state.analysisResult?.staminaEstimate}
                    waypoints={pathPoints()}
                    onStaminaChange={handleStaminaChange}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          
          <AnimatePresence>
            {state.analysisResult && state.analysisResult.riskFactors.length > 0 && (
              <motion.div
                class="panel-section"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 }}
              >
                <h2>风险评估</h2>
                {state.analysisResult.riskFactors.map((risk, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4 + index * 0.1 }}
                    style={{
                      padding: '12px',
                      marginBottom: '8px',
                      background: risk.severity === 'critical' ? 'rgba(239, 68, 68, 0.15)' :
                                 risk.severity === 'high' ? 'rgba(239, 68, 68, 0.1)' :
                                 risk.severity === 'medium' ? 'rgba(245, 158, 11, 0.1)' :
                                 'rgba(16, 185, 129, 0.1)',
                      borderLeft: `3px solid ${
                        risk.severity === 'critical' ? '#dc2626' :
                        risk.severity === 'high' ? '#ef4444' :
                        risk.severity === 'medium' ? '#f59e0b' : '#10b981'
                      }`,
                      borderRadius: '8px'
                    }}
                  >
                    <div style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px'
                    }}>
                      <span style={{ 
                        fontSize: '0.85rem', 
                        fontWeight: 600,
                        color: risk.severity === 'critical' ? '#dc2626' :
                               risk.severity === 'high' ? '#ef4444' :
                               risk.severity === 'medium' ? '#f59e0b' : '#10b981'
                      }}>
                        {risk.type === 'gradient' ? '⚠️ 坡度风险' :
                         risk.type === 'elevation' ? '⛰️ 海拔风险' :
                         risk.type === 'distance' ? '📍 距离风险' :
                         risk.type === 'weather' ? '🌤️ 天气风险' : '风险'}
                      </span>
                      <span style={{
                        fontSize: '0.7rem',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        background: risk.severity === 'critical' ? 'rgba(220, 38, 38, 0.2)' :
                                   risk.severity === 'high' ? 'rgba(239, 68, 68, 0.2)' :
                                   risk.severity === 'medium' ? 'rgba(245, 158, 11, 0.2)' :
                                   'rgba(16, 185, 129, 0.2)',
                        color: risk.severity === 'critical' ? '#dc2626' :
                               risk.severity === 'high' ? '#ef4444' :
                               risk.severity === 'medium' ? '#f59e0b' : '#10b981'
                      }}>
                        {risk.severity === 'critical' ? '严重' :
                         risk.severity === 'high' ? '高' :
                         risk.severity === 'medium' ? '中' : '低'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#e0e0e0', marginBottom: '4px' }}>
                      {risk.description}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#a0a0a0' }}>
                      💡 {risk.recommendation}
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        
        <div class="status-bar">
          <span class="status-indicator" />
          <span>缓存: {cacheInfo().totalTiles} 个瓦片 | {(cacheInfo().totalSize / 1024 / 1024).toFixed(2)} MB</span>
        </div>
      </div>
    </div>
  )
}

export default App
