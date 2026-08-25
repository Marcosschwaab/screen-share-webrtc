const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);

// Configuração do Socket.IO com CORS para desenvolvimento
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Serve os arquivos estáticos do client
app.use(express.static(path.join(__dirname, '..', 'client')));

  // Armazena o estado das salas: { roomId: { broadcasterId: string, viewers: Map<string, { name: string }>, isStreaming: boolean, chatMessages: Array<{ senderId, senderName, text, timestamp }> } }
const rooms = new Map();

// Retorna o roomId associado a um socket
function getRoomId(socketId) {
  for (const [roomId, room] of rooms) {
    if (room.broadcasterId === socketId || room.viewers.has(socketId)) {
      return roomId;
    }
  }
  return null;
}

io.on('connection', (socket) => {
  console.log(`[WS] Conectado: ${socket.id}`);

  // --- Transmissor: cria uma nova sala ---
  socket.on('create-room', () => {
    const roomId = socket.id.substring(0, 8); // ID curto baseado no socket
    rooms.set(roomId, {
      broadcasterId: socket.id,
      viewers: new Map(),
      isStreaming: false,
      chatMessages: []
    });
    socket.join(roomId);
    socket.emit('room-created', { roomId });
    console.log(`[WS] Sala criada: ${roomId} por ${socket.id}`);
  });

  // --- Espectador: entra em uma sala existente ---
  socket.on('join-room', ({ roomId, viewerName }) => {
    console.log(`[WS] join-room recebido: roomId=${roomId} de ${socket.id} (nome: ${viewerName})`);
    
    const room = rooms.get(roomId);

    if (!room) {
      console.log(`[WS] Sala ${roomId} não encontrada`);
      socket.emit('error', { message: 'Sala não encontrada' });
      return;
    }

    if (room.broadcasterId === socket.id) {
      socket.emit('error', { message: 'Você já é o transmissor desta sala' });
      return;
    }

    if (!viewerName || !viewerName.trim()) {
      socket.emit('error', { message: 'Nome é obrigatório' });
      return;
    }

    room.viewers.set(socket.id, { name: viewerName.trim() });
    socket.join(roomId);
    socket.emit('room-joined', { roomId });

    // Envia histórico de chat para o novo espectador
    socket.emit('chat-history', { messages: room.chatMessages || [] });

    // Notifica o transmissor que um novo espectador entrou
    io.to(room.broadcasterId).emit('viewer-joined', { viewerId: socket.id, viewerName: viewerName.trim() });

    // Se já houver transmissão em andamento, notifica o espectador e solicita offer ao transmissor
    if (room.isStreaming) {
      socket.emit('stream-already-active');
      // Notifica o transmissor para criar peer connection com o novo espectador
      io.to(room.broadcasterId).emit('viewer-joined-during-stream', { viewerId: socket.id, viewerName: viewerName.trim() });
    }

    console.log(`[WS] Espectador ${socket.id} (${viewerName}) entrou na sala ${roomId} (total: ${room.viewers.size})`);
  });

  // --- Transmissor: inicia a transmissão ---
  socket.on('start-stream', () => {
    const roomId = getRoomId(socket.id);
    if (!roomId) {
      console.log(`[WS] start-stream: sala não encontrada para ${socket.id}`);
      return;
    }

    const room = rooms.get(roomId);
    room.isStreaming = true;

    console.log(`[WS] Transmissão iniciada na sala ${roomId}, espectadores: ${room.viewers.size}`);
    room.viewers.forEach((data, vId) => console.log(`  - Viewer: ${vId} (${data.name})`));

    // Notifica todos os espectadores que a transmissão começou
    socket.to(roomId).emit('stream-started');
  });

  // --- Transmissor: encerra a transmissão ---
  socket.on('stop-stream', () => {
    const roomId = getRoomId(socket.id);
    if (!roomId) return;

    const room = rooms.get(roomId);
    room.isStreaming = false;

    // Notifica todos os espectadores que a transmissão encerrou
    socket.to(roomId).emit('stream-ended');
    console.log(`[WS] Transmissão encerrada na sala ${roomId}`);
  });

  // --- Transmissor: remove espectador da sala ---
  socket.on('kick-viewer', ({ viewerId }) => {
    const roomId = getRoomId(socket.id);
    if (!roomId) return;

    const room = rooms.get(roomId);
    if (!room.viewers.has(viewerId)) return;

    room.viewers.delete(viewerId);
    io.to(viewerId).emit('kicked');
    io.sockets.sockets.get(viewerId)?.leave(roomId);
    socket.emit('viewer-left', { viewerId });
    console.log(`[WS] Espectador ${viewerId} removido da sala ${roomId}`);
  });

  // --- WebRTC Signaling: Offer (transmissor -> espectador) ---
  socket.on('send-offer', ({ targetViewerId, offer }) => {
    io.to(targetViewerId).emit('receive-offer', {
      broadcasterId: socket.id,
      offer
    });
  });

  // --- WebRTC Signaling: Answer (espectador -> transmissor) ---
  socket.on('send-answer', ({ targetBroadcasterId, answer }) => {
    io.to(targetBroadcasterId).emit('receive-answer', {
      viewerId: socket.id,
      answer
    });
  });

  // --- WebRTC Signaling: ICE Candidate (bidirecional) ---
  socket.on('send-ice-candidate', ({ targetId, candidate }) => {
    io.to(targetId).emit('receive-ice-candidate', {
      senderId: socket.id,
      candidate
    });
  });

  // --- Chat: enviar mensagem para a sala ---
  socket.on('send-chat-message', ({ message }) => {
    const roomId = getRoomId(socket.id);
    if (!roomId) return;

    const room = rooms.get(roomId);
    const isBroadcaster = room.broadcasterId === socket.id;
    const senderName = isBroadcaster ? 'Transmissor' : room.viewers.get(socket.id)?.name || 'Desconhecido';

    const chatMessage = {
      senderId: socket.id,
      senderName,
      text: message.trim(),
      timestamp: Date.now()
    };

    room.chatMessages.push(chatMessage);
    io.to(roomId).emit('chat-message', chatMessage);
    console.log(`[Chat] ${senderName} (${roomId}): ${message.trim()}`);
  });

  // --- Webcam: transmissor ativa/desativa webcam ---
  socket.on('webcam-toggle', ({ enabled }) => {
    const roomId = getRoomId(socket.id);
    if (!roomId) return;

    socket.to(roomId).emit('webcam-toggled', { enabled });
    console.log(`[Webcam] Transmissor ${enabled ? 'ativou' : 'desativou'} webcam na sala ${roomId}`);
  });

  // --- Desconexão ---
  socket.on('disconnect', () => {
    console.log(`[WS] Desconectado: ${socket.id}`);

    const roomId = getRoomId(socket.id);
    if (!roomId) return;

    const room = rooms.get(roomId);

    // Se o transmissor saiu, notifica todos os espectadores e limpa a sala
    if (room.broadcasterId === socket.id) {
      socket.to(roomId).emit('broadcaster-left');
      rooms.delete(roomId);
      console.log(`[WS] Sala ${roomId} removida (transmissor saiu)`);
      return;
    }

    // Se um espectador saiu, remove da lista e notifica o transmissor
    const viewerData = room.viewers.get(socket.id);
    room.viewers.delete(socket.id);
    io.to(room.broadcasterId).emit('viewer-left', { viewerId: socket.id, viewerName: viewerData?.name || 'Desconhecido' });
    console.log(`[WS] Espectador ${socket.id} (${viewerData?.name || 'Desconhecido'}) saiu da sala ${roomId}`);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`\n========================================`);
  console.log(`  Servidor rodando em http://localhost:${PORT}`);
  console.log(`  Transmissor: http://localhost:${PORT}/broadcaster.html`);
  console.log(`  Espectador:  http://localhost:${PORT}/viewer.html`);
  console.log(`========================================\n`);
});
