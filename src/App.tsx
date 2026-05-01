import { createSignal, onMount, Show, For } from 'solid-js'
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
  const [showResults, setShowResults] = createSignal(false)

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
    setShowResults(false)
    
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
      setShowResults(true)
      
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

  const getDifficultyColor = (difficulty: string | undefined) => {
    switch (difficulty) {
      case 'easy': return '#10b981'
      case 'moderate': return '#f59e0b'
      case 'hard': return '#ef4444'
      case 'extreme': return '#dc2626'
      default: return '#10b981'
    }
  }

  const getDifficultyText = (difficulty: string | undefined) => {
    switch (difficulty) {
      case 'easy': return '简单'
      case 'moderate': return '中等'
      case 'hard': return '困难'
      case 'extreme': return '极端'
      default: return '-'
    }
  }

  const getRiskSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return '#dc2626'
      case 'high': return '#ef4444'
      case 'medium': return '#f59e0b'
      case 'low': return '#10b981'
      default: return '#10b981'
    }
  }

  const getRiskTypeText = (type: string) => {
    switch (type) {
      case 'gradient': return '⚠️ 坡度风险'
      case 'elevation': return '⛰️ 海拔风险'
      case 'distance': return '📍 距离风险'
      case 'weather': return '🌤️ 天气风险'
      default: return '风险'
    }
  }

  const getRiskSeverityText = (severity: string) => {
    switch (severity) {
      case 'critical': return '严重'
      case 'high': return '高'
      case 'medium': return '中'
      case 'low': return '低'
      default: return '低'
    }
  }

  return (
    <div class="app-container">
      <div class="main-panel">
        <TerrainViewer
          center={state.terrainCenter}
          zoom={state.zoomLevel}
          path={pathPoints()}
        />
        
        <Show when={state.isLoading}>
          <div class="loading-overlay">
            <div class="spinner" />
            <div class="loading-text">
              正在生成路径... {state.loadingProgress}%
            </div>
          </div>
        </Show>
        
        <Show when={pathPoints().length > 0}>
          <div class="hud-overlay">
            <div class="hud-item">
              <div class="hud-label">总距离</div>
              <div class="hud-value">
                {state.currentPath ? formatDistance(state.currentPath.totalDistance) : '-'}
              </div>
            </div>
            
            <div class="hud-item">
              <div class="hud-label">海拔增益</div>
              <div class="hud-value">
                {state.currentPath ? `${Math.round(state.currentPath.totalElevationGain)}m` : '-'}
              </div>
            </div>
            
            <div class="hud-item">
              <div class="hud-label">预计时间</div>
              <div class="hud-value">
                {state.currentPath ? formatTime(state.currentPath.estimatedTime) : '-'}
              </div>
            </div>
            
            <div 
              class="hud-item"
              style={{ color: getDifficultyColor(state.currentPath?.difficulty) }}
            >
              <div class="hud-label">难度</div>
              <div class="hud-value">
                {getDifficultyText(state.currentPath?.difficulty)}
              </div>
            </div>
          </div>
        </Show>
        
        <div class="controls-overlay">
          <button
            class="control-btn"
            onClick={() => setTerrainCenter({
              lat: parseFloat(startLat()),
              lng: parseFloat(startLng())
            })}
            title="回到起点"
          >
            ⌂
          </button>
          
          <button
            class="control-btn"
            onClick={handleClearCache}
            title="清除缓存"
          >
            🗑
          </button>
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
            
            <div class="form-group">
              <div class="form-label">起点坐标</div>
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
            
            <div class="form-group">
              <div class="form-label">终点坐标</div>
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
            
            <button
              class="btn btn-primary"
              onClick={generatePath}
              disabled={state.isLoading}
            >
              {state.isLoading ? '生成中...' : '生成徒步路径'}
            </button>
          </div>
          
          <Show when={showResults() && pathPoints().length > 0}>
            <div>
              <div class="panel-section">
                <h2>海拔剖面</h2>
                <ElevationProfile
                  points={pathPoints()}
                  onPointHover={setHoveredPointIndex}
                />
                
                <Show when={hoveredPointIndex() !== null && pathPoints()[hoveredPointIndex()!]}>
                  <div class="tooltip-box">
                    <div class="grid-2-col">
                      <div>
                        <div class="text-sm text-muted">海拔</div>
                        <div class="text-lg font-semibold">
                          {Math.round(pathPoints()[hoveredPointIndex()!].elevation)}m
                        </div>
                      </div>
                      <div>
                        <div class="text-sm text-muted">坡度</div>
                        <div 
                          class="text-lg font-semibold"
                          style={{
                            color: (pathPoints()[hoveredPointIndex()!].gradient || 0) > 0 ? '#ef4444' : '#10b981'
                          }}
                        >
                          {(pathPoints()[hoveredPointIndex()!].gradient || 0).toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  </div>
                </Show>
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
            </div>
          </Show>
          
          <Show when={state.analysisResult}>
            {(result) => (
              <Show when={result().riskFactors.length > 0}>
                <div class="panel-section">
                  <h2>风险评估</h2>
                  <For each={result().riskFactors}>
                    {(risk) => (
                      <div 
                        class="risk-item"
                        style={{
                          '--risk-bg': risk.severity === 'critical' ? 'rgba(239, 68, 68, 0.15)' :
                                     risk.severity === 'high' ? 'rgba(239, 68, 68, 0.1)' :
                                     risk.severity === 'medium' ? 'rgba(245, 158, 11, 0.1)' :
                                     'rgba(16, 185, 129, 0.1)',
                          '--risk-border': getRiskSeverityColor(risk.severity),
                          '--risk-color': getRiskSeverityColor(risk.severity)
                        } as any}
                      >
                        <div class="risk-header">
                          <span class="risk-type">
                            {getRiskTypeText(risk.type)}
                          </span>
                          <span 
                            class="risk-badge"
                            style={{
                              background: risk.severity === 'critical' ? 'rgba(220, 38, 38, 0.2)' :
                                         risk.severity === 'high' ? 'rgba(239, 68, 68, 0.2)' :
                                         risk.severity === 'medium' ? 'rgba(245, 158, 11, 0.2)' :
                                         'rgba(16, 185, 129, 0.2)',
                              color: getRiskSeverityColor(risk.severity)
                            }}
                          >
                            {getRiskSeverityText(risk.severity)}
                          </span>
                        </div>
                        <div class="risk-description">
                          {risk.description}
                        </div>
                        <div class="risk-recommendation">
                          💡 {risk.recommendation}
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            )}
          </Show>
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
