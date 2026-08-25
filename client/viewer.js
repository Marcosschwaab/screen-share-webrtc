/**
 * viewer.js - Lado do Espectador
 */

const state = {
  socket: null,
  roomId: null,
  broadcasterId: null,
  peerConnection: null,
  remoteStream: null,
  webcamStream: null,
  isWatching: false,
  isMaximized: false,
  isResizing: false,
  resizeStartX: 0,
  resizeStartY: 0,
  resizeStartWidth: 0,
  resizeStartHeight: 0
};

const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

const screens = {
  join: document.getElementById('join-screen'),
  room: document.getElementById('room-screen'),
  error: document.getElementById('error-screen')
};

const elements = {
  viewerNameInput: document.getElementById('viewer-name-input'),
  roomCodeInput: document.getElementById('room-code-input'),
  btnJoinRoom: document.getElementById('btn-join-room'),
  btnLeave: document.getElementById('btn-leave'),
  btnBack: document.getElementById('btn-back'),
  btnExitStream: document.getElementById('btn-exit-stream'),
  btnFullscreen: document.getElementById('btn-fullscreen'),
  btnMaximize: document.getElementById('btn-maximize'),
  btnResetSize: document.getElementById('btn-reset-size'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  themeIcon: document.getElementById('theme-icon'),
  resizeHandle: document.getElementById('resize-handle'),
  roomCode: document.getElementById('room-code'),
  roomCodeBadge: document.getElementById('room-code-badge'),
  connectionStatus: document.getElementById('connection-status'),
  joinError: document.getElementById('join-error'),
  waitingMessage: document.getElementById('waiting-message'),
  streamContainer: document.getElementById('stream-container'),
  streamVideo: document.getElementById('stream-video'),
  webcamVideo: document.getElementById('webcam-video'),
  endedMessage: document.getElementById('ended-message'),
  chatSidebar: document.getElementById('chat-sidebar'),
  chatMessages: document.getElementById('chat-messages'),
  chatInput: document.getElementById('chat-input'),
  btnSendChat: document.getElementById('btn-send-chat')
};

const DEFAULT_CONTAINER_HEIGHT = 480;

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

function showWaiting() {
  elements.waitingMessage.classList.remove('hidden');
  elements.streamContainer.classList.add('hidden');
  elements.endedMessage.classList.add('hidden');
  elements.btnExitStream.classList.add('hidden');
  elements.roomCodeBadge.classList.remove('hidden');
}

function showStream() {
  elements.waitingMessage.classList.add('hidden');
  elements.streamContainer.classList.remove('hidden');
  elements.streamContainer.style.height = '';
  elements.streamContainer.style.maxHeight = '';
  elements.endedMessage.classList.add('hidden');
  elements.btnExitStream.classList.remove('hidden');
  elements.roomCodeBadge.classList.remove('hidden');
  state.isMaximized = false;
}

function showEnded() {
  elements.waitingMessage.classList.add('hidden');
  elements.streamContainer.classList.add('hidden');
  elements.endedMessage.classList.remove('hidden');
  elements.btnExitStream.classList.add('hidden');
  elements.roomCodeBadge.classList.remove('hidden');
}

function resetStreamSize() {
  elements.streamContainer.style.height = `${DEFAULT_CONTAINER_HEIGHT}px`;
  elements.streamContainer.style.maxHeight = '';
  elements.streamContainer.classList.remove('maximized');
  state.isMaximized = false;
}

function maximizeStream() {
  if (state.isMaximized) {
    resetStreamSize();
    return;
  }

  elements.streamContainer.style.height = 'calc(100vh - 140px)';
  elements.streamContainer.style.maxHeight = 'none';
  elements.streamContainer.classList.add('maximized');
  state.isMaximized = true;
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    elements.streamContainer.requestFullscreen().catch(err => {
      console.error(`Erro ao entrar em tela cheia: ${err.message}`);
    });
  } else {
    document.exitFullscreen();
  }
}

