/**
 * broadcaster.js - Lado do Transmissor
 */

const state = {
  socket: null,
  roomId: null,
  localStream: null,
  webcamStream: null,
  peerConnections: new Map(),
  viewers: new Map(),
  isStreaming: false,
  isPreviewVisible: true,
  isWebcamEnabled: false
};

const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

const screens = {
  createRoom: document.getElementById('create-room-screen'),
  room: document.getElementById('room-screen'),
  ended: document.getElementById('ended-screen')
};

const elements = {
  btnCreateRoom: document.getElementById('btn-create-room'),
  btnCopyCode: document.getElementById('btn-copy-code'),
  btnStartStream: document.getElementById('btn-start-stream'),
  btnStopStream: document.getElementById('btn-stop-stream'),
  btnNewRoom: document.getElementById('btn-new-room'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  themeIcon: document.getElementById('theme-icon'),
  btnTogglePreview: document.getElementById('btn-toggle-preview'),
  previewEyeIcon: document.getElementById('preview-eye-icon'),
  btnToggleWebcam: document.getElementById('btn-toggle-webcam'),
  webcamIcon: document.getElementById('webcam-icon'),
  roomCode: document.getElementById('room-code'),
  roomCard: document.getElementById('room-card'),
  connectionStatus: document.getElementById('connection-status'),
  viewerCount: document.getElementById('viewer-count'),
  viewersPanel: document.getElementById('viewers-panel'),
  viewersList: document.getElementById('viewers-list'),
  noViewersMsg: document.getElementById('no-viewers-msg'),
  previewContainer: document.getElementById('preview-container'),
  previewVideo: document.getElementById('preview-video'),
  webcamPreview: document.getElementById('webcam-preview'),
  webcamPreviewVideo: document.getElementById('webcam-preview-video'),
  chatSidebar: document.getElementById('chat-sidebar'),
  chatMessages: document.getElementById('chat-messages'),
  chatInput: document.getElementById('chat-input'),
  btnSendChat: document.getElementById('btn-send-chat')
};

function showScreen(screenName) {
  Object.values(screens).forEach(s => s.classList.add('hidden'));
  screens[screenName].classList.remove('hidden');
}

function setStatus(status, text) {
  elements.connectionStatus.className = `status status-${status}`;
  elements.connectionStatus.textContent = text;
}

function initTheme() {
  const savedTheme = localStorage.getItem('theme') || 'dark';
  if (savedTheme === 'light') {
    document.documentElement.classList.add('light-theme');
    updateThemeIcon(true);
  }
}

function toggleTheme() {
  const isLight = document.documentElement.classList.toggle('light-theme');
  localStorage.setItem('theme', isLight ? 'light' : 'dark');
  updateThemeIcon(isLight);
}

function updateThemeIcon(isLight) {
  if (isLight) {
    elements.themeIcon.innerHTML = '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
  } else {
    elements.themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  }
}

function togglePreview() {
  state.isPreviewVisible = !state.isPreviewVisible;

  if (state.isPreviewVisible) {
    elements.previewContainer.classList.remove('hidden-video');
    elements.btnTogglePreview.title = 'Ocultar pré-visualização';
    elements.previewEyeIcon.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
    if (state.localStream) {
      elements.previewVideo.srcObject = state.localStream;
    }
  } else {
    elements.previewContainer.classList.add('hidden-video');
    elements.btnTogglePreview.title = 'Mostrar pré-visualização';
    elements.previewEyeIcon.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
    elements.previewVideo.srcObject = null;
  }
}

async function toggleWebcam() {
  if (!state.isStreaming) {
    alert('Inicie o compartilhamento de tela primeiro.');
    return;
  }

  if (state.isWebcamEnabled) {
    disableWebcam();
  } else {
    await enableWebcam();
  }
}

async function enableWebcam() {
  try {
    state.webcamStream = await navigator.mediaDevices.getUserMedia({
      video: { width: 320, height: 240, facingMode: 'user' },
      audio: true
    });

    state.isWebcamEnabled = true;
    elements.webcamPreviewVideo.srcObject = state.webcamStream;
    elements.webcamPreview.classList.remove('hidden');
    elements.webcamPreview.style.left = '16px';
    elements.webcamPreview.style.top = '16px';
    elements.webcamPreview.style.width = '120px';
    elements.webcamPreview.style.height = '90px';
    makeDraggable(elements.webcamPreview);
    makeResizable(elements.webcamPreview);
    elements.btnToggleWebcam.classList.add('active');
    elements.btnToggleWebcam.title = 'Desativar webcam';
    elements.webcamIcon.innerHTML = '<path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10"/><line x1="1" y1="1" x2="23" y2="23"/>';

    for (const [viewerId, pc] of state.peerConnections) {
      const webcamTrack = state.webcamStream.getTracks()[0];
      if (webcamTrack) {
        pc.addTrack(webcamTrack);
      }
      const audioTrack = state.webcamStream.getAudioTracks()[0];
      if (audioTrack) {
        pc.addTrack(audioTrack);
      }

      const newOffer = await pc.createOffer();
      await pc.setLocalDescription(newOffer);
      await waitForIceGathering(pc);

      state.socket.emit('send-offer', {
        targetViewerId: viewerId,
        offer: pc.localDescription
      });

      console.log(`[Webcam] Renegociação enviada para ${viewerId}`);
    }

    console.log('[Webcam] Ativada');
    state.socket.emit('webcam-toggle', { enabled: true });
  } catch (err) {
    console.error('[Webcam] Erro ao ativar:', err);
    if (err.name === 'NotAllowedError') {
      alert('Permissão de câmera negada.');
    } else {
      alert('Erro ao acessar a webcam.');
    }
  }
}

async function disableWebcam() {
  if (state.webcamStream) {
    state.webcamStream.getTracks().forEach(track => track.stop());
    state.webcamStream = null;
  }

  state.isWebcamEnabled = false;
  elements.webcamPreviewVideo.srcObject = null;
  elements.webcamPreview.classList.add('hidden');
  elements.webcamPreview.style.width = '120px';
  elements.webcamPreview.style.height = '90px';
  elements.btnToggleWebcam.classList.remove('active');
  elements.btnToggleWebcam.title = 'Ativar webcam';
  elements.webcamIcon.innerHTML = '<path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>';

  for (const [viewerId, pc] of state.peerConnections) {
    const senders = pc.getSenders();
    for (const sender of senders) {
      if (sender.track && (sender.track.kind === 'video' || sender.track.kind === 'audio') && state.localStream && !state.localStream.getTracks().includes(sender.track)) {
        pc.removeTrack(sender);
      }
    }

    const newOffer = await pc.createOffer();
    await pc.setLocalDescription(newOffer);
    await waitForIceGathering(pc);

    state.socket.emit('send-offer', {
      targetViewerId: viewerId,
      offer: pc.localDescription
    });

    console.log(`[Webcam] Renegociação (remoção) enviada para ${viewerId}`);
  }

  console.log('[Webcam] Desativada');
  state.socket.emit('webcam-toggle', { enabled: false });
}

function makeResizable(element) {
  const handle = element.querySelector('.webcam-resize-handle');
  if (!handle) return;

  let isResizing = false;
  let startX, startY, startWidth, startHeight;

  const onMouseDown = (e) => {
    isResizing = true;
    startX = e.clientX || e.touches[0].clientX;
    startY = e.clientY || e.touches[0].clientY;
    const rect = element.getBoundingClientRect();
    startWidth = rect.width;
    startHeight = rect.height;
    element.style.transition = 'none';
    e.preventDefault();
    e.stopPropagation();
  };

  const onMouseMove = (e) => {
    if (!isResizing) return;
    const clientX = e.clientX || e.touches[0].clientX;
    const clientY = e.clientY || e.touches[0].clientY;
    const deltaX = clientX - startX;
    const deltaY = clientY - startY;
    const newWidth = Math.max(80, startWidth + deltaX);
    const newHeight = Math.max(60, startHeight + deltaY);
    element.style.width = `${newWidth}px`;
    element.style.height = `${newHeight}px`;
  };

  const onMouseUp = () => {
    isResizing = false;
  };

  handle.addEventListener('mousedown', onMouseDown);
  handle.addEventListener('touchstart', onMouseDown, { passive: false });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('touchmove', onMouseMove, { passive: false });
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('touchend', onMouseUp);
}

function makeDraggable(element) {
  let isDragging = false;
  let startX, startY, startLeft, startTop;

  const onMouseDown = (e) => {
    isDragging = true;
    const rect = element.getBoundingClientRect();
    startX = e.clientX || e.touches[0].clientX;
    startY = e.clientY || e.touches[0].clientY;
    startLeft = rect.left;
    startTop = rect.top;
    element.style.transition = 'none';
    e.preventDefault();
  };

  const onMouseMove = (e) => {
    if (!isDragging) return;
    const clientX = e.clientX || e.touches[0].clientX;
    const clientY = e.clientY || e.touches[0].clientY;
    const deltaX = clientX - startX;
    const deltaY = clientY - startY;
    element.style.left = `${startLeft + deltaX}px`;
    element.style.top = `${startTop + deltaY}px`;
    element.style.right = 'auto';
    element.style.bottom = 'auto';
  };

  const onMouseUp = () => {
    isDragging = false;
  };

  element.addEventListener('mousedown', onMouseDown);
  element.addEventListener('touchstart', onMouseDown, { passive: false });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('touchmove', onMouseMove, { passive: false });
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('touchend', onMouseUp);
}

function renderViewers() {
  const count = state.viewers.size;
  elements.viewerCount.textContent = count;

  if (count === 0) {
    elements.noViewersMsg.classList.remove('hidden');
    elements.viewersList.innerHTML = '';
    return;
  }

  elements.noViewersMsg.classList.add('hidden');
  elements.viewersList.innerHTML = '';

  state.viewers.forEach((viewerName, viewerId) => {
    const li = document.createElement('li');
    li.className = 'viewer-item';
    li.dataset.viewerId = viewerId;

    const info = document.createElement('div');
    info.className = 'viewer-info';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'viewer-name';
    nameSpan.textContent = viewerName;

    const statusSpan = document.createElement('span');
    const pc = state.peerConnections.get(viewerId);
    statusSpan.className = `viewer-status viewer-${pc ? 'connected' : 'waiting'}`;
    statusSpan.textContent = pc ? 'Conectado' : 'Aguardando';

    info.appendChild(nameSpan);
    info.appendChild(statusSpan);

    const btnRemove = document.createElement('button');
    btnRemove.className = 'btn btn-small btn-remove';
    btnRemove.textContent = 'Remover';
    btnRemove.addEventListener('click', () => kickViewer(viewerId));

    li.appendChild(info);
    li.appendChild(btnRemove);
    elements.viewersList.appendChild(li);
  });
}

function addViewer(viewerId, viewerName) {
  state.viewers.set(viewerId, viewerName);
  renderViewers();
}

function removeViewer(viewerId) {
  state.viewers.delete(viewerId);
  removePeerConnection(viewerId);
  renderViewers();
}

async function kickViewer(viewerId) {
  const viewerName = state.viewers.get(viewerId) || viewerId.substring(0, 8);
  if (!confirm(`Remover espectador ${viewerName} da sala?`)) return;

  removePeerConnection(viewerId);
  state.viewers.delete(viewerId);
  renderViewers();

  state.socket.emit('kick-viewer', { viewerId });
  console.log(`[WS] Espectador removido: ${viewerId}`);
}

function connectWebSocket() {
  state.socket = io();

  state.socket.on('connect', () => {
    console.log('[WS] Conectado ao servidor');
    setStatus('connected', 'Conectado');
  });

  state.socket.on('disconnect', () => {
    console.log('[WS] Desconectado do servidor');
    setStatus('disconnected', 'Desconectado');
    stopStreaming();
  });

  state.socket.on('viewer-joined', async ({ viewerId, viewerName }) => {
    console.log(`[WS] Espectador entrou: ${viewerId} (${viewerName})`);
    addViewer(viewerId, viewerName);

    if (state.isStreaming && state.localStream) {
      await createPeerConnection(viewerId);
      renderViewers();
    }
  });

  state.socket.on('viewer-joined-during-stream', async ({ viewerId, viewerName }) => {
    console.log(`[WS] Espectador entrou durante stream ativa: ${viewerId} (${viewerName})`);
    addViewer(viewerId, viewerName);

    if (state.localStream) {
      await createPeerConnection(viewerId);
      renderViewers();
    }
  });

  state.socket.on('viewer-left', ({ viewerId, viewerName }) => {
    console.log(`[WS] Espectador saiu: ${viewerId} (${viewerName})`);
    removeViewer(viewerId);
  });

  state.socket.on('receive-answer', async ({ viewerId, answer }) => {
    console.log(`[WS] Answer recebida de: ${viewerId}`);
    const pc = state.peerConnections.get(viewerId);
    if (pc) {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        renderViewers();
      } catch (err) {
        console.error(`[WebRTC] Erro ao definir remoteDescription:`, err);
      }
    }
  });

  state.socket.on('receive-ice-candidate', ({ senderId, candidate }) => {
    const pc = state.peerConnections.get(senderId);
    if (pc && candidate) {
      pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(err => {
        console.error(`[WebRTC] Erro ao adicionar ICE candidate:`, err);
      });
    }
  });

  state.socket.on('chat-message', (message) => {
    renderChatMessage(message);
  });
}

