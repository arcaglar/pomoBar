const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('pomodoro', {
  getState() {
    return ipcRenderer.invoke('timer:get-state')
  },
  setDuration(minutes) {
    return ipcRenderer.invoke('timer:set-duration', minutes)
  },
  start() {
    return ipcRenderer.invoke('timer:start')
  },
  pause() {
    return ipcRenderer.invoke('timer:pause')
  },
  reset() {
    return ipcRenderer.invoke('timer:reset')
  },
  onStateChanged(callback) {
    if (typeof callback !== 'function') {
      return () => {}
    }

    const listener = (_event, state) => {
      callback(state)
    }

    ipcRenderer.on('timer:state-changed', listener)
    return () => {
      ipcRenderer.removeListener('timer:state-changed', listener)
    }
  },
  onFinished(callback) {
    if (typeof callback !== 'function') {
      return () => {}
    }

    const listener = (_event, payload) => {
      callback(payload)
    }

    ipcRenderer.on('timer:finished', listener)
    return () => {
      ipcRenderer.removeListener('timer:finished', listener)
    }
  },
})
