// Global variables
let currentSection = "twitter"
let queueStatus = "stopped"
let selectedChatId = null
let tweetQueue = []
let countdownIntervalId = null
let nextPostTimestamp = null
let sentCount = 0
let monitorStatus = {
  isRunning: false,
  connectionType: 'Disconnected',
  processedTransactions: 0,
  lastProcessedTime: null
}

// Import Bootstrap
const bootstrap = window.bootstrap

// Initialize the application
document.addEventListener("DOMContentLoaded", () => {
  initializeApp()
  setupEventListeners()
  loadInitialData()
  // load queue from server
  fetchQueue()
})

// Initialize application
function initializeApp() {
  // Set up navigation
  setupNavigation()

  // Initialize tooltips
  var tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'))
  var tooltipList = tooltipTriggerList.map((tooltipTriggerEl) => new bootstrap.Tooltip(tooltipTriggerEl))
}

// Setup navigation
function setupNavigation() {
  const navLinks = document.querySelectorAll(".nav-link[data-section]")
  navLinks.forEach((link) => {
    link.addEventListener("click", function (e) {
      e.preventDefault()
      const section = this.getAttribute("data-section")
      showSection(section)
    })
  })
}

// Show specific section
function showSection(sectionName) {
  // Hide all sections
  document.querySelectorAll(".content-section").forEach((section) => {
    section.classList.remove("active")
  })

  // Show target section
  const targetSection = document.getElementById(sectionName)
  if (targetSection) {
    targetSection.classList.add("active")
    currentSection = sectionName
  }

  // Update navigation
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.classList.remove("active")
  })

  const activeLink = document.querySelector(`[data-section="${sectionName}"]`)
  if (activeLink) {
    activeLink.classList.add("active")
  }

  // Load section-specific data
  loadSectionData(sectionName)
}

// Setup event listeners
function setupEventListeners() {
  // Upload form
  const uploadForm = document.getElementById("upload-form")
  if (uploadForm) {
    uploadForm.addEventListener("submit", handleUploadSubmit)
  }

  // Image upload
  const uploadArea = document.getElementById("upload-area")
  const imageInput = document.getElementById("tweet-image")

  if (uploadArea && imageInput) {
    uploadArea.addEventListener("click", () => imageInput.click())
    imageInput.addEventListener("change", handleImageSelect)
  }

  // Remove image button
  const removeImageBtn = document.getElementById("remove-image")
  if (removeImageBtn) {
    removeImageBtn.addEventListener("click", removeSelectedImage)
  }

  // Character counter
  const tweetText = document.getElementById("tweet-text")
  if (tweetText) {
    tweetText.addEventListener("input", updateCharacterCount)
  }

  // Queue controls
  setupQueueControls()

  // Telegram controls
  setupTelegramControls()

  // Pump Fun Monitor controls
  setupPumpFunControls()
  setupTelegramControls()

  // Log refresh buttons
  setupLogControls()
}

