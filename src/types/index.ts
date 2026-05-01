export interface GeoCoordinate {
  lat: number
  lng: number
}

export interface ElevationPoint extends GeoCoordinate {
  elevation: number
  distance?: number
  gradient?: number
}

export interface TerrainTile {
  id: string
  bounds: {
    north: number
    south: number
    east: number
    west: number
  }
  resolution: number
  elevationData: number[][]
  timestamp: number
  version: string
}

export interface HikingPath {
  id: string
  name: string
  waypoints: ElevationPoint[]
  totalDistance: number
  totalElevationGain: number
  totalElevationLoss: number
  difficulty: 'easy' | 'moderate' | 'hard' | 'extreme'
  estimatedTime: number
  segments: PathSegment[]
}

export interface PathSegment {
  id: string
  startIndex: number
  endIndex: number
  distance: number
  avgGradient: number
  maxGradient: number
  terrainType: TerrainType
  difficulty: 'easy' | 'moderate' | 'hard' | 'extreme'
}

export type TerrainType = 'flat' | 'gentle_slope' | 'moderate_slope' | 'steep_slope' | 'cliff' | 'water' | 'forest' | 'rocky'

export interface StaminaMetrics {
  currentStamina: number
  maxStamina: number
  consumptionRate: number
  recoveryRate: number
  estimatedRemaining: number
  criticalThreshold: number
}

export interface PathAnalysisResult {
  pathId: string
  isSafe: boolean
  riskFactors: RiskFactor[]
  optimalPath: ElevationPoint[]
  alternativePaths: AlternativePath[]
  staminaEstimate: StaminaEstimate
  weatherImpact: WeatherImpact
  segments: PathSegment[]
}

export interface RiskFactor {
  type: 'elevation' | 'gradient' | 'terrain' | 'distance' | 'weather'
  severity: 'low' | 'medium' | 'high' | 'critical'
  location: GeoCoordinate
  description: string
  recommendation: string
}

export interface AlternativePath {
  waypoints: ElevationPoint[]
  distance: number
  elevationGain: number
  difficulty: string
  timeSaved: number
}

export interface StaminaEstimate {
  startingStamina: number
  projectedStamina: number[]
  lowestStamina: number
  criticalPoints: number[]
  requiredReserves: number
}

export interface WeatherImpact {
  condition: 'clear' | 'rain' | 'snow' | 'wind' | 'storm'
  speedModifier: number
  staminaModifier: number
  visibility: number
  riskMultiplier: number
}

export interface WorkerMessage {
  type: 'analyzePath' | 'generateTile' | 'calculateStamina'
  payload: any
  requestId: string
}

export interface WorkerResponse {
  type: 'success' | 'error' | 'progress'
  payload: any
  requestId: string
  progress?: number
}

export interface AppState {
  currentLocation: GeoCoordinate
  targetLocation: GeoCoordinate | null
  terrainCenter: GeoCoordinate
  zoomLevel: number
  isLoading: boolean
  loadingProgress: number
  currentPath: HikingPath | null
  staminaMetrics: StaminaMetrics
  analysisResult: PathAnalysisResult | null
  terrainTiles: Map<string, TerrainTile>
  selectedTerrainType: TerrainType | null
  showElevationProfile: boolean
  animationEnabled: boolean
}
