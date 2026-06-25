# NexusMeet - Secure Conferencing & Collaboration

## 🔗 Live Demo
Visit the live, production-deployed backend API & WebSocket server here:
👉 **[NexusMeet Live API](https://codealpha-videochat.onrender.com)**

NexusMeet is a production-grade web conferencing application featuring JWT security, simulated WebRTC video streams, interactive camera/microphone toggles, screen share simulations, a collaborative real-time whiteboard canvas, encrypted chat messaging, base64 file sharing, and a meeting summary transcript downloader.

## 🚀 Key Features
* **Meeting Summary Transcript Downloader**: Tap the record disc icon during call sessions to activate a live recording timer. Tapping stop automatically compiles meeting details (participant roster, duration, chat transcript) and triggers a browser download for `meeting_summary.txt`.
* **Collaborative Whiteboard Canvas**: Canvas board that lets meeting members paint together with customizable colors and brush weights, synchronized in real-time over WebSockets.
* **Encrypted Chat & Attachments**: Live chat console featuring simulated end-to-end encryption hashes for text messages and base64 file sharing widgets.
* **Conferencing Dashboard**: Authenticate users, create new rooms, or join meetings with 6-character room codes.
* **Media Stream Toggles**: Control mic mute states, turn webcams on/off, or toggle screen share stream projections.

## 🛠️ Tech Stack
* **Frontend**: React.js, Vite Builder, Socket.io-client, Axios, HTML5 Canvas API, Lucide React.
* **Backend**: Node.js, Express.js, Socket.io WebSockets.
* **Database**: MongoDB Atlas Cloud, Mongoose.
* **Security**: JWT authorization tokens, bcrypt.

## 📁 API & Socket Architecture

### REST Endpoints
* `POST /api/auth/register` - Create user.
* `POST /api/auth/login` - Authenticate user and fetch token.

### WebSocket Events
* `joinRoom` / `leaveRoom` - Join/leave workspace room.
* `draw` - Emit canvas coordinates (x, y) to sync whiteboard paint strokes.
* `clearCanvas` - Wipe drawing canvas on all room screens.
* `chat-message` - Secure chat broadcasting.

## ⚡ Quick Start

### 1. Start Backend Server
```bash
cd backend
npm install
# Configure env parameters in .env
node server.js
```

### 2. Start Frontend Dev Server
```bash
cd frontend
npm install
npm run dev
```
Visit `http://localhost:5175` to start conferencing!