// Handle upload form submission
function handleUploadSubmit(e) {
  e.preventDefault()

  const formData = new FormData()
  const tweetText = document.getElementById("tweet-text").value
  const tweetImage = document.getElementById("tweet-image").files[0]
  if (!tweetText.trim()) {
    showToast("Error", "El texto del tweet es requerido", "error")
    return
  }

  // If image present -> use multipart upload endpoint
  const textWithTime = tweetText

  if (tweetImage) {
    formData.append("text", textWithTime)
    formData.append("image", tweetImage)

    const submitBtn = document.querySelector('#upload-form button[type="submit"]')
    const originalText = submitBtn.innerHTML
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Subiendo...'
    submitBtn.disabled = true

    fetch('/twitter/upload-image', { method: 'POST', body: formData })
      .then(r => r.json())
      .then(res => {
        submitBtn.innerHTML = originalText
        submitBtn.disabled = false
        if (res.success) {
          document.getElementById("upload-form").reset()
          removeSelectedImage()
          updateCharacterCount()
          showToast('Éxito', 'Imagen subida y añadida a la cola', 'success')
          fetchQueue()
        } else {
          showToast('Error', res.error || 'Error subiendo imagen', 'error')
        }
      })
      .catch(err => {
        submitBtn.innerHTML = originalText
        submitBtn.disabled = false
        showToast('Error', err.message || 'Error de red', 'error')
      })

    return
  }

  // No image: fetch existing tweets, append new one and upload full list
  (async () => {
    try {
      const resp = await fetch('/twitter/tweets')
      const data = await resp.json()
      const existing = Array.isArray(data.tweets) ? data.tweets : []
      existing.push({ text: textWithTime, image: '' })
      const submitBtn = document.querySelector('#upload-form button[type="submit"]')
      const originalText = submitBtn.innerHTML
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Subiendo...'
      submitBtn.disabled = true

      const r = await fetch('/twitter/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tweets: existing }) })
      const jr = await r.json()
      submitBtn.innerHTML = originalText
      submitBtn.disabled = false
      if (jr.success) {
        document.getElementById("upload-form").reset()
        updateCharacterCount()
        showToast('Éxito', 'Tweet añadido a la cola', 'success')
        fetchQueue()
      } else {
        showToast('Error', jr.error || 'Error subiendo tweet', 'error')
      }
    } catch (err) {
      showToast('Error', err.message || 'Error de red', 'error')
    }
  })()
}

// Simulate upload process
// Fetch queue from server and update UI
async function fetchQueue() {
  try {
    const r = await fetch('/twitter/tweets')
    const j = await r.json()
    const q = Array.isArray(j.queue) ? j.queue : []
    // normalize to include id and timestamp
    tweetQueue.length = 0
    q.forEach((it, idx) => {
      let image = it.image || null
      if (image && !image.startsWith('/')) image = '/' + image
      tweetQueue.push({ id: idx + 1, text: it.text, image: image, delay: Math.round((it.timeMs || 0) / 60000), timeMs: it.timeMs || null, timestamp: new Date().toLocaleString() })
    })
    updateTweetQueue()
  updateQueueCount()
  } catch (err) {
    showToast('Error', 'No se pudo cargar la cola: ' + err.message, 'error')
  }
}

// Handle image selection
function handleImageSelect(e) {
  const file = e.target.files[0]
  if (!file) return

  // Validate file type
  if (!file.type.startsWith("image/")) {
    showToast("Error", "Por favor selecciona un archivo de imagen válido", "error")
    return
  }

  // Validate file size (5MB)
  if (file.size > 5 * 1024 * 1024) {
    showToast("Error", "La imagen debe ser menor a 5MB", "error")
    return
  }

  // Show preview
  const reader = new FileReader()
  reader.onload = (e) => {
    const placeholder = document.getElementById("upload-placeholder")
    const preview = document.getElementById("image-preview")
    const previewImg = document.getElementById("preview-img")

    placeholder.style.display = "none"
    preview.style.display = "block"
    previewImg.src = e.target.result
  }
  reader.readAsDataURL(file)
}

// Remove selected image
function removeSelectedImage() {
  const placeholder = document.getElementById("upload-placeholder")
  const preview = document.getElementById("image-preview")
  const imageInput = document.getElementById("tweet-image")

  placeholder.style.display = "block"
  preview.style.display = "none"
  imageInput.value = ""
}

// Update character count
function updateCharacterCount() {
  const tweetText = document.getElementById("tweet-text")
  const charCount = document.getElementById("char-count")

  if (tweetText && charCount) {
    const count = tweetText.value.length
    charCount.textContent = count

    // Update color based on count
    charCount.className = ""
    if (count > 250) {
      charCount.classList.add("char-danger")
    } else if (count > 200) {
      charCount.classList.add("char-warning")
    }
  }
}

// Setup queue controls
function setupQueueControls() {
  const startBtn = document.getElementById("start-queue")
  const stopBtn = document.getElementById("stop-queue")
  const sendNowBtn = document.getElementById("send-now")
  const refreshBtn = document.getElementById("refresh-queue")

  if (startBtn) startBtn.addEventListener("click", startQueue)
  if (stopBtn) stopBtn.addEventListener("click", stopQueue)
  if (sendNowBtn) sendNowBtn.addEventListener("click", sendNow)
  if (refreshBtn) refreshBtn.addEventListener("click", refreshQueue)

  // Dashboard quick start button (if present)
  const dashboardStartBtn = document.getElementById("start-queue-btn")
  if (dashboardStartBtn) dashboardStartBtn.addEventListener("click", startQueue)
}

// Queue control functions
function startQueue() {
  // Start posting loop on server
  const intervalInput = document.getElementById('interval-minutes')
  const minutes = intervalInput ? parseInt(intervalInput.value || '60', 10) : 60
  const ms = Math.max(1000, minutes * 60 * 1000)
  fetch('/twitter/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ intervalMs: ms }) })
    .then(r => r.json())
    .then(res => {
      if (res.success) {
        queueStatus = 'running'
        // server may return nextPost ms remaining
        if (res.nextPostAt) {
          nextPostTimestamp = new Date(res.nextPostAt).getTime()
        } else {
          nextPostTimestamp = Date.now() + ms
        }
        startCountdown()
        updateQueueStatus()
        showToast('Éxito', 'Cola de tweets iniciada en el servidor', 'success')
        fetchQueue()
      } else {
        showToast('Error', res.error || 'No se pudo iniciar la cola', 'error')
      }
    })
    .catch(err => showToast('Error', err.message || 'Error de red', 'error'))
}

function stopQueue() {
  fetch('/twitter/stop', { method: 'POST' })
    .then(r => r.json())
    .then(res => {
      if (res.success) {
        queueStatus = 'stopped'
        stopCountdown()
        updateQueueStatus()
        showToast('Info', 'Cola detenida en el servidor', 'info')
      } else {
        showToast('Error', res.error || 'Error deteniendo la cola', 'error')
      }
    })
    .catch(err => showToast('Error', err.message || 'Error de red', 'error'))
}

function sendNow() {
  if (tweetQueue.length === 0) {
    showToast('Advertencia', 'No hay tweets en la cola', 'warning')
    return
  }
  // send first item (index 0)
  fetch('/twitter/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ index: 0 }) })
    .then(r => r.json())
    .then(res => {
      if (res.success) {
        showToast('Éxito', 'Tweet enviado', 'success')
        sentCount += 1
        fetchQueue()
        updateSentRemaining()
      } else {
        showToast('Error', res.error || 'Error enviando tweet', 'error')
      }
    })
    .catch(err => showToast('Error', err.message || 'Error de red', 'error'))
}

function refreshQueue() {
  // Simulate API call to refresh queue
  showToast("Info", "Cola actualizada", "info")
  updateTweetQueue()
}

// Process queue simulation
// Posting is handled on the server; we update UI by fetching the queue after posting actions

// Update queue status display
function updateQueueStatus() {
  const statusBadge = document.getElementById("queue-status")
  const statusText = document.getElementById("queue-status-text")
  if (statusBadge) {
    statusBadge.textContent = queueStatus === "running" ? "Activa" : "Detenida"
    statusBadge.className = `badge ${queueStatus === "running" ? "bg-success" : "bg-secondary"}`
  }
  if (statusText) {
    statusText.textContent = queueStatus === "running" ? "Activa" : "Detenida"
  }
}

// Update tweet queue display
function updateTweetQueue() {
  const queueContainer = document.getElementById("tweet-queue")
  if (!queueContainer) return

  if (tweetQueue.length === 0) {
    queueContainer.innerHTML = `
            <div class="col-12 text-center text-muted py-5">
                <i class="bi bi-inbox display-1"></i>
                <p class="mt-3">No hay tweets en cola</p>
                <p class="small">Sube tu primer tweet para comenzar</p>
            </div>
        `
    return
  }

  queueContainer.innerHTML = tweetQueue
    .map(
      (tweet, index) => `
        <div class="col-md-6 col-lg-4">
            <div class="tweet-card fade-in">
                ${
                  tweet.image
                    ? `<img src="${tweet.image}" alt="Tweet image" class="tweet-image" onclick="showImageModal('${tweet.image}')">`
                    : `
                    <div class="tweet-image d-flex align-items-center justify-content-center bg-light">
                        <i class="bi bi-image display-4 text-muted"></i>
                    </div>
                `
                }
        <div class="tweet-text">${tweet.text}</div>
        <div class="d-flex justify-content-between align-items-center mt-2">
          <small class="text-muted">${tweet.timestamp}</small>
          <span class="badge bg-success">Añadido</span>
        </div>
            </div>
        </div>
    `,
    )
    .join("")

  // Update counts
  updateSentRemaining()
}

function updateSentRemaining() {
  const sentEl = document.getElementById('queue-sent-count')
  const remEl = document.getElementById('queue-remaining-count')
  if (sentEl) sentEl.textContent = sentCount
  if (remEl) remEl.textContent = tweetQueue.length
}

function startCountdown() {
  stopCountdown()
  if (!nextPostTimestamp) return
  countdownIntervalId = setInterval(() => {
    const now = Date.now()
    const diff = Math.max(0, nextPostTimestamp - now)
    const minutes = Math.floor(diff / 60000)
    const seconds = Math.floor((diff % 60000) / 1000)
    const text = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    const el = document.getElementById('queue-countdown')
    if (el) el.textContent = text
    if (diff <= 0) {
      // count down finished; request server for status and refresh queue
      fetch('/twitter/next')
        .then(r => r.json())
        .then(j => {
          if (j.nextPostAt) nextPostTimestamp = new Date(j.nextPostAt).getTime()
          else nextPostTimestamp = Date.now() + 60 * 60 * 1000
          // increment sent count when server indicates a post happened
          if (j.didPost) sentCount += 1
          updateSentRemaining()
        })
        .catch(() => {})
    }
  }, 1000)
}

function stopCountdown() {
  if (countdownIntervalId) clearInterval(countdownIntervalId)
  countdownIntervalId = null
  const el = document.getElementById('queue-countdown')
  if (el) el.textContent = '--:--'
}

// Post specific tweet
// posting and removal handled on server; UI shows added items only

// Show image modal
function showImageModal(imageSrc) {
  const modal = new bootstrap.Modal(document.getElementById("imageModal"))
  const modalImage = document.getElementById("modal-image")
  modalImage.src = imageSrc
  modal.show()
}

// Setup Telegram controls
function setupTelegramControls() {
  const refreshChatsBtn = document.getElementById("refresh-chats")
  const manualMessageForm = document.getElementById("manual-message-form")
  const sendAlertBtn = document.getElementById('send-alert-btn')
  const setupWebhookBtn = document.getElementById("setup-webhook-btn")

  if (refreshChatsBtn) {
    refreshChatsBtn.addEventListener("click", refreshTelegramChats)
  }

  if (manualMessageForm) {
    manualMessageForm.addEventListener("submit", sendManualMessage)
  }

  if (sendAlertBtn) {
    sendAlertBtn.addEventListener('click', () => {
      fetch('/manual-tweet', { method: 'POST' })
        .then(r => r.json())
        .then(j => {
          if (j.success) showToast('Éxito', j.message || 'Alerta enviada al chat seleccionado', 'success')
          else showToast('Info', j.message || j.error || 'Telegram no configurado o chat no seleccionado', 'info')
        })
        .catch(err => showToast('Error', err.message || 'Error de red', 'error'))
    })
  }

  if (setupWebhookBtn) {
    setupWebhookBtn.addEventListener("click", setupWebhook)
  }
}

// Refresh Telegram chats
function refreshTelegramChats() {
  fetch('/telegram/chats')
    .then(r => r.json())
    .then(j => {
      const chats = Array.isArray(j.chats) ? j.chats : []
      updateTelegramChats(chats)
      showToast('Info', 'Chats actualizados', 'info')
    })
    .catch(err => showToast('Error', err.message || 'No se pudieron cargar chats', 'error'))
}

// Update Telegram chats display
function updateTelegramChats(chats) {
  const chatsContainer = document.getElementById("telegram-chats")
  if (!chatsContainer) return

  if (chats.length === 0) {
    chatsContainer.innerHTML = `
            <div class="text-center text-muted py-4">
                <i class="bi bi-chat-square-dots display-4"></i>
                <p class="mt-3">No hay chats detectados</p>
                <p class="small">Envía un mensaje al bot para detectar chats</p>
            </div>
        `
    return
  }

  chatsContainer.innerHTML = chats
    .map(
      (chat) => `
        <div class="list-group-item chat-item d-flex align-items-center ${selectedChatId === chat.id ? "active" : ""}" 
             onclick="selectChat('${chat.id}', '${chat.title}', '${chat.type}')">
            <div class="me-3">
                <i class="bi bi-${chat.type === "private" ? "person" : chat.type === "group" ? "people" : "broadcast"}"></i>
            </div>
            <div class="flex-grow-1">
                <h6 class="mb-0">${chat.title}</h6>
                <small class="text-muted">${chat.type === "private" ? "Chat privado" : chat.type === "group" ? "Grupo" : "Canal"}</small>
            </div>
            <div>
                <small class="text-muted">ID: ${chat.id}</small>
            </div>
        </div>
    `,
    )
    .join("")
}

// Select Telegram chat
function selectChat(chatId, title, type) {
  selectedChatId = chatId

  // Update chat selection display
  updateTelegramChats([
    { id: "123456789", title: "Chat Personal", type: "private" },
    { id: "987654321", title: "Grupo de Trabajo", type: "group" },
    { id: "456789123", title: "Canal de Noticias", type: "channel" },
  ])

  // Update selected chat info
  const selectedChatInfo = document.getElementById("selected-chat-info")
  if (selectedChatInfo) {
    selectedChatInfo.innerHTML = `
            <div class="d-flex align-items-center">
                <div class="me-3">
                    <div class="status-icon bg-primary">
                        <i class="bi bi-${type === "private" ? "person" : type === "group" ? "people" : "broadcast"}"></i>
                    </div>
                </div>
                <div>
                    <h6 class="mb-0">${title}</h6>
                    <small class="text-muted">ID: ${chatId}</small>
                    <br>
                    <small class="text-success">
                        <i class="bi bi-check-circle me-1"></i>
                        Chat seleccionado
                    </small>
                </div>
            </div>
        `
  }

  showToast("Éxito", `Chat "${title}" seleccionado`, "success")
  // Persist selection on server
  fetch('/telegram/select', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId }) })
    .then(r => r.json())
    .then(res => {
      if (!res.success) showToast('Error', 'No se pudo seleccionar chat en el servidor', 'error')
    })
    .catch(() => {})
}