function renderChatMessage(message) {
  const div = document.createElement('div');
  div.className = 'chat-message';
  
  const isOwn = message.senderId === state.socket.id;
  if (isOwn) {
    div.classList.add('chat-message-own');
  }

  const header = document.createElement('div');
  header.className = 'chat-message-header';
  
  const name = document.createElement('span');
  name.className = 'chat-message-sender';
  name.textContent = message.senderName;
  
  const time = document.createElement('span');
  time.className = 'chat-message-time';
  const date = new Date(message.timestamp);
  time.textContent = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  
  header.appendChild(name);
  header.appendChild(time);
  
  const text = document.createElement('div');
  text.className = 'chat-message-text';
  text.textContent = message.text;
  
  div.appendChild(header);
  div.appendChild(text);
  elements.chatMessages.appendChild(div);
  elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

function sendChatMessage() {
  const message = elements.chatInput.value.trim();
  if (!message) return;

  state.socket.emit('send-chat-message', { message });
  elements.chatInput.value = '';
}

async function createRoom() {
  state.socket.emit('create-room');

  state.socket.once('room-created', ({ roomId }) => {
    state.roomId = roomId;
    elements.roomCode.textContent = roomId;
    elements.roomCard.classList.remove('hidden');
    elements.viewersPanel.classList.remove('hidden');
    elements.chatSidebar.classList.remove('hidden');
    elements.btnStartStream.classList.remove('hidden');
    showScreen('room');
    setStatus('connected', 'Aguardando espectadores');
    renderViewers();
    console.log(`[Sala] Criada: ${roomId}`);
  });
}

async function startScreenCapture() {
  try {
    state.localStream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        cursor: 'always',
        displaySurface: 'monitor'
      },
      audio: true
    });

    elements.previewVideo.srcObject = state.localStream;
    elements.previewContainer.classList.remove('hidden');

    state.localStream.getVideoTracks()[0].addEventListener('ended', () => {
      console.log('[Tela] Compartilhamento encerrado pelo navegador');
      stopStreaming();
    });

    state.socket.emit('start-stream');
    state.isStreaming = true;

    elements.btnStartStream.classList.add('hidden');
    elements.btnStopStream.classList.remove('hidden');
    setStatus('streaming', 'Transmitindo');

    for (const [viewerId] of state.viewers) {
      await createPeerConnection(viewerId);
    }

    renderViewers();
    console.log('[Tela] Captura iniciada com sucesso');
  } catch (err) {
    console.error('[Tela] Erro ao capturar tela:', err);

    if (err.name === 'NotAllowedError') {
      alert('Permissão negada. Você precisa permitir o compartilhamento de tela.');
    } else if (err.name === 'NotFoundError') {
      alert('Nenhum dispositivo de captura encontrado.');
    } else {
      alert(`Erro ao capturar tela: ${err.message}`);
    }
  }
}