function initResize(e) {
  e.preventDefault();
  state.isResizing = true;
  state.resizeStartX = e.clientX || e.touches[0].clientX;
  state.resizeStartY = e.clientY || e.touches[0].clientY;
  const rect = elements.streamContainer.getBoundingClientRect();
  state.resizeStartWidth = rect.width;
  state.resizeStartHeight = rect.height;

  elements.streamContainer.classList.remove('maximized');
  state.isMaximized = false;

  document.addEventListener('mousemove', doResize);
  document.addEventListener('mouseup', stopResize);
  document.addEventListener('touchmove', doResize);
  document.addEventListener('touchend', stopResize);
}

function doResize(e) {
  if (!state.isResizing) return;

  const clientX = e.clientX || e.touches[0].clientX;
  const clientY = e.clientY || e.touches[0].clientY;

  const deltaX = clientX - state.resizeStartX;
  const deltaY = clientY - state.resizeStartY;

  const newWidth = Math.max(320, state.resizeStartWidth + deltaX);
  const newHeight = Math.max(200, state.resizeStartHeight + deltaY);

  elements.streamContainer.style.width = `${newWidth}px`;
  elements.streamContainer.style.height = `${newHeight}px`;
  elements.streamContainer.style.maxWidth = '100%';
}

function stopResize() {
  state.isResizing = false;
  document.removeEventListener('mousemove', doResize);
  document.removeEventListener('mouseup', stopResize);
  document.removeEventListener('touchmove', doResize);
  document.removeEventListener('touchend', stopResize);
}