// Send manual message
function sendManualMessage(e) {
  e.preventDefault()

  const messageText = document.getElementById("manual-message").value

  if (!messageText.trim()) {
    showToast("Error", "El mensaje no puede estar vacío", "error")
    return
  }

  if (!selectedChatId) {
    showToast("Error", "Selecciona un chat primero", "error")
    return
  }

  const submitBtn = e.target.querySelector('button[type="submit"]')
  const originalText = submitBtn.innerHTML
  submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Enviando...'
  submitBtn.disabled = true

  fetch('/tweet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: messageText }) })
    .then(r => r.json())
    .then(res => {
      submitBtn.innerHTML = originalText
      submitBtn.disabled = false
      if (res.success) {
        document.getElementById('manual-message').value = ''
        showToast('Éxito', 'Mensaje enviado al bot', 'success')
      } else {
        showToast('Error', res.error || 'Error enviando mensaje', 'error')
      }
    })
    .catch(err => {
      submitBtn.innerHTML = originalText
      submitBtn.disabled = false
      showToast('Error', err.message || 'Error de red', 'error')
    })
}

// Setup log controls
function setupLogControls() {
  const refreshTelegramLogsBtn = document.getElementById("refresh-telegram-logs")

  if (refreshTelegramLogsBtn) {
    refreshTelegramLogsBtn.addEventListener("click", () => refreshLogs("telegram"))
  }
}

// Refresh logs
function refreshLogs(type) {
  const container = document.getElementById(`${type}-logs`)
  if (!container) return
  // Fetch logs from server
  fetch(`/${type === 'twitter' ? 'twitter' : 'telegram'}/logs`)
    .then(r => r.json())
    .then(j => {
      const lines = Array.isArray(j.lines) ? j.lines : []
      container.innerHTML = lines.map(l => `<div class="log-entry">${l}</div>`).join('')
      container.scrollTop = container.scrollHeight
      showToast('Info', `Logs de ${type} actualizados`, 'info')
    })
    .catch(err => showToast('Error', 'No se pudieron cargar logs: ' + err.message, 'error'))
}

// Load section-specific data
function loadSectionData(section) {
  switch (section) {
    case "twitter":
      fetchQueue()
      break
    case "telegram":
      refreshTelegramChats()
      break
    case "pumpfun":
      loadPumpFunData()
      break
  }
}

// Load initial data
function loadInitialData() {
  fetchQueue()
  updateQueueStatus()
}

// Update dashboard statistics
function updateQueueCount() {
  const queueCountElement = document.getElementById("queue-count")
  if (queueCountElement) queueCountElement.textContent = `${tweetQueue.length} pendientes`
}

// Show toast notification
function showToast(title, message, type = "info") {
  const toast = document.getElementById("toast")
  const toastMessage = document.getElementById("toast-message")

  if (!toast || !toastMessage) return

  // Update toast content
  const toastHeader = toast.querySelector(".toast-header strong")
  const toastIcon = toast.querySelector(".toast-header i")

  if (toastHeader) toastHeader.textContent = title
  if (toastMessage) toastMessage.textContent = message

  // Update icon based on type
  if (toastIcon) {
    toastIcon.className = `bi me-2 ${
      type === "success"
        ? "bi-check-circle text-success"
        : type === "error"
          ? "bi-exclamation-triangle text-danger"
          : type === "warning"
            ? "bi-exclamation-triangle text-warning"
            : "bi-info-circle text-info"
    }`
  }

  // Show toast
  const bsToast = new bootstrap.Toast(toast)
  bsToast.show()
}

// Utility functions
function formatFileSize(bytes) {
  if (bytes === 0) return "0 Bytes"
  const k = 1024
  const sizes = ["Bytes", "KB", "MB", "GB"]
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Number.parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i]
}