function stopStreaming() {
  for (const [viewerId, pc] of state.peerConnections) {
    pc.close();
  }
  state.peerConnections.clear();

  if (state.localStream) {
    state.localStream.getTracks().forEach(track => track.stop());
    state.localStream = null;
  }

  if (state.webcamStream) {
    state.webcamStream.getTracks().forEach(track => track.stop());
    state.webcamStream = null;
  }

  state.isWebcamEnabled = false;
  elements.webcamPreview.srcObject = null;
  elements.webcamPreview.classList.add('hidden');
  elements.btnToggleWebcam.classList.remove('active');

  elements.previewVideo.srcObject = null;
  elements.previewContainer.classList.add('hidden');
  elements.btnStartStream.classList.remove('hidden');
  elements.btnStopStream.classList.add('hidden');

  state.isStreaming = false;

  if (state.roomId) {
    state.socket.emit('stop-stream');
    setStatus('connected', 'Aguardando transmissão');
  }

  renderViewers();
  console.log('[Tela] Transmissão encerrada');
}

async function createPeerConnection(viewerId) {
  console.log(`[WebRTC] Criando peer connection para ${viewerId}`);

  if (state.peerConnections.has(viewerId)) {
    removePeerConnection(viewerId);
  }

  const pc = new RTCPeerConnection(rtcConfig);

  state.localStream.getTracks().forEach(track => {
    pc.addTrack(track);
  });

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      state.socket.emit('send-ice-candidate', {
        targetId: viewerId,
        candidate: event.candidate
      });
    }
  };

  pc.onconnectionstatechange = () => {
    console.log(`[WebRTC] Estado da conexão com ${viewerId}: ${pc.connectionState}`);

    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
      console.warn(`[WebRTC] Conexão com ${viewerId} perdida`);
      removePeerConnection(viewerId);
      renderViewers();
    }
  };

  pc.oniceconnectionstatechange = () => {
    console.log(`[WebRTC] ICE state com ${viewerId}: ${pc.iceConnectionState}`);
  };

  state.peerConnections.set(viewerId, pc);

  try {
    const offer = await pc.createOffer({
      offerToReceiveAudio: false,
      offerToReceiveVideo: false
    });

    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc);

    state.socket.emit('send-offer', {
      targetViewerId: viewerId,
      offer: pc.localDescription
    });

    console.log(`[WebRTC] Offer enviada para ${viewerId}`);
  } catch (err) {
    console.error(`[WebRTC] Erro ao criar offer para ${viewerId}:`, err);
    removePeerConnection(viewerId);
    renderViewers();
  }
}

