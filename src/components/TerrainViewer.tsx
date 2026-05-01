import { createEffect, createSignal, onCleanup } from 'solid-js'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { GeoCoordinate, ElevationPoint, TerrainTile } from '../types'
import { generateTerrainTile } from '../services/elevation'
import { cacheTerrainTile, findTileByBounds } from '../services/terrainCache'

interface TerrainViewerProps {
  center: GeoCoordinate
  zoom: number
  path?: ElevationPoint[]
  onCenterChange?: (center: GeoCoordinate) => void
  onZoomChange?: (zoom: number) => void
}

const TerrainViewer = (props: TerrainViewerProps) => {
  let containerRef: HTMLDivElement | undefined
  let scene: THREE.Scene
  let camera: THREE.PerspectiveCamera
  let renderer: THREE.WebGLRenderer
  let controls: OrbitControls
  let terrainMesh: THREE.Mesh | null = null
  let pathLine: THREE.Line | null = null
  let animationId: number
  const [isReady, setIsReady] = createSignal(false)

  const geoToWorld = (lat: number, lng: number, centerLat: number, centerLng: number, scale: number): THREE.Vector3 => {
    const dx = (lng - centerLng) * 111000 * Math.cos(lat * Math.PI / 180) / scale
    const dy = (lat - centerLat) * 111000 / scale
    return new THREE.Vector3(dx, 0, dy)
  }

  const createTerrainGeometry = (tile: TerrainTile): THREE.BufferGeometry => {
    const resolution = tile.resolution
    const geometry = new THREE.PlaneGeometry(100, 100, resolution - 1, resolution - 1)
    geometry.rotateX(-Math.PI / 2)

    const positions = geometry.attributes.position.array as Float32Array
    const colors: number[] = []
    
    for (let i = 0; i < resolution; i++) {
      for (let j = 0; j < resolution; j++) {
        const index = (i * resolution + j) * 3
        const elevation = tile.elevationData[i][j]
        const normalizedElevation = (elevation - 300) / 1000
        
        positions[index + 1] = normalizedElevation * 20
        
        let r, g, b
        if (normalizedElevation < 0.2) {
          r = 0.3; g = 0.6; b = 0.3
        } else if (normalizedElevation < 0.5) {
          r = 0.4; g = 0.5; b = 0.4
        } else if (normalizedElevation < 0.8) {
          r = 0.6; g = 0.55; b = 0.5
        } else {
          r = 0.95; g = 0.95; b = 0.98
        }
        
        colors.push(r, g, b)
      }
    }
    
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    
    return geometry
  }

  const createPathGeometry = (points: ElevationPoint[], centerLat: number, centerLng: number): THREE.BufferGeometry => {
    const positions: number[] = []
    
    for (const point of points) {
      const worldPos = geoToWorld(point.lat, point.lng, centerLat, centerLng, 1000)
      const normalizedElevation = (point.elevation - 300) / 1000
      positions.push(worldPos.x, normalizedElevation * 20 + 0.5, worldPos.z)
    }
    
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    
    return geometry
  }

  const loadTerrain = async () => {
    const center = props.center
    const tileSize = 0.1
    
    let tile = await findTileByBounds(
      center.lat + tileSize / 2,
      center.lat - tileSize / 2,
      center.lng + tileSize / 2,
      center.lng - tileSize / 2
    )
    
    if (!tile) {
      tile = generateTerrainTile(center, tileSize, 128)
      await cacheTerrainTile(tile)
    }
    
    if (terrainMesh) {
      scene.remove(terrainMesh)
      terrainMesh.geometry.dispose()
      if (Array.isArray(terrainMesh.material)) {
        terrainMesh.material.forEach(m => m.dispose())
      } else {
        terrainMesh.material.dispose()
      }
    }
    
    const geometry = createTerrainGeometry(tile)
    
    const material = new THREE.MeshPhongMaterial({
      vertexColors: true,
      flatShading: true,
      side: THREE.DoubleSide
    })
    
    terrainMesh = new THREE.Mesh(geometry, material)
    terrainMesh.castShadow = true
    terrainMesh.receiveShadow = true
    scene.add(terrainMesh)
    
    const wireframeGeometry = new THREE.WireframeGeometry(geometry)
    const wireframeMaterial = new THREE.LineBasicMaterial({ 
      color: 0x444444, 
      opacity: 0.3, 
      transparent: true 
    })
    const wireframe = new THREE.LineSegments(wireframeGeometry, wireframeMaterial)
    terrainMesh.add(wireframe)
  }

  const updatePath = () => {
    if (pathLine) {
      scene.remove(pathLine)
      pathLine.geometry.dispose()
      if (Array.isArray(pathLine.material)) {
        pathLine.material.forEach(m => m.dispose())
      } else {
        pathLine.material.dispose()
      }
      pathLine = null
    }
    
    if (!props.path || props.path.length < 2) return
    
    const geometry = createPathGeometry(props.path, props.center.lat, props.center.lng)
    const material = new THREE.LineBasicMaterial({
      color: 0xff6b00,
      linewidth: 3,
      transparent: true,
      opacity: 0.9
    })
    
    pathLine = new THREE.Line(geometry, material)
    scene.add(pathLine)
    
    for (const point of props.path) {
      const worldPos = geoToWorld(point.lat, point.lng, props.center.lat, props.center.lng, 1000)
      const normalizedElevation = (point.elevation - 300) / 1000
      
      const markerGeometry = new THREE.SphereGeometry(0.3, 16, 16)
      const markerMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xff6b00,
        transparent: true,
        opacity: 0.8
      })
      const marker = new THREE.Mesh(markerGeometry, markerMaterial)
      marker.position.set(worldPos.x, normalizedElevation * 20 + 1, worldPos.z)
      scene.add(marker)
    }
  }

  const initScene = () => {
    if (!containerRef) return
    
    scene = new THREE.Scene()
    scene.background = new THREE.Color(0x0a0a15)
    scene.fog = new THREE.Fog(0x0a0a15, 50, 200)
    
    const aspect = containerRef.clientWidth / containerRef.clientHeight
    camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 1000)
    camera.position.set(0, 40, 50)
    camera.lookAt(0, 0, 0)
    
    renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      alpha: true
    })
    renderer.setSize(containerRef.clientWidth, containerRef.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    containerRef.appendChild(renderer.domElement)
    
    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.05
    controls.minDistance = 10
    controls.maxDistance = 150
    controls.maxPolarAngle = Math.PI / 2.1
    
    const ambientLight = new THREE.AmbientLight(0x404060, 0.5)
    scene.add(ambientLight)
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1)
    directionalLight.position.set(50, 100, 50)
    directionalLight.castShadow = true
    directionalLight.shadow.mapSize.width = 2048
    directionalLight.shadow.mapSize.height = 2048
    scene.add(directionalLight)
    
    const hemisphereLight = new THREE.HemisphereLight(0x87CEEB, 0x8B4513, 0.3)
    scene.add(hemisphereLight)
    
    const gridHelper = new THREE.GridHelper(100, 50, 0x222233, 0x151520)
    scene.add(gridHelper)
    
    setIsReady(true)
    
    animate()
  }

  const animate = () => {
    animationId = requestAnimationFrame(animate)
    controls.update()
    renderer.render(scene, camera)
  }

  const handleResize = () => {
    if (!containerRef || !camera || !renderer) return
    
    const aspect = containerRef.clientWidth / containerRef.clientHeight
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    renderer.setSize(containerRef.clientWidth, containerRef.clientHeight)
  }

  createEffect(() => {
    if (!isReady()) return
    loadTerrain()
  })

  createEffect(() => {
    if (!isReady()) return
    updatePath()
  })

  createEffect(() => {
    initScene()
    
    window.addEventListener('resize', handleResize)
    
    onCleanup(() => {
      window.removeEventListener('resize', handleResize)
      cancelAnimationFrame(animationId)
      
      if (renderer) {
        renderer.dispose()
        if (containerRef && renderer.domElement.parentNode === containerRef) {
          containerRef.removeChild(renderer.domElement)
        }
      }
      
      if (controls) {
        controls.dispose()
      }
    })
  })

  return (
    <div 
      ref={containerRef} 
      class="terrain-canvas"
      style={{ width: '100%', height: '100%' }}
    />
  )
}

export default TerrainViewer
