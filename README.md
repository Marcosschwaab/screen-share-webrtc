# ScreenBOT

Aplicação de compartilhamento de tela em tempo real usando **WebRTC** e **WebSocket (Socket.IO)**. Permite que um transmissor compartilhe sua tela com múltiplos espectadores simultaneamente através de salas com código de acesso.

## Funcionalidades

### Transmissor
- Criação de sala com código único de 8 caracteres
- Captura de tela com áudio via `getDisplayMedia()`
- Pré-visualização do conteúdo compartilhado
- Gerenciamento de espectadores em tempo real (lista com status)
- Remoção individual de espectadores da sala
- Botão de copiar código da sala

### Espectador
- Entrada em sala via código
- Visualização do stream em tempo real
- Controles de visualização:
  - **Tamanho padrão** - reseta para 480px
  - **Maximizar** - expande para quase toda a viewport (toggle)
  - **Tela cheia** - Fullscreen API
  - **Redimensionamento manual** - arraste pelo canto inferior direito
- Suporte a touch para redimensionamento em dispositivos móveis
- Notificação quando removido pelo transmissor

## Arquitetura

```
┌─────────────────────────────────────────────────────┐
│                    Servidor (Node.js)                │
│  Express + Socket.IO (WebSocket Signaling)           │
│                                                      │
│  ┌──────────┐    ┌──────────┐    ┌──────────────┐   │
│  │ Salas    │◄──►│ Signaling│◄──►│ Gerenciamento│   │
│  │ (Map)    │    │ WebRTC   │    │ de Espectadores│   │
│  └──────────┘    └──────────┘    └──────────────┘   │
└────────┬───────────────────────────────┬────────────┘
         │ WebSocket                     │ WebSocket
         ▼                               ▼
┌────────────────────┐        ┌──────────────────────┐
│  Transmissor       │        │  Espectador(es)      │
│  (broadcaster)     │        │  (viewer)            │
│                    │        │                      │
│  • getDisplayMedia │        │  • RTCPeerConnection │
│  • PeerConnection  │◄──────►│  • Recebe stream     │
│  • 1:1 por viewer  │ WebRTC │  • Controles de view │
└────────────────────┘        └──────────────────────┘
```

### Fluxo de conexão

1. **Transmissor** cria uma sala → servidor gera código baseado no socket ID
2. **Espectador** entra com o código → servidor notifica o transmissor
3. **Transmissor** inicia captura de tela → cria `RTCPeerConnection` por espectador
4. **Signaling WebRTC** via WebSocket:
   - Transmissor envia `offer` → Espectador recebe
   - Espectador envia `answer` → Transmissor recebe
   - ICE candidates trocados bidirecionalmente
5. Stream de vídeo estabelecido diretamente (P2P via WebRTC)

## Estrutura do Projeto

```
screen-share-webrtc/
├── client/
│   ├── broadcaster.html      # Interface do transmissor
│   ├── broadcaster.js        # Lógica do transmissor
│   ├── viewer.html           # Interface do espectador
│   ├── viewer.js             # Lógica do espectador
│   └── styles.css            # Estilos globais
├── server/
│   ├── server.js             # Servidor Express + Socket.IO
│   └── package.json          # Dependências
└── README.md
```

## Tecnologias

| Camada        | Tecnologia                          |
|---------------|-------------------------------------|
| Backend       | Node.js, Express, Socket.IO         |
| Frontend      | HTML5, CSS3, JavaScript (vanilla)   |
| Streaming     | WebRTC (RTCPeerConnection)          |
| Captura       | Screen Capture API (getDisplayMedia)|
| STUN          | Google STUN servers                 |

## Pré-requisitos

- Node.js >= 18
- Navegador moderno com suporte a WebRTC (Chrome, Firefox, Edge, Safari)

## Instalação e Execução

```bash
# Acesse a pasta do servidor
cd screen-share-webrtc/server

# Instale as dependências
npm install

# Inicie o servidor
npm start

# Ou em modo desenvolvimento (auto-reload)
npm run dev
```

O servidor será iniciado em `http://localhost:3000`.

## Acessando a Aplicação

| Página        | URL                                          |
|---------------|----------------------------------------------|
| Transmissor   | http://localhost:3000/broadcaster.html       |
| Espectador    | http://localhost:3000/viewer.html            |

### Passo a passo

1. Abra `broadcaster.html` e clique em **Criar Sala**
2. Copie o código da sala gerado
3. Abra `viewer.html` em outra aba/navegador e insira o código
4. No transmissor, clique em **Iniciar Compartilhamento** e selecione a tela
5. O espectador verá o stream automaticamente

## Eventos WebSocket

### Cliente → Servidor

| Evento              | Origem       | Descrição                              |
|---------------------|--------------|----------------------------------------|
| `create-room`       | Transmissor  | Cria uma nova sala                     |
| `join-room`         | Espectador   | Entra em uma sala existente            |
| `start-stream`      | Transmissor  | Inicia a transmissão                   |
| `stop-stream`       | Transmissor  | Encerra a transmissão                  |
| `send-offer`        | Transmissor  | Envia offer WebRTC para espectador     |
| `send-answer`       | Espectador   | Envia answer WebRTC para transmissor   |
| `send-ice-candidate`| Ambos        | Envia ICE candidate                    |
| `kick-viewer`       | Transmissor  | Remove espectador da sala              |

### Servidor → Cliente

| Evento                      | Destino      | Descrição                              |
|-----------------------------|--------------|----------------------------------------|
| `room-created`              | Transmissor  | Confirmação de sala criada             |
| `room-joined`               | Espectador   | Confirmação de entrada na sala         |
| `viewer-joined`             | Transmissor  | Novo espectador entrou                 |
| `viewer-joined-during-stream`| Transmissor | Espectador entrou com stream ativo     |
| `viewer-left`               | Transmissor  | Espectador saiu da sala                |
| `stream-started`            | Espectador   | Transmissão iniciada                   |
| `stream-ended`              | Espectador   | Transmissão encerrada                  |
| `stream-already-active`     | Espectador   | Stream já ativo ao entrar              |
| `broadcaster-left`          | Espectador   | Transmissor desconectou                |
| `kicked`                    | Espectador   | Removido pelo transmissor              |
| `receive-offer`             | Espectador   | Recebe offer WebRTC                    |
| `receive-answer`            | Transmissor  | Recebe answer WebRTC                   |
| `receive-ice-candidate`     | Ambos        | Recebe ICE candidate                   |

## Notas

- Cada espectador tem sua própria `RTCPeerConnection` (modelo 1:N)
- ICE gathering usa timeout de 5s como fallback
- Servidores STUN do Google são usados para NAT traversal
- Para produção, considere adicionar servidores TURN para redes restritas
- O código da sala é derivado dos primeiros 8 caracteres do socket ID do transmissor
