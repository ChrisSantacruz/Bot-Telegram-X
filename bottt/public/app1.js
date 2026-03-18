// Global variables
let currentSection = "dashboard"
let queueStatus = "stopped"
let selectedChatId = null
const tweetQueue = []

// Import Bootstrap
const bootstrap = window.bootstrap

// Initialize the application
document.addEventListener("DOMContentLoaded", () => {
  initializeApp()
  setupEventListeners()
  loadInitialData()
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

  // Log refresh buttons
  setupLogControls()
}

// Handle upload form submission
function handleUploadSubmit(e) {
  e.preventDefault()

  const formData = new FormData()
  const tweetText = document.getElementById("tweet-text").value
  const tweetImage = document.getElementById("tweet-image").files[0]
  const tweetDelay = document.getElementById("tweet-delay").value

  if (!tweetText.trim()) {
    showToast("Error", "El texto del tweet es requerido", "error")
    return
  }

  formData.append("text", tweetText)
  formData.append("delay", tweetDelay || 60)

  if (tweetImage) {
    formData.append("image", tweetImage)
  }

  // Simulate upload (replace with actual API call)
  simulateUpload(formData)
}

// Simulate upload process
function simulateUpload(formData) {
  const submitBtn = document.querySelector('#upload-form button[type="submit"]')
  const originalText = submitBtn.innerHTML

  // Show loading state
  submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Subiendo...'
  submitBtn.disabled = true

  // Simulate API call
  setTimeout(() => {
    // Reset form
    document.getElementById("upload-form").reset()
    removeSelectedImage()
    updateCharacterCount()

    // Reset button
    submitBtn.innerHTML = originalText
    submitBtn.disabled = false

    // Show success message
    showToast("Éxito", "Tweet añadido a la cola correctamente", "success")

    // Add to queue (simulation)
    const text = formData.get("text")
    const delay = formData.get("delay")
    const image = formData.get("image")

    const newTweet = {
      id: Date.now(),
      text: text,
      delay: delay,
      image: image ? URL.createObjectURL(image) : null,
      timestamp: new Date().toLocaleString(),
    }

    tweetQueue.push(newTweet)
    updateTweetQueue()
    updateDashboardStats()
  }, 2000)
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

  // Dashboard quick start button
  const dashboardStartBtn = document.getElementById("start-queue-btn")
  if (dashboardStartBtn) dashboardStartBtn.addEventListener("click", startQueue)
}

// Queue control functions
function startQueue() {
  if (tweetQueue.length === 0) {
    showToast("Advertencia", "No hay tweets en la cola para procesar", "warning")
    return
  }

  queueStatus = "running"
  updateQueueStatus()
  showToast("Éxito", "Cola de tweets iniciada", "success")

  // Simulate queue processing
  processQueue()
}

function stopQueue() {
  queueStatus = "stopped"
  updateQueueStatus()
  showToast("Info", "Cola de tweets detenida", "info")
}

function sendNow() {
  if (tweetQueue.length === 0) {
    showToast("Advertencia", "No hay tweets en la cola", "warning")
    return
  }

  // Send first tweet in queue
  const tweet = tweetQueue[0]
  simulatePostTweet(tweet)
}

function refreshQueue() {
  // Simulate API call to refresh queue
  showToast("Info", "Cola actualizada", "info")
  updateTweetQueue()
}

// Process queue simulation
function processQueue() {
  if (queueStatus !== "running" || tweetQueue.length === 0) {
    queueStatus = "stopped"
    updateQueueStatus()
    return
  }

  const tweet = tweetQueue.shift()
  simulatePostTweet(tweet)

  // Schedule next tweet
  const delay = (tweet.delay || 60) * 60 * 1000 // Convert minutes to milliseconds
  setTimeout(() => {
    if (queueStatus === "running") {
      processQueue()
    }
  }, delay)

  updateTweetQueue()
  updateDashboardStats()
}

// Simulate posting a tweet
function simulatePostTweet(tweet) {
  showToast("Info", `Publicando tweet: "${tweet.text.substring(0, 30)}..."`, "info")

  // Simulate API delay
  setTimeout(() => {
    showToast("Éxito", "Tweet publicado correctamente", "success")
  }, 2000)
}

// Update queue status display
function updateQueueStatus() {
  const statusBadge = document.getElementById("queue-status")
  if (statusBadge) {
    statusBadge.textContent = queueStatus === "running" ? "Activa" : "Detenida"
    statusBadge.className = `badge ${queueStatus === "running" ? "bg-success" : "bg-secondary"}`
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
                <div class="tweet-meta">
                    <small class="text-muted">
                        <i class="bi bi-clock me-1"></i>
                        Delay: ${tweet.delay} min | ${tweet.timestamp}
                    </small>
                </div>
                <div class="d-flex gap-2">
                    <button class="btn btn-sm btn-primary flex-fill" onclick="postTweetNow(${index})">
                        <i class="bi bi-send me-1"></i>
                        Publicar
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="removeTweet(${index})">
                        <i class="bi bi-trash"></i>
                    </button>
                </div>
            </div>
        </div>
    `,
    )
    .join("")
}

// Post specific tweet
function postTweetNow(index) {
  if (index >= 0 && index < tweetQueue.length) {
    const tweet = tweetQueue.splice(index, 1)[0]
    simulatePostTweet(tweet)
    updateTweetQueue()
    updateDashboardStats()
  }
}

// Remove tweet from queue
function removeTweet(index) {
  if (index >= 0 && index < tweetQueue.length) {
    tweetQueue.splice(index, 1)
    updateTweetQueue()
    updateDashboardStats()
    showToast("Info", "Tweet eliminado de la cola", "info")
  }
}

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

  if (refreshChatsBtn) {
    refreshChatsBtn.addEventListener("click", refreshTelegramChats)
  }

  if (manualMessageForm) {
    manualMessageForm.addEventListener("submit", sendManualMessage)
  }
}

// Refresh Telegram chats
function refreshTelegramChats() {
  // Simulate API call
  const chats = [
    { id: "123456789", title: "Chat Personal", type: "private" },
    { id: "987654321", title: "Grupo de Trabajo", type: "group" },
    { id: "456789123", title: "Canal de Noticias", type: "channel" },
  ]

  updateTelegramChats(chats)
  showToast("Info", "Chats actualizados", "info")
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

  // Simulate sending message
  const submitBtn = e.target.querySelector('button[type="submit"]')
  const originalText = submitBtn.innerHTML

  submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Enviando...'
  submitBtn.disabled = true

  setTimeout(() => {
    document.getElementById("manual-message").value = ""
    submitBtn.innerHTML = originalText
    submitBtn.disabled = false

    showToast("Éxito", "Mensaje enviado correctamente", "success")
  }, 1500)
}

// Setup log controls
function setupLogControls() {
  const refreshTwitterLogsBtn = document.getElementById("refresh-twitter-logs")
  const refreshTelegramLogsBtn = document.getElementById("refresh-telegram-logs")

  if (refreshTwitterLogsBtn) {
    refreshTwitterLogsBtn.addEventListener("click", () => refreshLogs("twitter"))
  }

  if (refreshTelegramLogsBtn) {
    refreshTelegramLogsBtn.addEventListener("click", () => refreshLogs("telegram"))
  }
}

// Refresh logs
function refreshLogs(type) {
  const container = document.getElementById(`${type}-logs`)
  if (!container) return

  // Simulate log data
  const logs = [
    { timestamp: new Date().toLocaleString(), level: "info", message: `${type} bot iniciado correctamente` },
    { timestamp: new Date().toLocaleString(), level: "success", message: `Conexión establecida con ${type}` },
    { timestamp: new Date().toLocaleString(), level: "info", message: `Monitoreando actividad de ${type}` },
    { timestamp: new Date().toLocaleString(), level: "warning", message: `Rate limit detectado, esperando...` },
    { timestamp: new Date().toLocaleString(), level: "success", message: `Operación completada exitosamente` },
  ]

  container.innerHTML = logs
    .map(
      (log) => `
        <div class="log-entry ${log.level}">
            [${log.timestamp}] ${log.message}
        </div>
    `,
    )
    .join("")

  // Scroll to bottom
  container.scrollTop = container.scrollHeight

  showToast("Info", `Logs de ${type} actualizados`, "info")
}

// Load section-specific data
function loadSectionData(section) {
  switch (section) {
    case "dashboard":
      updateDashboardStats()
      break
    case "twitter":
      updateTweetQueue()
      break
    case "telegram":
      refreshTelegramChats()
      break
    case "logs":
      refreshLogs("twitter")
      refreshLogs("telegram")
      break
  }
}

// Load initial data
function loadInitialData() {
  updateDashboardStats()
  updateQueueStatus()
}

// Update dashboard statistics
function updateDashboardStats() {
  const queueCountElement = document.getElementById("queue-count")
  const lastActivityElement = document.getElementById("last-activity")

  if (queueCountElement) {
    queueCountElement.textContent = `${tweetQueue.length} pendientes`
  }

  if (lastActivityElement) {
    lastActivityElement.textContent = "Hace " + Math.floor(Math.random() * 60) + " min"
  }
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
  if (currentSection === "logs") {
    // Auto-refresh logs every 30 seconds when viewing logs section
    refreshLogs("twitter")
    refreshLogs("telegram")
  }

  // Update dashboard stats
  updateDashboardStats()
}, 30000)
