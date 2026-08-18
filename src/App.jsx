import { useEffect, useRef, useState } from 'react'
import './App.css'

const DEFAULT_STATE = {
  durationMinutes: 25,
  remainingSeconds: 25 * 60,
  isRunning: false,
  endTime: null,
}

function formatTime(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

function App() {
  const [state, setState] = useState(DEFAULT_STATE)
  const [durationInput, setDurationInput] = useState(String(DEFAULT_STATE.durationMinutes))
  const durationFocusedRef = useRef(false)

  useEffect(() => {
    if (!window.pomodoro) {
      return undefined
    }

    const unsubscribe = window.pomodoro.onStateChanged(setState)
    window.pomodoro.getState().then(setState)

    return unsubscribe
  }, [])

  useEffect(() => {
    if (!durationFocusedRef.current) {
      setDurationInput(String(state.durationMinutes))
    }
  }, [state.durationMinutes])

  function commitDuration(rawValue) {
    const parsed = Number.parseInt(String(rawValue).trim(), 10)
    if (!Number.isFinite(parsed) || parsed < 1) {
      setDurationInput(String(state.durationMinutes))
      return
    }

    const minutes = Math.min(Math.floor(parsed), 999)
    setDurationInput(String(minutes))
    window.pomodoro?.setDuration(minutes)
  }

  function handleDurationChange(event) {
    const value = event.target.value
    if (value !== '' && !/^\d+$/.test(value)) {
      return
    }

    setDurationInput(value)

    if (value.trim() === '') {
      return
    }

    const parsed = Number.parseInt(value, 10)
    if (!Number.isFinite(parsed) || parsed < 1) {
      return
    }

    window.pomodoro?.setDuration(Math.min(parsed, 999))
  }

  function handleDurationBlur() {
    durationFocusedRef.current = false
    commitDuration(durationInput)
  }

  function handleDurationKeyDown(event) {
    if (event.key === 'Enter') {
      event.currentTarget.blur()
    }
  }

  if (!window.pomodoro) {
    return (
      <div className="panel">
        <p className="label">Pomodoro</p>
        <p className="hint">Bu arayüz Electron içinde açılır.</p>
      </div>
    )
  }

  return (
    <div className="panel">
      <p className="label">Pomodoro</p>
      <p className="timer">{formatTime(state.remainingSeconds)}</p>

      <label className="duration">
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          spellCheck={false}
          value={durationInput}
          disabled={state.isRunning}
          onFocus={() => {
            durationFocusedRef.current = true
          }}
          onChange={handleDurationChange}
          onBlur={handleDurationBlur}
          onKeyDown={handleDurationKeyDown}
          aria-label="Pomodoro süresi (dakika)"
        />
        <span>dakika</span>
      </label>

      <div className="actions">
        {state.isRunning ? (
          <button type="button" className="primary" onClick={() => window.pomodoro.pause()}>
            Durdur
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            onClick={() => window.pomodoro.start()}
            disabled={state.remainingSeconds <= 0}
          >
            Başlat
          </button>
        )}
        <button type="button" className="secondary" onClick={() => window.pomodoro.reset()}>
          Sıfırla
        </button>
      </div>
    </div>
  )
}

export default App
