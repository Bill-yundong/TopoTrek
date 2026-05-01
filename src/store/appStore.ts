import { createStore } from 'solid-js/store'
import type {
  AppState,
  GeoCoordinate,
  HikingPath,
  StaminaMetrics,
  PathAnalysisResult,
  TerrainTile,
  TerrainType
} from '../types'

const initialState: AppState = {
  currentLocation: { lat: 40.7128, lng: -74.0060 },
  targetLocation: null,
  terrainCenter: { lat: 40.7128, lng: -74.0060 },
  zoomLevel: 12,
  isLoading: false,
  loadingProgress: 0,
  currentPath: null,
  staminaMetrics: {
    currentStamina: 100,
    maxStamina: 100,
    consumptionRate: 0.1,
    recoveryRate: 0.05,
    estimatedRemaining: 300,
    criticalThreshold: 20
  },
  analysisResult: null,
  terrainTiles: new Map(),
  selectedTerrainType: null,
  showElevationProfile: true,
  animationEnabled: true
}

const [state, setState] = createStore<AppState>(initialState)

const setCurrentLocation = (location: GeoCoordinate) => {
  setState('currentLocation', location)
}

const setTargetLocation = (location: GeoCoordinate | null) => {
  setState('targetLocation', location)
}

const setTerrainCenter = (center: GeoCoordinate) => {
  setState('terrainCenter', center)
}

const setZoomLevel = (zoom: number) => {
  setState('zoomLevel', Math.max(1, Math.min(20, zoom)))
}

const setIsLoading = (loading: boolean) => {
  setState('isLoading', loading)
}

const setLoadingProgress = (progress: number) => {
  setState('loadingProgress', progress)
}

const setCurrentPath = (path: HikingPath | null) => {
  setState('currentPath', path)
}

const setStaminaMetrics = (metrics: Partial<StaminaMetrics>) => {
  setState('staminaMetrics', prev => ({ ...prev, ...metrics }))
}

const setAnalysisResult = (result: PathAnalysisResult | null) => {
  setState('analysisResult', result)
}

const addTerrainTile = (tile: TerrainTile) => {
  setState('terrainTiles', tiles => {
    const newTiles = new Map(tiles)
    newTiles.set(tile.id, tile)
    return newTiles
  })
}

const clearTerrainTiles = () => {
  setState('terrainTiles', new Map())
}

const setSelectedTerrainType = (type: TerrainType | null) => {
  setState('selectedTerrainType', type)
}

const setShowElevationProfile = (show: boolean) => {
  setState('showElevationProfile', show)
}

const setAnimationEnabled = (enabled: boolean) => {
  setState('animationEnabled', enabled)
}

export {
  state,
  setState,
  setCurrentLocation,
  setTargetLocation,
  setTerrainCenter,
  setZoomLevel,
  setIsLoading,
  setLoadingProgress,
  setCurrentPath,
  setStaminaMetrics,
  setAnalysisResult,
  addTerrainTile,
  clearTerrainTiles,
  setSelectedTerrainType,
  setShowElevationProfile,
  setAnimationEnabled
}
