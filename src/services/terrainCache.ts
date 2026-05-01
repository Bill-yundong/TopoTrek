import { openDB, DBSchema, IDBPDatabase } from 'idb'
import type { TerrainTile, GeoCoordinate } from '../types'

interface TerrainCacheSchema extends DBSchema {
  terrainTiles: {
    key: string
    value: CachedTile
    indexes: {
      'by-center': [number, number]
      'by-timestamp': number
    }
  }
  elevationPoints: {
    key: string
    value: CachedElevation
    indexes: {
      'by-coordinate': [number, number]
    }
  }
  metadata: {
    key: string
    value: CacheMetadata
  }
}

interface CachedTile extends TerrainTile {
  hitCount: number
  lastAccessed: number
}

interface CachedElevation {
  id: string
  lat: number
  lng: number
  elevation: number
  timestamp: number
}

interface CacheMetadata {
  id: string
  totalTiles: number
  totalSize: number
  lastCleanup: number
}

const DB_NAME = 'TopoTrek_Cache'
const DB_VERSION = 1
const TILE_STORE = 'terrainTiles'
const ELEVATION_STORE = 'elevationPoints'
const META_STORE = 'metadata'
const MAX_CACHE_SIZE = 500 * 1024 * 1024
const MAX_TILE_AGE = 7 * 24 * 60 * 60 * 1000
const MAX_ELEVATION_AGE = 30 * 24 * 60 * 60 * 1000

let db: IDBPDatabase<TerrainCacheSchema> | null = null

const getDB = async (): Promise<IDBPDatabase<TerrainCacheSchema>> => {
  if (db) return db
  
  db = await openDB<TerrainCacheSchema>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, _transaction) {
      if (oldVersion < 1) {
        const tileStore = db.createObjectStore(TILE_STORE, { keyPath: 'id' })
        tileStore.createIndex('by-center', ['bounds.north', 'bounds.west'], { unique: false })
        tileStore.createIndex('by-timestamp', 'timestamp', { unique: false })
        
        const elevationStore = db.createObjectStore(ELEVATION_STORE, { keyPath: 'id' })
        elevationStore.createIndex('by-coordinate', ['lat', 'lng'], { unique: true })
        
        db.createObjectStore(META_STORE, { keyPath: 'id' })
      }
    }
  })
  
  return db
}

const getElevationKey = (lat: number, lng: number): string => {
  return `elev_${lat.toFixed(6)}_${lng.toFixed(6)}`
}

const estimateTileSize = (tile: TerrainTile): number => {
  let size = JSON.stringify(tile).length
  size += tile.elevationData.length * tile.elevationData[0].length * 8
  return size
}

export const cacheTerrainTile = async (tile: TerrainTile): Promise<void> => {
  const database = await getDB()
  
  const existingTile = await database.get(TILE_STORE, tile.id)
  const cachedTile: CachedTile = {
    ...tile,
    hitCount: existingTile ? existingTile.hitCount + 1 : 1,
    lastAccessed: Date.now()
  }
  
  await database.put(TILE_STORE, cachedTile)
  await updateMetadata(cachedTile)
}

export const getCachedTerrainTile = async (tileId: string): Promise<TerrainTile | null> => {
  const database = await getDB()
  const tile = await database.get(TILE_STORE, tileId)
  
  if (!tile) return null
  
  const age = Date.now() - tile.timestamp
  if (age > MAX_TILE_AGE) {
    await database.delete(TILE_STORE, tileId)
    return null
  }
  
  tile.hitCount++
  tile.lastAccessed = Date.now()
  await database.put(TILE_STORE, tile)
  
  return tile
}