function formatTime(minutes) {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `${hours}h ${mins}m`
}

// Auto-refresh functionality
setInterval(() => {
  if (currentSection === "telegram") {
    // Auto-refresh telegram logs when viewing telegram
    refreshLogs('telegram')
  } else if (currentSection === "pumpfun") {
    // Auto-refresh pump fun status
    refreshMonitorStatus()
    refreshPurchases()
  }

  // Update queue count badge periodically
  updateQueueCount()
}, 30000)

// === PUMP FUN MONITOR FUNCTIONS ===

// Setup Pump Fun Monitor controls
function setupPumpFunControls() {
  const startBtn = document.getElementById("start-monitor")
  const stopBtn = document.getElementById("stop-monitor")
  const refreshBtn = document.getElementById("refresh-status")
  const simulateBtn = document.getElementById("simulate-purchase")
  const refreshPurchasesBtn = document.getElementById("refresh-purchases")

  if (startBtn) {
    startBtn.addEventListener("click", startMonitor)
  }
  
  if (stopBtn) {
    stopBtn.addEventListener("click", stopMonitor)
  }
  
  if (refreshBtn) {
    refreshBtn.addEventListener("click", refreshMonitorStatus)
  }
  
  if (simulateBtn) {
    simulateBtn.addEventListener("click", simulatePurchase)
  }
  
  if (refreshPurchasesBtn) {
    refreshPurchasesBtn.addEventListener("click", refreshPurchases)
  }
}

