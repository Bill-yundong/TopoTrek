import type { GeoCoordinate, ElevationPoint, TerrainTile } from '../types'

const EARTH_RADIUS = 6371000

const degToRad = (deg: number): number => deg * Math.PI / 180

const haversineDistance = (a: GeoCoordinate, b: GeoCoordinate): number => {
  const dLat = degToRad(b.lat - a.lat)
  const dLng = degToRad(b.lng - a.lng)
  const lat1 = degToRad(a.lat)
  const lat2 = degToRad(b.lat)

  const aa = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2)
  const c = 2 * Math.atan2(Math.sqrt(aa), Math.sqrt(1 - aa))

  return EARTH_RADIUS * c
}

const generateElevation = (lat: number, lng: number, baseNoise: number = 0): number => {
  const noise1 = Math.sin(lat * 100) * Math.cos(lng * 100) * 200
  const noise2 = Math.sin(lat * 50 + lng * 30) * 150
  const noise3 = Math.cos((lat + lng) * 80) * 100
  const baseElevation = 500 + baseNoise
  
  return Math.max(0, baseElevation + noise1 + noise2 + noise3)
}

export const getElevation = async (coordinate: GeoCoordinate): Promise<number> => {
  await new Promise(resolve => setTimeout(resolve, 10))
  return generateElevation(coordinate.lat, coordinate.lng)
}

export const getElevationBatch = async (coordinates: GeoCoordinate[]): Promise<ElevationPoint[]> => {
  await new Promise(resolve => setTimeout(resolve, Math.min(coordinates.length * 2, 500)))
  
  return coordinates.map((coord, index) => {
    const elevation = generateElevation(coord.lat, coord.lng)
    let distance: number | undefined
    let gradient: number | undefined
    
    if (index > 0) {
      const prevCoord = coordinates[index - 1]
      const prevElevation = generateElevation(prevCoord.lat, prevCoord.lng)
      distance = haversineDistance(prevCoord, coord)
      
      if (distance > 0) {
        gradient = ((elevation - prevElevation) / distance) * 100
      }
    }
    
    return {
      ...coord,
      elevation,
      distance,
      gradient
    }
  })
}

const interpolatePath = (start: GeoCoordinate, end: GeoCoordinate, steps: number): GeoCoordinate[] => {
  const points: GeoCoordinate[] = []
  const dLat = (end.lat - start.lat) / (steps + 1)
  const dLng = (end.lng - start.lng) / (steps + 1)
  
  for (let i = 0; i <= steps + 1; i++) {
    points.push({
      lat: start.lat + dLat * i,
      lng: start.lng + dLng * i
    })
  }
  
  return points
}

export const generatePathBetween = async (
  start: GeoCoordinate,
  end: GeoCoordinate,
  detail: number = 50
): Promise<ElevationPoint[]> => {
  const interpolated = interpolatePath(start, end, detail)
  const pointsWithElevation = await getElevationBatch(interpolated)
  
  let totalDistance = 0
  for (let i = 1; i < pointsWithElevation.length; i++) {
    totalDistance += pointsWithElevation[i].distance || 0
  }
  
  return pointsWithElevation.map((point, index) => {
    if (index === 0) {
      return { ...point, distance: 0 }
    }
    return point
  })
}

export const generateTerrainTile = (
  center: GeoCoordinate,
  size: number,
  resolution: number
): TerrainTile => {
  const halfSize = size / 2
  const tileId = `tile_${center.lat.toFixed(4)}_${center.lng.toFixed(4)}_${resolution}`
  
  const bounds = {
    north: center.lat + halfSize,
    south: center.lat - halfSize,
    east: center.lng + halfSize,
    west: center.lng - halfSize
  }
  
  const elevationData: number[][] = []
  const latStep = size / resolution
  const lngStep = size / resolution
  
  for (let i = 0; i < resolution; i++) {
    const row: number[] = []
    const lat = bounds.south + latStep * i
    
    for (let j = 0; j < resolution; j++) {
      const lng = bounds.west + lngStep * j
      row.push(generateElevation(lat, lng, i * j * 0.01))
    }
    
    elevationData.push(row)
  }
  
  return {
    id: tileId,
    bounds,
    resolution,
    elevationData,
    timestamp: Date.now(),
    version: '1.0.0'
  }
}

export const calculateGradient = (points: ElevationPoint[]): number[] => {
  const gradients: number[] = [0]
  
  for (let i = 1; i < points.length; i++) {
    const elevationDiff = points[i].elevation - points[i - 1].elevation
    const distance = points[i].distance || 0
    
    if (distance > 0) {
      gradients.push((elevationDiff / distance) * 100)
    } else {
      gradients.push(0)
    }
  }
  
  return gradients
}

export const calculateTerrainDifficulty = (gradient: number): string => {
  const absGradient = Math.abs(gradient)
  if (absGradient < 5) return 'easy'
  if (absGradient < 12) return 'moderate'
  if (absGradient < 20) return 'hard'
  return 'extreme'
}

export const getTerrainType = (gradient: number): string => {
  const absGradient = Math.abs(gradient)
  if (absGradient < 3) return 'flat'
  if (absGradient < 8) return 'gentle_slope'
  if (absGradient < 15) return 'moderate_slope'
  if (absGradient < 30) return 'steep_slope'
  return 'cliff'
}

export { haversineDistance, generateElevation }
