import { createSignal, createEffect } from 'solid-js'
import { motion, AnimatePresence } from 'framer-motion'
import type { StaminaMetrics, StaminaEstimate, ElevationPoint } from '../types'

interface StaminaMonitorProps {
  metrics: StaminaMetrics
  estimate?: StaminaEstimate
  waypoints?: ElevationPoint[]
  onStaminaChange?: (stamina: number) => void
}

const StaminaMonitor = (props: StaminaMonitorProps) => {
  const [displayStamina, setDisplayStamina] = createSignal(100)
  const [isAnimating, setIsAnimating] = createSignal(false)

  const getStaminaColor = (stamina: number): string => {
    if (stamina > 70) return '#10b981'
    if (stamina > 40) return '#f59e0b'
    if (stamina > props.metrics.criticalThreshold) return '#ef4444'
    return '#dc2626'
  }

  const getStaminaClass = (stamina: number): string => {
    if (stamina > 70) return 'low'
    if (stamina > 40) return 'medium'
    return 'high'
  }

  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    
    if (hours > 0) {
      return `${hours}小时${minutes}分钟`
    }
    return `${minutes}分钟`
  }

  const simulateHiking = async () => {
    if (!props.waypoints || props.waypoints.length < 2 || isAnimating()) return
    
    setIsAnimating(true)
    let currentStamina = props.metrics.maxStamina
    setDisplayStamina(currentStamina)
    
    for (let i = 1; i < props.waypoints.length; i++) {
      const gradient = props.waypoints[i].gradient || 0
      const distance = props.waypoints[i].distance || 0
      
      let consumptionRate = props.metrics.consumptionRate
      
      if (gradient > 0) {
        consumptionRate += gradient * 0.01
      } else if (gradient < -5) {
        consumptionRate += Math.abs(gradient) * 0.005
      }
      
      const consumption = consumptionRate * (distance / 100)
      const recovery = props.metrics.recoveryRate * (distance / 1000)
      
      currentStamina = Math.min(
        props.metrics.maxStamina,
        Math.max(0, currentStamina - consumption + recovery)
      )
      
      setDisplayStamina(Math.round(currentStamina))
      props.onStaminaChange?.(currentStamina)
      
      await new Promise(resolve => setTimeout(resolve, 100))
      
      if (!isAnimating()) break
    }
    
    setIsAnimating(false)
  }

  const stopSimulation = () => {
    setIsAnimating(false)
  }

  const resetSimulation = () => {
    setIsAnimating(false)
    setDisplayStamina(props.metrics.maxStamina)
    props.onStaminaChange?.(props.metrics.maxStamina)
  }

  createEffect(() => {
    setDisplayStamina(props.metrics.currentStamina)
  })

  return (
    <div class="stat-card">
      <div class="stat-card-header">
        <span class="stat-card-title">体力监测</span>
        <span style={{ 
          color: getStaminaColor(displayStamina()),
          fontWeight: 600,
          fontSize: '1.1rem'
        }}>
          {Math.round(displayStamina())}%
        </span>
      </div>
      
      <div class="progress-bar">
        <motion.div
          class={`progress-fill ${getStaminaClass(displayStamina())}`}
          style={{ width: `${displayStamina()}%` }}
          animate={{ width: `${displayStamina()}%` }}
          transition={{ duration: 0.3 }}
        />
      </div>
      
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: '1fr 1fr', 
        gap: '12px', 
        marginTop: '16px' 
      }}>
        <div>
          <div style={{ fontSize: '0.75rem', color: '#a0a0a0', marginBottom: '4px' }}>
            消耗速率
          </div>
          <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
            {props.metrics.consumptionRate.toFixed(2)}/100m
          </div>
        </div>
        
        <div>
          <div style={{ fontSize: '0.75rem', color: '#a0a0a0', marginBottom: '4px' }}>
            恢复速率
          </div>
          <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
            {props.metrics.recoveryRate.toFixed(2)}/km
          </div>
        </div>
        
        <div>
          <div style={{ fontSize: '0.75rem', color: '#a0a0a0', marginBottom: '4px' }}>
            剩余时间
          </div>
          <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
            {formatTime(props.metrics.estimatedRemaining)}
          </div>
        </div>
        
        <div>
          <div style={{ fontSize: '0.75rem', color: '#a0a0a0', marginBottom: '4px' }}>
            临界阈值
          </div>
          <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#ef4444' }}>
            {props.metrics.criticalThreshold}%
          </div>
        </div>
      </div>
      
      <AnimatePresence>
        {props.estimate && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #2a2a3a' }}
          >
            <div style={{ fontSize: '0.8rem', color: '#a0a0a0', marginBottom: '8px' }}>
              预测最低体力
            </div>
            <div style={{ 
              fontSize: '1.3rem', 
              fontWeight: 700,
              color: getStaminaColor(props.estimate.lowestStamina)
            }}>
              {Math.round(props.estimate.lowestStamina)}%
            </div>
            
            {props.estimate.criticalPoints.length > 0 && (
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                style={{
                  marginTop: '12px',
                  padding: '10px 12px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: '8px'
                }}
              >
                <div style={{ 
                  fontSize: '0.75rem', 
                  color: '#ef4444', 
                  fontWeight: 600,
                  marginBottom: '4px'
                }}>
                  ⚠️ 检测到 {props.estimate.criticalPoints.length} 个体力临界点
                </div>
                <div style={{ fontSize: '0.75rem', color: '#a0a0a0' }}>
                  建议在路径前准备额外补给
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      
      {props.waypoints && props.waypoints.length >= 2 && (
        <div style={{ 
          display: 'flex', 
          gap: '8px', 
          marginTop: '16px',
          paddingTop: '16px',
          borderTop: '1px solid #2a2a3a'
        }}>
          {!isAnimating() ? (
            <motion.button
              class="btn btn-primary"
              style={{ flex: 1, padding: '10px 16px', fontSize: '0.85rem' }}
              onClick={simulateHiking}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              ▶ 模拟徒步
            </motion.button>
          ) : (
            <motion.button
              class="btn btn-secondary"
              style={{ flex: 1, padding: '10px 16px', fontSize: '0.85rem' }}
              onClick={stopSimulation}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              ⏸ 暂停
            </motion.button>
          )}
          <motion.button
            class="btn btn-secondary"
            style={{ padding: '10px 16px', fontSize: '0.85rem' }}
            onClick={resetSimulation}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            ↺ 重置
          </motion.button>
        </div>
      )}
    </div>
  )
}

export default StaminaMonitor