// Start monitor
async function startMonitor() {
  try {
    const response = await fetch("/pumpfun/monitor/start", {
      method: "POST"
    })
    
    const result = await response.json()
    
    if (result.success) {
      showToast("Éxito", "Monitor de Pump Fun iniciado", "success")
      updateMonitorUI(result.status)
    } else {
      showToast("Error", result.error || "Error iniciando monitor", "error")
    }
  } catch (error) {
    showToast("Error", "Error de conexión: " + error.message, "error")
  }
}

// Stop monitor
async function stopMonitor() {
  try {
    const response = await fetch("/pumpfun/monitor/stop", {
      method: "POST"
    })
    
    const result = await response.json()
    
    if (result.success) {
      showToast("Éxito", "Monitor de Pump Fun detenido", "success")
      refreshMonitorStatus()
    } else {
      showToast("Error", result.error || "Error deteniendo monitor", "error")
    }
  } catch (error) {
    showToast("Error", "Error de conexión: " + error.message, "error")
  }
}

// Refresh monitor status
async function refreshMonitorStatus() {
  try {
    const response = await fetch("/pumpfun/monitor/status")
    const result = await response.json()
    
    if (result.success) {
      updateMonitorUI(result.status)
    }
  } catch (error) {
    console.error("Error refreshing monitor status:", error)
  }
}