export const findTileByBounds = async (
  north: number,
  south: number,
  east: number,
  west: number
): Promise<TerrainTile | null> => {
  const database = await getDB()
  const tiles = await database.getAll(TILE_STORE)
  
  for (const tile of tiles) {
    const isContained = 
      tile.bounds.north >= north &&
      tile.bounds.south <= south &&
      tile.bounds.east >= east &&
      tile.bounds.west <= west
    
    if (isContained) {
      const age = Date.now() - tile.timestamp
      if (age <= MAX_TILE_AGE) {
        tile.hitCount++
        tile.lastAccessed = Date.now()
        await database.put(TILE_STORE, tile)
        return tile
      }
    }
  }
  
  return null
}

export const cacheElevation = async (
  coordinate: GeoCoordinate,
  elevation: number
): Promise<void> => {
  const database = await getDB()
  const key = getElevationKey(coordinate.lat, coordinate.lng)
  
  const cachedElevation: CachedElevation = {
    id: key,
    lat: coordinate.lat,
    lng: coordinate.lng,
    elevation,
    timestamp: Date.now()
  }
  
  await database.put(ELEVATION_STORE, cachedElevation)
}

export const getCachedElevation = async (
  coordinate: GeoCoordinate
): Promise<number | null> => {
  const database = await getDB()
  const key = getElevationKey(coordinate.lat, coordinate.lng)
  const cached = await database.get(ELEVATION_STORE, key)
  
  if (!cached) return null
  
  const age = Date.now() - cached.timestamp
  if (age > MAX_ELEVATION_AGE) {
    await database.delete(ELEVATION_STORE, key)
    return null
  }
  
  return cached.elevation
}

const updateMetadata = async (tile: CachedTile): Promise<void> => {
  const database = await getDB()
  const meta = await database.get(META_STORE, 'cache_info') || {
    id: 'cache_info',
    totalTiles: 0,
    totalSize: 0,
    lastCleanup: Date.now()
  }
  
  const tileSize = estimateTileSize(tile)
  meta.totalTiles++
  meta.totalSize += tileSize
  
  await database.put(META_STORE, meta)
  
  if (meta.totalSize > MAX_CACHE_SIZE) {
    await cleanupCache()
  }
}

export const cleanupCache = async (): Promise<number> => {
  const database = await getDB()
  const now = Date.now()
  let removedCount = 0
  
  const tiles = await database.getAll(TILE_STORE)
  
  const sortedTiles = tiles.sort((a, b) => {
    if (a.hitCount !== b.hitCount) {
      return a.hitCount - b.hitCount
    }
    return a.lastAccessed - b.lastAccessed
  })
  
  let currentSize = tiles.reduce((sum, tile) => sum + estimateTileSize(tile), 0)
  
  for (const tile of sortedTiles) {
    const age = now - tile.timestamp
    if (age > MAX_TILE_AGE || currentSize > MAX_CACHE_SIZE * 0.7) {
      await database.delete(TILE_STORE, tile.id)
      currentSize -= estimateTileSize(tile)
      removedCount++
    }
    
    if (currentSize <= MAX_CACHE_SIZE * 0.5) break
  }
  
  const meta = await database.get(META_STORE, 'cache_info')
  if (meta) {
    meta.totalTiles -= removedCount
    meta.totalSize = currentSize
    meta.lastCleanup = now
    await database.put(META_STORE, meta)
  }
  
  return removedCount
}

export const getCacheStats = async (): Promise<{
  totalTiles: number
  totalSize: number
  lastCleanup: number
}> => {
  const database = await getDB()
  const meta = await database.get(META_STORE, 'cache_info')
  
  return {
    totalTiles: meta?.totalTiles || 0,
    totalSize: meta?.totalSize || 0,
    lastCleanup: meta?.lastCleanup || 0
  }
}

export const clearCache = async (): Promise<void> => {
  const database = await getDB()
  await database.clear(TILE_STORE)
  await database.clear(ELEVATION_STORE)
  
  const meta: CacheMetadata = {
    id: 'cache_info',
    totalTiles: 0,
    totalSize: 0,
    lastCleanup: Date.now()
  }
  await database.put(META_STORE, meta)
}
