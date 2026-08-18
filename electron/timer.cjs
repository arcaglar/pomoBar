const DEFAULT_DURATION_MINUTES = 25
const MIN_DURATION_MINUTES = 1
const MAX_DURATION_MINUTES = 999
const TICK_MS = 200

function formatTime(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

function normalizeMinutes(value) {
  const minutes = typeof value === 'number' ? value : Number.parseInt(String(value).trim(), 10)
  if (!Number.isFinite(minutes) || minutes < MIN_DURATION_MINUTES) {
    return null
  }
  return Math.min(Math.floor(minutes), MAX_DURATION_MINUTES)
}

function createTimer() {
  const state = {
    durationMinutes: DEFAULT_DURATION_MINUTES,
    remainingSeconds: DEFAULT_DURATION_MINUTES * 60,
    isRunning: false,
    endTime: null,
  }

  let tickInterval = null
  let hasNotified = false
  let onChange = () => {}
  let onComplete = () => {}

  function snapshot() {
    return {
      durationMinutes: state.durationMinutes,
      remainingSeconds: state.remainingSeconds,
      isRunning: state.isRunning,
      endTime: state.endTime,
    }
  }

  function syncRemainingFromClock() {
    if (!state.isRunning || state.endTime == null) {
      return state.remainingSeconds
    }

    const remainingMs = state.endTime - Date.now()
    if (remainingMs <= 0) {
      return 0
    }

    return Math.max(1, Math.ceil(remainingMs / 1000))
  }

  function emit() {
    onChange(snapshot())
  }

  function stopTick() {
    if (tickInterval != null) {
      clearInterval(tickInterval)
      tickInterval = null
    }
  }

  function complete() {
    if (hasNotified) {
      stopTick()
      state.remainingSeconds = 0
      state.isRunning = false
      state.endTime = null
      return
    }

    hasNotified = true
    stopTick()
    state.remainingSeconds = 0
    state.isRunning = false
    state.endTime = null
    emit()
    onComplete(state.durationMinutes)
  }

  function tick() {
    if (!state.isRunning || state.endTime == null) {
      return
    }

    const remainingMs = state.endTime - Date.now()
    if (remainingMs <= 0) {
      complete()
      return
    }

    const remainingSeconds = Math.max(1, Math.ceil(remainingMs / 1000))
    if (remainingSeconds !== state.remainingSeconds) {
      state.remainingSeconds = remainingSeconds
      emit()
    }
  }

  function startTick() {
    if (tickInterval != null) {
      return
    }
    tickInterval = setInterval(tick, TICK_MS)
  }

  function getState() {
    if (state.isRunning) {
      state.remainingSeconds = syncRemainingFromClock()
    }
    return snapshot()
  }

  function start() {
    if (state.isRunning) {
      return getState()
    }

    const remainingSeconds = syncRemainingFromClock()
    if (remainingSeconds <= 0) {
      state.remainingSeconds = 0
      state.isRunning = false
      state.endTime = null
      return getState()
    }

    hasNotified = false
    state.remainingSeconds = remainingSeconds
    state.isRunning = true
    state.endTime = Date.now() + remainingSeconds * 1000
    startTick()
    emit()
    return getState()
  }

  function pause() {
    if (!state.isRunning) {
      return getState()
    }

    state.remainingSeconds = syncRemainingFromClock()
    state.isRunning = false
    state.endTime = null
    stopTick()
    emit()
    return getState()
  }

  function reset() {
    stopTick()
    hasNotified = false
    state.isRunning = false
    state.endTime = null
    state.remainingSeconds = state.durationMinutes * 60
    emit()
    return getState()
  }

  function setDuration(minutes) {
    const nextMinutes = normalizeMinutes(minutes)
    if (nextMinutes == null) {
      return getState()
    }

    stopTick()
    hasNotified = false
    state.durationMinutes = nextMinutes
    state.remainingSeconds = nextMinutes * 60
    state.isRunning = false
    state.endTime = null
    emit()
    return getState()
  }

  function destroy() {
    stopTick()
  }

  return {
    getState,
    start,
    pause,
    reset,
    setDuration,
    destroy,
    onChange(listener) {
      onChange = typeof listener === 'function' ? listener : () => {}
    },
    onComplete(listener) {
      onComplete = typeof listener === 'function' ? listener : () => {}
    },
  }
}

module.exports = {
  createTimer,
  formatTime,
  DEFAULT_DURATION_MINUTES,
}