// Update monitor UI
function updateMonitorUI(status) {
  if (!status) return
  
  // Update status badge
  const statusBadge = document.getElementById("monitor-status")
  const stateBadge = document.getElementById("monitor-state")
  
  if (statusBadge) {
    statusBadge.textContent = status.isRunning ? "Activo" : "Inactivo"
    statusBadge.className = `badge ${status.isRunning ? "bg-success" : "bg-secondary"}`
  }
  
  if (stateBadge) {
    stateBadge.textContent = status.isRunning ? "Monitoreando" : "Detenido"
  }
  
  // Update connection type
  const connectionType = document.getElementById("connection-type")
  if (connectionType) {
    connectionType.textContent = status.connectionType || "Desconectado"
  }
  
  // Update stats
  const processedCount = document.getElementById("processed-count")
  if (processedCount) {
    processedCount.textContent = status.processedTransactions || 0
  }
  
  const lastCheck = document.getElementById("last-check")
  if (lastCheck && status.lastProcessedTime) {
    const date = new Date(status.lastProcessedTime)
    lastCheck.textContent = date.toLocaleString()
  }
  
  // Update controls
  const startBtn = document.getElementById("start-monitor")
  const stopBtn = document.getElementById("stop-monitor")
  
  if (startBtn) {
    startBtn.disabled = status.isRunning
  }
  
  if (stopBtn) {
    stopBtn.disabled = !status.isRunning
  }
  
  // Store status globally
  monitorStatus = status
}

