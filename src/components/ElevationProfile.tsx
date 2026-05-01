import { createEffect, createSignal } from 'solid-js'
import { motion } from 'framer-motion'
import type { ElevationPoint } from '../types'

interface ElevationProfileProps {
  points: ElevationPoint[]
  currentProgress?: number
  onPointHover?: (index: number | null) => void
}

const ElevationProfile = (props: ElevationProfileProps) => {
  let canvasRef: HTMLCanvasElement | undefined
  const [hoveredIndex, setHoveredIndex] = createSignal<number | null>(null)

  const getTotalDistance = (): number => {
    let total = 0
    for (let i = 1; i < props.points.length; i++) {
      total += props.points[i].distance || 0
    }
    return total
  }

  const getElevationRange = (): { min: number; max: number } => {
    if (props.points.length === 0) return { min: 0, max: 100 }
    
    let min = props.points[0].elevation
    let max = props.points[0].elevation
    
    for (const point of props.points) {
      min = Math.min(min, point.elevation)
      max = Math.max(max, point.elevation)
    }
    
    const padding = (max - min) * 0.1 || 50
    return { min: min - padding, max: max + padding }
  }

  const drawProfile = () => {
    if (!canvasRef || props.points.length < 2) return
    
    const canvas = canvasRef
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    
    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const width = rect.width
    const height = rect.height
    
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)
    
    ctx.clearRect(0, 0, width, height)
    
    const padding = { top: 20, right: 20, bottom: 30, left: 50 }
    const chartWidth = width - padding.left - padding.right
    const chartHeight = height - padding.top - padding.bottom
    
    const totalDistance = getTotalDistance()
    const elevationRange = getElevationRange()
    
    const getX = (distance: number) => {
      return padding.left + (distance / totalDistance) * chartWidth
    }
    
    const getY = (elevation: number) => {
      return padding.top + chartHeight - ((elevation - elevationRange.min) / (elevationRange.max - elevationRange.min)) * chartHeight
    }
    
    ctx.strokeStyle = '#2a2a3a'
    ctx.lineWidth = 1
    
    for (let i = 0; i <= 5; i++) {
      const y = padding.top + (chartHeight / 5) * i
      ctx.beginPath()
      ctx.moveTo(padding.left, y)
      ctx.lineTo(padding.left + chartWidth, y)
      ctx.stroke()
      
      const elevation = elevationRange.max - ((elevationRange.max - elevationRange.min) / 5) * i
      ctx.fillStyle = '#a0a0a0'
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText(`${Math.round(elevation)}m`, padding.left - 8, y + 3)
    }
    
    let cumulativeDistance = 0
    const distanceMarkers: { distance: number; x: number }[] = []
    
    for (let i = 0; i < props.points.length; i++) {
      if (i > 0) {
        cumulativeDistance += props.points[i].distance || 0
      }
      
      if (i % Math.ceil(props.points.length / 5) === 0 || i === props.points.length - 1) {
        distanceMarkers.push({
          distance: cumulativeDistance,
          x: getX(cumulativeDistance)
        })
      }
    }
    
    for (const marker of distanceMarkers) {
      ctx.fillStyle = '#a0a0a0'
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`${(marker.distance / 1000).toFixed(1)}km`, marker.x, height - 10)
    }
    
    const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartHeight)
    gradient.addColorStop(0, 'rgba(59, 130, 246, 0.3)')
    gradient.addColorStop(1, 'rgba(59, 130, 246, 0.05)')
    
    cumulativeDistance = 0
    ctx.beginPath()
    ctx.moveTo(getX(0), height - padding.bottom)
    
    for (let i = 0; i < props.points.length; i++) {
      if (i > 0) {
        cumulativeDistance += props.points[i].distance || 0
      }
      
      const x = getX(cumulativeDistance)
      const y = getY(props.points[i].elevation)
      
      if (i === 0) {
        ctx.lineTo(x, y)
      } else {
        ctx.lineTo(x, y)
      }
    }
    
    ctx.lineTo(getX(totalDistance), height - padding.bottom)
    ctx.closePath()
    ctx.fillStyle = gradient
    ctx.fill()
    
    ctx.beginPath()
    cumulativeDistance = 0
    
    for (let i = 0; i < props.points.length; i++) {
      if (i > 0) {
        cumulativeDistance += props.points[i].distance || 0
      }
      
      const x = getX(cumulativeDistance)
      const y = getY(props.points[i].elevation)
      
      if (i === 0) {
        ctx.moveTo(x, y)
      } else {
        ctx.lineTo(x, y)
      }
    }
    
    ctx.strokeStyle = '#3b82f6'
    ctx.lineWidth = 2
    ctx.stroke()
    
    const hovered = hoveredIndex()
    if (hovered !== null && hovered >= 0 && hovered < props.points.length) {
      cumulativeDistance = 0
      for (let i = 0; i <= hovered; i++) {
        if (i > 0) {
          cumulativeDistance += props.points[i].distance || 0
        }
      }
      
      const point = props.points[hovered]
      const x = getX(cumulativeDistance)
      const y = getY(point.elevation)
      
      ctx.beginPath()
      ctx.moveTo(x, padding.top)
      ctx.lineTo(x, height - padding.bottom)
      ctx.strokeStyle = 'rgba(255, 107, 0, 0.5)'
      ctx.lineWidth = 1
      ctx.setLineDash([5, 5])
      ctx.stroke()
      ctx.setLineDash([])
      
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fillStyle = '#ff6b00'
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 2
      ctx.stroke()
      
      const tooltipX = x + 15
      const tooltipY = y - 40
      const tooltipWidth = 120
      const tooltipHeight = 50
      
      ctx.fillStyle = 'rgba(18, 18, 26, 0.95)'
      ctx.beginPath()
      ctx.roundRect(tooltipX, tooltipY, tooltipWidth, tooltipHeight, 8)
      ctx.fill()
      
      ctx.fillStyle = '#e0e0e0'
      ctx.font = '11px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(`海拔: ${Math.round(point.elevation)}m`, tooltipX + 10, tooltipY + 20)
      ctx.fillText(`坡度: ${(point.gradient || 0).toFixed(1)}%`, tooltipX + 10, tooltipY + 35)
    }
    
    if (props.currentProgress !== undefined) {
      const progressX = getX(totalDistance * props.currentProgress)
      
      ctx.beginPath()
      ctx.moveTo(progressX, padding.top)
      ctx.lineTo(progressX, height - padding.bottom)
      ctx.strokeStyle = '#10b981'
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }

  const handleMouseMove = (e: MouseEvent) => {
    if (!canvasRef || props.points.length < 2) return
    
    const rect = canvasRef.getBoundingClientRect()
    const mouseX = e.clientX - rect.left
    
    const padding = { left: 50, right: 20 }
    const chartWidth = rect.width - padding.left - padding.right
    
    if (mouseX < padding.left || mouseX > rect.width - padding.right) {
      setHoveredIndex(null)
      return
    }
    
    const normalizedX = (mouseX - padding.left) / chartWidth
    const totalDistance = getTotalDistance()
    const targetDistance = normalizedX * totalDistance
    
    let cumulativeDistance = 0
    for (let i = 0; i < props.points.length; i++) {
      if (i > 0) {
        cumulativeDistance += props.points[i].distance || 0
      }
      
      if (cumulativeDistance >= targetDistance) {
        setHoveredIndex(i)
        props.onPointHover?.(i)
        return
      }
    }
    
    setHoveredIndex(props.points.length - 1)
    props.onPointHover?.(props.points.length - 1)
  }

  const handleMouseLeave = () => {
    setHoveredIndex(null)
    props.onPointHover?.(null)
  }

  createEffect(() => {
    drawProfile()
  })

  if (props.points.length < 2) {
    return (
      <div class="elevation-profile">
        <div class="flex-center" style={{ height: '100%' as any, color: '#a0a0a0' as any, 'font-size': '0.9rem' as any }}>
          选择起点和终点以查看海拔剖面图
        </div>
      </div>
    )
  }

  return (
    <motion.div
      class="elevation-profile"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <canvas
        ref={canvasRef}
        class="elevation-canvas"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      />
    </motion.div>
  )
}

export default ElevationProfile