function connectWebSocket() {
  state.socket = io();

  state.socket.on('connect', () => {
    console.log('[WS] Conectado ao servidor');
    if (state.roomId) {
      setStatus('connected', 'Conectado');
    }
  });

  state.socket.on('disconnect', () => {
    console.log('[WS] Desconectado do servidor');
    setStatus('disconnected', 'Desconectado');
    closePeerConnection();
  });

  state.socket.on('stream-started', () => {
    console.log('[WS] Transmissão iniciada');
    setStatus('watching', 'Conectando ao stream...');
  });

  state.socket.on('stream-ended', () => {
    console.log('[WS] Transmissão encerrada');
    closePeerConnection();
    state.isWatching = false;
    showEnded();
    setStatus('waiting', 'Transmissão encerrada');
  });

  state.socket.on('broadcaster-left', () => {
    console.log('[WS] Transmissor saiu da sala');
    closePeerConnection();
    state.isWatching = false;
    showScreen('error');
    setStatus('disconnected', 'Transmissor desconectado');
  });

  state.socket.on('kicked', () => {
    console.log('[WS] Você foi removido da sala');
    closePeerConnection();
    state.isWatching = false;
    showScreen('error');
    setStatus('disconnected', 'Você foi removido da sala');
  });

  state.socket.on('stream-already-active', () => {
    console.log('[WS] Transmissão já está ativa - aguardando offer...');
    setStatus('watching', 'Conectando ao stream...');
  });

  state.socket.on('receive-offer', async ({ broadcasterId, offer }) => {
    console.log(`[WS] Offer recebida de: ${broadcasterId}`);
    state.broadcasterId = broadcasterId;

    try {
      if (state.peerConnection && state.peerConnection.signalingState !== 'closed') {
        console.log('[WebRTC] Renegociação - atualizando offer existente');
        await state.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await state.peerConnection.createAnswer();
        await state.peerConnection.setLocalDescription(answer);
        await waitForIceGathering(state.peerConnection);
        state.socket.emit('send-answer', {
          targetBroadcasterId: state.broadcasterId,
          answer: state.peerConnection.localDescription
        });
        console.log('[WebRTC] Answer de renegociação enviada');
      } else {
        await handleOffer(offer);
      }
    } catch (err) {
      console.error('[WebRTC] Erro ao processar offer:', err);
      setStatus('disconnected', 'Erro na conexão');
    }
  });

  state.socket.on('receive-ice-candidate', async ({ senderId, candidate }) => {
    if (state.peerConnection && candidate) {
      try {
        await state.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('[WebRTC] Erro ao adicionar ICE candidate:', err);
      }
    }
  });

  state.socket.on('chat-message', (message) => {
    renderChatMessage(message);
  });

  state.socket.on('chat-history', ({ messages }) => {
    elements.chatMessages.innerHTML = '';
    messages.forEach(msg => renderChatMessage(msg));
  });

  state.socket.on('webcam-toggled', ({ enabled }) => {
    console.log(`[Webcam] Transmissor ${enabled ? 'ativou' : 'desativou'} webcam`);
    if (!enabled) {
      elements.webcamVideo.classList.add('hidden');
      if (state.webcamStream) {
        state.webcamStream.getTracks().forEach(t => t.stop());
        state.webcamStream = null;
      }
      const webcamVideoEl = elements.webcamVideo.querySelector('video');
      webcamVideoEl.srcObject = null;
    }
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

function joinRoom() {
  const viewerName = elements.viewerNameInput.value.trim();
  const roomId = elements.roomCodeInput.value.trim();

  if (!viewerName) {
    showJoinError('Insira seu nome');
    return;
  }

  if (!roomId) {
    showJoinError('Insira o código da sala');
    return;
  }

  hideJoinError();
  state.roomId = roomId;

  state.socket.emit('join-room', { roomId, viewerName });

  state.socket.once('room-joined', ({ roomId }) => {
    console.log(`[Sala] Entrou na sala: ${roomId}`);
    elements.roomCode.textContent = roomId;
    showScreen('room');
    showWaiting();
    elements.chatSidebar.classList.remove('hidden');
    setStatus('waiting', 'Aguardando transmissão');
  });

  state.socket.once('error', ({ message }) => {
    showJoinError(message);
    state.roomId = null;
  });
}

function showJoinError(message) {
  elements.joinError.textContent = message;
  elements.joinError.classList.remove('hidden');
}

function hideJoinError() {
  elements.joinError.classList.add('hidden');
}

async function handleOffer(offer) {
  closePeerConnection();

  state.peerConnection = new RTCPeerConnection(rtcConfig);

  state.peerConnection.ontrack = (event) => {
    console.log(`[WebRTC] Track recebido: ${event.track.kind}, id: ${event.track.id}`);

    if (event.track.kind === 'video') {
      if (!state.remoteStream) {
        state.remoteStream = new MediaStream();
        state.remoteStream.addTrack(event.track);
        elements.streamVideo.srcObject = state.remoteStream;
        showStream();
        state.isWatching = true;
        setStatus('watching', 'Assistindo');

        event.track.onended = () => {
          console.log(`[WebRTC] Track screen encerrado`);
        };
      } else {
        if (!state.webcamStream) {
          state.webcamStream = new MediaStream();
        }
        state.webcamStream.addTrack(event.track);
        const webcamVideoEl = elements.webcamVideo.querySelector('video');
        webcamVideoEl.srcObject = state.webcamStream;
        elements.webcamVideo.classList.remove('hidden');
        elements.webcamVideo.style.left = '16px';
        elements.webcamVideo.style.top = '16px';
        elements.webcamVideo.style.width = '120px';
        elements.webcamVideo.style.height = '90px';
        makeDraggable(elements.webcamVideo);
        makeResizable(elements.webcamVideo);
        console.log('[Webcam] Track de webcam recebido');

        event.track.onended = () => {
          console.log(`[WebRTC] Track webcam encerrado`);
          elements.webcamVideo.classList.add('hidden');
          if (state.webcamStream) {
            state.webcamStream.getTracks().forEach(t => t.stop());
            state.webcamStream = null;
          }
        };
      }
    } else if (event.track.kind === 'audio') {
      if (!state.remoteStream) {
        state.remoteStream = new MediaStream();
      }
      state.remoteStream.addTrack(event.track);
      elements.streamVideo.srcObject = state.remoteStream;
    }
  };

  state.peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      state.socket.emit('send-ice-candidate', {
        targetId: state.broadcasterId,
        candidate: event.candidate
      });
    }
  };

  state.peerConnection.onconnectionstatechange = () => {
    console.log(`[WebRTC] Estado da conexão: ${state.peerConnection.connectionState}`);

    if (state.peerConnection.connectionState === 'connected') {
      setStatus('watching', 'Assistindo');
    } else if (state.peerConnection.connectionState === 'disconnected') {
      setStatus('waiting', 'Reconectando...');
    } else if (state.peerConnection.connectionState === 'failed') {
      console.error('[WebRTC] Falha na conexão');
      setStatus('disconnected', 'Falha na conexão');
    }
  };

  state.peerConnection.oniceconnectionstatechange = () => {
    console.log(`[WebRTC] ICE state: ${state.peerConnection.iceConnectionState}`);
  };

  await state.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));

  const answer = await state.peerConnection.createAnswer();
  await state.peerConnection.setLocalDescription(answer);

  await waitForIceGathering(state.peerConnection);

  state.socket.emit('send-answer', {
    targetBroadcasterId: state.broadcasterId,
    answer: state.peerConnection.localDescription
  });

  console.log('[WebRTC] Answer enviada');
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

