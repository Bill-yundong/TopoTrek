/// <reference lib="webworker" />
import type {
  WorkerMessage,
  WorkerResponse,
  ElevationPoint,
  PathAnalysisResult,
  RiskFactor,
  StaminaEstimate,
  WeatherImpact,
  PathSegment,
  AlternativePath
} from '../types'

const self = globalThis as unknown as DedicatedWorkerGlobalScope

const calculateTotalDistance = (points: ElevationPoint[]): number => {
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += points[i].distance || 0
  }
  return total
}

const calculateElevationGainLoss = (points: ElevationPoint[]): { gain: number; loss: number } => {
  let gain = 0
  let loss = 0
  
  for (let i = 1; i < points.length; i++) {
    const diff = points[i].elevation - points[i - 1].elevation
    if (diff > 0) {
      gain += diff
    } else {
      loss += Math.abs(diff)
    }
  }
  
  return { gain, loss }
}

const calculateSegments = (points: ElevationPoint[]): PathSegment[] => {
  const segments: PathSegment[] = []
  
  if (points.length < 2) return segments
  
  let currentSegmentStart = 0
  let currentTerrainType = getTerrainType(points[0].gradient || 0)
  
  for (let i = 1; i < points.length; i++) {
    const gradient = points[i].gradient || 0
    const terrainType = getTerrainType(gradient)
    
    if (terrainType !== currentTerrainType || i === points.length - 1) {
      const segmentPoints = points.slice(currentSegmentStart, i + 1)
      const segmentDistance = calculateTotalDistance(segmentPoints)
      const gradients = segmentPoints.map(p => p.gradient || 0)
      const avgGradient = gradients.reduce((a, b) => a + b, 0) / gradients.length
      const maxGradient = Math.max(...gradients.map(Math.abs))
      
      segments.push({
        id: `seg_${currentSegmentStart}_${i}`,
        startIndex: currentSegmentStart,
        endIndex: i,
        distance: segmentDistance,
        avgGradient,
        maxGradient,
        terrainType: currentTerrainType as any,
        difficulty: calculateDifficulty(avgGradient) as any
      })
      
      currentSegmentStart = i
      currentTerrainType = terrainType
    }
  }
  
  return segments
}

const getTerrainType = (gradient: number): string => {
  const absGradient = Math.abs(gradient)
  if (absGradient < 3) return 'flat'
  if (absGradient < 8) return 'gentle_slope'
  if (absGradient < 15) return 'moderate_slope'
  if (absGradient < 30) return 'steep_slope'
  return 'cliff'
}

const calculateDifficulty = (gradient: number): string => {
  const absGradient = Math.abs(gradient)
  if (absGradient < 5) return 'easy'
  if (absGradient < 12) return 'moderate'
  if (absGradient < 20) return 'hard'
  return 'extreme'
}

const identifyRiskFactors = (
  points: ElevationPoint[]
): RiskFactor[] => {
  const risks: RiskFactor[] = []
  
  for (const point of points) {
    const gradient = point.gradient || 0
    const absGradient = Math.abs(gradient)
    
    if (absGradient > 25) {
      risks.push({
        type: 'gradient',
        severity: absGradient > 35 ? 'critical' : 'high',
        location: { lat: point.lat, lng: point.lng },
        description: `极端坡度 ${gradient.toFixed(1)}% 检测到`,
        recommendation: absGradient > 35 
          ? '建议绕行此区域，存在坠落风险' 
          : '建议使用绳索装备，缓慢行进'
      })
    }
    
    if (point.elevation > 3500) {
      risks.push({
        type: 'elevation',
        severity: point.elevation > 4500 ? 'critical' : 'high',
        location: { lat: point.lat, lng: point.lng },
        description: `高海拔区域 ${point.elevation.toFixed(0)}m`,
        recommendation: point.elevation > 4500
          ? '需要高原适应时间，携带氧气'
          : '注意高原反应症状，保持充足水分'
      })
    }
  }
  
  const totalDistance = calculateTotalDistance(points)
  if (totalDistance > 20000) {
    risks.push({
      type: 'distance',
      severity: totalDistance > 40000 ? 'critical' : 'medium',
      location: { lat: points[0].lat, lng: points[0].lng },
      description: `超长距离 ${(totalDistance / 1000).toFixed(1)}km`,
      recommendation: totalDistance > 40000
        ? '建议分多天完成，准备充分补给'
        : '确保携带足够的水和食物'
    })
  }
  
  return risks
}