function waitForIceGathering(pc) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }

    const checkState = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', checkState);
        resolve();
      }
    };

    pc.addEventListener('icegatheringstatechange', checkState);

    setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', checkState);
      resolve();
    }, 5000);
  });
}

function removePeerConnection(viewerId) {
  const pc = state.peerConnections.get(viewerId);
  if (pc) {
    pc.close();
    state.peerConnections.delete(viewerId);
    console.log(`[WebRTC] Conexão removida: ${viewerId}`);
  }
}

elements.btnCreateRoom.addEventListener('click', createRoom);

elements.btnCopyCode.addEventListener('click', () => {
  navigator.clipboard.writeText(state.roomId).then(() => {
    elements.btnCopyCode.textContent = 'Copiado!';
    setTimeout(() => {
      elements.btnCopyCode.textContent = 'Copiar';
    }, 2000);
  }).catch(() => {
    const textarea = document.createElement('textarea');
    textarea.value = state.roomId;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    elements.btnCopyCode.textContent = 'Copiado!';
    setTimeout(() => {
      elements.btnCopyCode.textContent = 'Copiar';
    }, 2000);
  });
});

elements.btnStartStream.addEventListener('click', startScreenCapture);

elements.btnStopStream.addEventListener('click', () => {
  if (confirm('Encerrar o compartilhamento de tela?')) {
    stopStreaming();
  }
});

elements.btnNewRoom.addEventListener('click', () => {
  state.roomId = null;
  state.viewers.clear();
  state.peerConnections.clear();
  showScreen('createRoom');
  setStatus('connected', 'Conectado');
});

elements.btnSendChat.addEventListener('click', sendChatMessage);

elements.chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    sendChatMessage();
  }
});

elements.btnThemeToggle.addEventListener('click', toggleTheme);

elements.btnTogglePreview.addEventListener('click', togglePreview);

elements.btnToggleWebcam.addEventListener('click', toggleWebcam);

initTheme();
connectWebSocket();
showScreen('createRoom');
setStatus('connected', 'Conectado');
