const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// Database Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB Connected (Video Chat & Comm)'))
  .catch(err => console.error('Database connection error:', err));

// Routes
app.use('/api/auth', require('./routes/auth'));

// Socket.io Real-Time Signaling & Collaboration
io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  // Join video meeting room
  socket.on('join-room', ({ roomId, userId, userName }) => {
    socket.join(roomId);
    socket.to(roomId).emit('user-connected', { userId, socketId: socket.id, userName });
    console.log(`User ${userName} (${userId}) joined room ${roomId}`);

    socket.on('disconnect', () => {
      socket.to(roomId).emit('user-disconnected', { userId, socketId: socket.id });
      console.log(`User ${userName} disconnected from room ${roomId}`);
    });
  });

  // WebRTC Signaling relays
  socket.on('send-signal', ({ toSocketId, signalData, fromUserId, fromUserName }) => {
    io.to(toSocketId).emit('receive-signal', {
      signalData,
      fromSocketId: socket.id,
      fromUserId,
      fromUserName
    });
  });

  socket.on('return-signal', ({ toSocketId, signalData }) => {
    io.to(toSocketId).emit('returned-signal', {
      signalData,
      fromSocketId: socket.id
    });
  });

  // Collaborative Whiteboard drawing sync
  socket.on('whiteboard-draw', ({ roomId, drawData }) => {
    socket.to(roomId).emit('whiteboard-draw', drawData);
  });

  socket.on('whiteboard-clear', ({ roomId }) => {
    socket.to(roomId).emit('whiteboard-clear');
  });

  // Collaborative Text Chat & File Share links
  socket.on('chat-message', ({ roomId, message }) => {
    // Relays message (includes encrypted text / file links)
    io.to(roomId).emit('chat-message', message);
  });
});

const PORT = process.env.PORT || 5003;
server.listen(PORT, () => {
  console.log(`Video Chat backend server running on port ${PORT}`);
});