function closePeerConnection() {
  if (state.peerConnection) {
    state.peerConnection.close();
    state.peerConnection = null;
    console.log('[WebRTC] Conexão encerrada');
  }

  if (state.remoteStream) {
    state.remoteStream.getTracks().forEach(track => track.stop());
    state.remoteStream = null;
  }

  if (state.webcamStream) {
    state.webcamStream.getTracks().forEach(track => track.stop());
    state.webcamStream = null;
  }

  elements.streamVideo.srcObject = null;
  const webcamVideoEl = elements.webcamVideo.querySelector('video');
  webcamVideoEl.srcObject = null;
  elements.webcamVideo.classList.add('hidden');
  elements.webcamVideo.style.width = '120px';
  elements.webcamVideo.style.height = '90px';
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

elements.btnJoinRoom.addEventListener('click', joinRoom);

elements.roomCodeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    joinRoom();
  }
});

elements.btnLeave.addEventListener('click', () => {
  closePeerConnection();
  state.roomId = null;
  state.broadcasterId = null;
  state.isWatching = false;
  showScreen('join');
  setStatus('disconnected', 'Desconectado');
  elements.roomCodeInput.value = '';
  elements.viewerNameInput.value = '';
  elements.roomCodeBadge.classList.add('hidden');
});

elements.btnBack.addEventListener('click', () => {
  closePeerConnection();
  state.roomId = null;
  state.broadcasterId = null;
  state.isWatching = false;
  showScreen('join');
  setStatus('disconnected', 'Desconectado');
  elements.roomCodeInput.value = '';
  elements.viewerNameInput.value = '';
  elements.roomCodeBadge.classList.add('hidden');
});

elements.btnExitStream.addEventListener('click', () => {
  closePeerConnection();
  state.roomId = null;
  state.broadcasterId = null;
  state.isWatching = false;
  showScreen('join');
  setStatus('disconnected', 'Desconectado');
  elements.roomCodeInput.value = '';
  elements.viewerNameInput.value = '';
  elements.roomCodeBadge.classList.add('hidden');
});

elements.btnFullscreen.addEventListener('click', toggleFullscreen);
elements.btnMaximize.addEventListener('click', maximizeStream);
elements.btnResetSize.addEventListener('click', resetStreamSize);
elements.resizeHandle.addEventListener('mousedown', initResize);
elements.resizeHandle.addEventListener('touchstart', initResize);

elements.btnSendChat.addEventListener('click', sendChatMessage);

elements.chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    sendChatMessage();
  }
});

elements.btnThemeToggle.addEventListener('click', toggleTheme);

initTheme();
connectWebSocket();
showScreen('join');
setStatus('disconnected', 'Desconectado');