// Simulate purchase for testing
async function simulatePurchase() {
  try {
    const response = await fetch("/pumpfun/simulate", {
      method: "POST"
    })
    
    const result = await response.json()
    
    if (result.success) {
      showToast("Éxito", "Compra simulada enviada al Telegram", "success")
      setTimeout(() => refreshPurchases(), 1000)
    } else {
      showToast("Error", result.error || "Error simulando compra", "error")
    }
  } catch (error) {
    showToast("Error", "Error de conexión: " + error.message, "error")
  }
}

// Refresh purchases list
async function refreshPurchases() {
  try {
    const response = await fetch("/pumpfun/purchases")
    const result = await response.json()
    
    if (result.success) {
      updatePurchasesTable(result.purchases)
    }
  } catch (error) {
    console.error("Error refreshing purchases:", error)
  }
}

// Update purchases table
function updatePurchasesTable(purchases) {
  const tbody = document.getElementById("purchases-table")
  if (!tbody) return
  
  if (!purchases || purchases.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center text-muted py-4">
          <i class="bi bi-inbox display-4"></i>
          <p class="mt-3">No hay compras registradas</p>
        </td>
      </tr>
    `
    return
  }
  
  tbody.innerHTML = purchases.map(purchase => {
    const date = new Date(purchase.createdAt || purchase.timestamp).toLocaleString()
    const wallet = purchase.wallet || 'unknown'
    const sol = parseFloat(purchase.amountSOL || 0).toFixed(3)
    const usd = purchase.usd ? `$${parseFloat(purchase.usd).toFixed(2)}` : '-'
    const tokens = purchase.amountTokens || '-'
    
    return `
      <tr>
        <td>${date}</td>
        <td>
          <code class="small">${wallet}</code>
        </td>
        <td>
          <span class="badge bg-primary">${sol} SOL</span>
        </td>
        <td>${usd}</td>
        <td>${tokens}</td>
        <td>
          <span class="badge bg-success">Enviado</span>
        </td>
      </tr>
    `
  }).join('')
}

// Load section data for Pump Fun
function loadPumpFunData() {
  refreshMonitorStatus()
  refreshPurchases()
}

// Setup webhook for Telegram (for Render deployment)
async function setupWebhook() {
  try {
    const response = await fetch("/telegram/auto-webhook", {
      method: "POST"
    })
    
    const result = await response.json()
    
    if (result.success) {
      showToast("Éxito", `Webhook configurado: ${result.url}`, "success")
    } else {
      showToast("Error", result.error || "Error configurando webhook", "error")
    }
  } catch (error) {
    showToast("Error", "Error de conexión: " + error.message, "error")
  }
}