const calculateStaminaEstimate = (
  points: ElevationPoint[]
): StaminaEstimate => {
  const startingStamina = 100
  const projectedStamina: number[] = [startingStamina]
  let currentStamina = startingStamina
  const criticalPoints: number[] = []
  
  for (let i = 1; i < points.length; i++) {
    const gradient = points[i].gradient || 0
    const distance = points[i].distance || 0
    
    let consumptionRate = 0.001
    
    if (gradient > 0) {
      consumptionRate += gradient * 0.01
    } else if (gradient < -5) {
      consumptionRate += Math.abs(gradient) * 0.005
    }
    
    const consumption = consumptionRate * (distance / 100)
    currentStamina = Math.max(0, currentStamina - consumption)
    
    if (i % 5 === 0 || currentStamina < 30) {
      projectedStamina.push(currentStamina)
    }
    
    if (currentStamina < 20 && !criticalPoints.includes(i)) {
      criticalPoints.push(i)
    }
  }
  
  const lowestStamina = Math.min(...projectedStamina)
  const requiredReserves = Math.max(0, 20 - lowestStamina) * 1.5
  
  return {
    startingStamina,
    projectedStamina,
    lowestStamina,
    criticalPoints,
    requiredReserves
  }
}

const generateAlternativePaths = (
  points: ElevationPoint[]
): AlternativePath[] => {
  const alternatives: AlternativePath[] = []
  
  if (points.length < 10) return alternatives
  
  const directPath: ElevationPoint[] = []
  for (let i = 0; i < points.length; i += 3) {
    directPath.push(points[i])
  }
  if (directPath[directPath.length - 1] !== points[points.length - 1]) {
    directPath.push(points[points.length - 1])
  }
  
  const { gain } = calculateElevationGainLoss(directPath)
  const dist = calculateTotalDistance(directPath)
  
  alternatives.push({
    waypoints: directPath,
    distance: dist,
    elevationGain: gain,
    difficulty: 'moderate',
    timeSaved: 15
  })
  
  return alternatives
}

const getWeatherImpact = (): WeatherImpact => {
  return {
    condition: 'clear',
    speedModifier: 1.0,
    staminaModifier: 1.0,
    visibility: 100,
    riskMultiplier: 1.0
  }
}

const analyzePath = (
  waypoints: ElevationPoint[]
): PathAnalysisResult => {
  const segments = calculateSegments(waypoints)
  const riskFactors = identifyRiskFactors(waypoints)
  const staminaEstimate = calculateStaminaEstimate(waypoints)
  const alternativePaths = generateAlternativePaths(waypoints)
  const weatherImpact = getWeatherImpact()
  
  const isSafe = !riskFactors.some(r => r.severity === 'critical') &&
    staminaEstimate.lowestStamina > 10
  
  return {
    pathId: `path_${Date.now()}`,
    isSafe,
    riskFactors,
    optimalPath: waypoints,
    alternativePaths,
    staminaEstimate,
    weatherImpact,
    segments
  }
}

const handleMessage = (e: MessageEvent<WorkerMessage>) => {
  const { type, payload, requestId } = e.data
  
  try {
    switch (type) {
      case 'analyzePath': {
        self.postMessage({
          type: 'progress',
          payload: { progress: 0, message: '开始路径分析...' },
          requestId
        } as WorkerResponse)
        
        setTimeout(() => {
          self.postMessage({
            type: 'progress',
            payload: { progress: 30, message: '计算地形分段...' },
            requestId
          } as WorkerResponse)
        }, 100)
        
        setTimeout(() => {
          self.postMessage({
            type: 'progress',
            payload: { progress: 60, message: '识别风险因素...' },
            requestId
          } as WorkerResponse)
        }, 200)
        
        setTimeout(() => {
          self.postMessage({
            type: 'progress',
            payload: { progress: 80, message: '计算体力消耗...' },
            requestId
          } as WorkerResponse)
        }, 300)
        
        setTimeout(() => {
          const result = analyzePath(payload.waypoints)
          self.postMessage({
            type: 'success',
            payload: result,
            requestId
          } as WorkerResponse)
        }, 500)
        
        break
      }
      
      case 'calculateStamina': {
        const { waypoints, currentStamina } = payload
        const staminaEstimate = calculateStaminaEstimate(waypoints)
        
        self.postMessage({
          type: 'success',
          payload: { ...staminaEstimate, startingStamina: currentStamina },
          requestId
        } as WorkerResponse)
        break
      }
      
      default:
        self.postMessage({
          type: 'error',
          payload: { message: `未知消息类型: ${type}` },
          requestId
        } as WorkerResponse)
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      payload: { 
        message: error instanceof Error ? error.message : '未知错误' 
      },
      requestId
    } as WorkerResponse)
  }
}

self.addEventListener('message', handleMessage)

export {}
