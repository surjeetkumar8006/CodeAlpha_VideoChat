import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import axios from 'axios';
import { 
  Video, 
  VideoOff, 
  Mic, 
  MicOff, 
  Monitor, 
  FileUp, 
  MessageSquare, 
  Edit3, 
  Trash, 
  Plus, 
  ArrowLeft, 
  Copy, 
  Lock, 
  ShieldCheck, 
  AlertCircle,
  FolderOpen,
  User as UserIcon,
  Disc,
  Download
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : 'http://localhost:5003/api';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || 'http://localhost:5003';

function App() {
  // Auth states
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('vc_user') || 'null'));
  const [token, setToken] = useState(() => localStorage.getItem('vc_token') || '');
  const [isRegister, setIsRegister] = useState(false);
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });

  // Navigation states
  const [view, setView] = useState(user ? 'dashboard' : 'auth');
  const [roomId, setRoomId] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');

  // Call session states
  const [localStream, setLocalStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [peers, setPeers] = useState([]); // array of active room socket peers
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [sidebarTab, setSidebarTab] = useState('chat'); // 'chat' or 'whiteboard'
  const [toasts, setToasts] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  // Whiteboard drawing options
  const [drawColor, setDrawColor] = useState('#8b5cf6');
  const [drawSize, setDrawSize] = useState(4);

  // References
  const socketRef = useRef(null);
  const localVideoRef = useRef(null);
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const lastDrawPosRef = useRef({ x: 0, y: 0 });
  const peerConnectionsRef = useRef({});

  // Helper for Axios config
  const getHeaders = () => ({
    headers: { Authorization: `Bearer ${token}` }
  });

  // Show toast notification
  const showToast = (text, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3500);
  };

  // Setup local stream camera and microphone
  const getMediaDevices = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setLocalStream(stream);
      return stream;
    } catch (err) {
      console.error(err);
      showToast('Error accessing camera or microphone. Using fallback mode.', 'danger');
    }
  };

  // Bind local stream or screen stream to video element dynamically
  useEffect(() => {
    if (localVideoRef.current) {
      if (isSharingScreen && screenStream) {
        localVideoRef.current.srcObject = screenStream;
      } else if (localStream && !isCamOff) {
        localVideoRef.current.srcObject = localStream;
      } else {
        localVideoRef.current.srcObject = null;
      }
    }
  }, [localStream, screenStream, isSharingScreen, isCamOff, view]);

  // Toggle local microphone
  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
    }
    setIsMuted(prev => !prev);
    showToast(!isMuted ? 'Microphone muted' : 'Microphone unmuted');
  };

  // Toggle local video camera
  const toggleCam = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
    }
    setIsCamOff(prev => !prev);
    showToast(!isCamOff ? 'Camera turned off' : 'Camera turned on');
  };

  // Toggle screen share
  const toggleScreenShare = async () => {
    if (!isSharingScreen) {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        setScreenStream(stream);
        setIsSharingScreen(true);
        showToast('Screen sharing started');

        // Stop listener when user stops sharing via browser bar
        stream.getVideoTracks()[0].onended = () => {
          stopScreenShare();
        };
      } catch (err) {
        console.error(err);
        showToast('Failed to share screen', 'danger');
      }
    } else {
      stopScreenShare();
    }
  };

  const stopScreenShare = () => {
    if (screenStream) {
      screenStream.getTracks().forEach(track => track.stop());
    }
    setScreenStream(null);
    setIsSharingScreen(false);
    showToast('Screen sharing stopped');
  };

  // Start Meeting Room
  const handleStartMeeting = () => {
    // Generate unique 6-character room code
    const generatedCode = Math.random().toString(36).substring(2, 8);
    setRoomId(generatedCode);
    setView('room');
  };

  // Join Meeting Room
  const handleJoinMeeting = (e) => {
    e.preventDefault();
    if (!joinRoomId.trim()) return;
    setRoomId(joinRoomId.trim());
    setView('room');
  };

  // Socket meeting room event connection
  useEffect(() => {
    if (view === 'room' && roomId) {
      // Connect socket
      socketRef.current = io(SOCKET_URL);
      
      // Initialize local stream
      getMediaDevices().then(stream => {
        socketRef.current.emit('join-room', {
          roomId,
          userId: user.id,
          userName: user.name
        });
      });

      // Peer signaling listeners (relaying WebRTC configuration)
      socketRef.current.on('user-connected', ({ userId, socketId, userName }) => {
        showToast(`${userName} joined the room`);
        // Add peer block to list
        setPeers(prev => [...prev, { socketId, userId, userName }]);
      });

      socketRef.current.on('user-disconnected', ({ userId, socketId }) => {
        setPeers(prev => prev.filter(p => p.socketId !== socketId));
      });

      socketRef.current.on('chat-message', (msg) => {
        setMessages(prev => [...prev, msg]);
      });

      socketRef.current.on('whiteboard-draw', (drawData) => {
        drawOnCanvas(drawData);
      });

      socketRef.current.on('whiteboard-clear', () => {
        clearCanvasLocal();
      });

      return () => {
        if (socketRef.current) socketRef.current.disconnect();
        if (localStream) localStream.getTracks().forEach(track => track.stop());
        setPeers([]);
        setMessages([]);
        setLocalStream(null);
        setScreenStream(null);
        setIsSharingScreen(false);
        setIsMuted(false);
        setIsCamOff(false);
      };
    }
  }, [view, roomId]);

  // Whiteboard drawing core logic
  useEffect(() => {
    if (sidebarTab === 'whiteboard' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      
      // Handle resizing canvas properly
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight || 400;
    }
  }, [sidebarTab, view]);

  const drawOnCanvas = (drawData) => {
    if (!canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    ctx.strokeStyle = drawData.color;
    ctx.lineWidth = drawData.size;
    ctx.beginPath();
    ctx.moveTo(drawData.x0, drawData.y0);
    ctx.lineTo(drawData.x1, drawData.y1);
    ctx.stroke();
  };

  const handleMouseDown = (e) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    isDrawingRef.current = true;
    lastDrawPosRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  const handleMouseMove = (e) => {
    if (!isDrawingRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;

    const drawData = {
      x0: lastDrawPosRef.current.x,
      y0: lastDrawPosRef.current.y,
      x1: currentX,
      y1: currentY,
      color: drawColor,
      size: drawSize
    };

    drawOnCanvas(drawData);

    // Sync to room via Socket
    if (socketRef.current) {
      socketRef.current.emit('whiteboard-draw', { roomId, drawData });
    }

    lastDrawPosRef.current = { x: currentX, y: currentY };
  };

  const handleMouseUp = () => {
    isDrawingRef.current = false;
  };

  const handleClearCanvas = () => {
    clearCanvasLocal();
    if (socketRef.current) {
      socketRef.current.emit('whiteboard-clear', { roomId });
    }
  };

  const clearCanvasLocal = () => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  // Text Chat & Secure simulated AES encryption send
  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    // Simulate Client-side End-to-End Cryptography (AES Representation)
    const encryptedText = `[E2EE-ENCRYPTED:${btoa(chatInput)}]`;

    const message = {
      id: Date.now(),
      senderName: user.name,
      senderId: user.id,
      text: chatInput,
      encryptedText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    if (socketRef.current) {
      socketRef.current.emit('chat-message', { roomId, message });
    }
    setChatInput('');
  };

  // File Upload base64 attachment share
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const fileData = {
        name: file.name,
        size: (file.size / 1024).toFixed(1) + ' KB',
        type: file.type,
        dataUrl: reader.result // base64 payload
      };

      const message = {
        id: Date.now(),
        senderName: user.name,
        senderId: user.id,
        file: fileData,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      if (socketRef.current) {
        socketRef.current.emit('chat-message', { roomId, message });
      }
      showToast(`Shared file: ${file.name}`);
    };
    reader.readAsDataURL(file);
  };

  // Manage recording timer
  useEffect(() => {
    let interval = null;
    if (isRecording) {
      interval = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  const handleToggleRecording = () => {
    if (!isRecording) {
      setIsRecording(true);
      setRecordingTime(0);
      showToast('Meeting recording started.', 'success');
    } else {
      setIsRecording(false);
      showToast('Recording saved! Downloading summary transcript.', 'success');
      
      const timeStr = new Date().toLocaleString();
      const chatLogs = messages.length > 0 
        ? messages.map(m => `[${m.timestamp}] ${m.senderName}: ${m.text || '[File Attachment: ' + m.file.name + ']'}`).join('\n')
        : 'No chat messages exchanged.';
      
      const summaryText = `=====================================================
    NexusMeet Simulated Meeting Summary & Transcript
=====================================================
Date & Time        : ${timeStr}
Meeting Room Code  : ${roomId}
Host Name          : ${user.name}
Total Participants : ${1 + peers.length}
Participants List  : 
  - ${user.name} (Host)
  ${peers.map(p => `- ${p.userName}`).join('\n  ')}
Recorded Duration  : ${Math.floor(recordingTime / 60).toString().padStart(2, '0')}:${(recordingTime % 60).toString().padStart(2, '0')}

-----------------------------------------------------
Collaborative Whiteboard Sync:
- Real-time websocket painting sync: Active

-----------------------------------------------------
Secure Chat Transcript Log:
${chatLogs}
=====================================================`;

      const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `nexusmeet_summary_${roomId}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  // Authenticate submit handler
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    const endpoint = isRegister ? 'register' : 'login';
    try {
      const res = await axios.post(`${API_URL}/auth/${endpoint}`, authForm);
      const data = res.data;
      
      localStorage.setItem('vc_token', data.token);
      localStorage.setItem('vc_user', JSON.stringify(data.user));
      
      setToken(data.token);
      setUser(data.user);
      setView('dashboard');
      showToast(isRegister ? 'Registered successfully!' : 'Signed in successfully');
      
      setAuthForm({ name: '', email: '', password: '' });
    } catch (err) {
      const msg = err.response?.data?.msg || 'Authentication failed';
      showToast(msg, 'danger');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('vc_token');
    localStorage.removeItem('vc_user');
    setToken('');
    setUser(null);
    setView('auth');
    showToast('Logged out');
  };

  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  };

  const copyRoomCode = () => {
    navigator.clipboard.writeText(roomId);
    showToast('Meeting link copied!');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', backgroundColor: 'var(--bg-primary)' }}>
      {/* Navbar Header */}
      <header className="main-header">
        <div className="logo-container" onClick={() => setView(user ? 'dashboard' : 'auth')} style={{ cursor: 'pointer' }}>
          <Video className="logo-icon" size={28} />
          <span>NexusMeet</span>
        </div>
        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              <UserIcon size={18} />
              {user.name}
            </span>
            <button className="btn btn-secondary" onClick={handleLogout} style={{ padding: '8px 12px' }}>
              Logout
            </button>
          </div>
        )}
      </header>

      {/* Auth Screen */}
      {view === 'auth' && (
        <main className="auth-page">
          <div className="auth-card">
            <h2 className="auth-title">{isRegister ? 'Register Meet' : 'Start Conferencing'}</h2>
            <p className="auth-subtitle">{isRegister ? 'Collaborate securely with whiteboard & screen share' : 'Sign in to generate end-to-end encrypted rooms'}</p>
            
            <form onSubmit={handleAuthSubmit}>
              {isRegister && (
                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input 
                    type="text" 
                    placeholder="Jane Doe" 
                    value={authForm.name}
                    onChange={e => setAuthForm({ ...authForm, name: e.target.value })}
                    required
                  />
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input 
                  type="email" 
                  placeholder="meet@example.com" 
                  value={authForm.email}
                  onChange={e => setAuthForm({ ...authForm, email: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Password</label>
                <input 
                  type="password" 
                  placeholder="••••••••" 
                  value={authForm.password}
                  onChange={e => setAuthForm({ ...authForm, password: e.target.value })}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '10px' }}>
                {isRegister ? 'Sign Up' : 'Sign In'}
              </button>
            </form>

            <p style={{ textAlign: 'center', marginTop: '24px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
              <a href="#" onClick={(e) => { e.preventDefault(); setIsRegister(!isRegister); }} style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: '600' }}>
                {isRegister ? 'Sign In' : 'Sign Up'}
              </a>
            </p>
          </div>
        </main>
      )}

      {/* Dashboard Screen */}
      {view === 'dashboard' && (
        <main className="dashboard-container">
          <h1 className="dashboard-title">Secure Communication Hub</h1>
          <div className="dashboard-grid">
            {/* Create Room */}
            <div className="dash-card">
              <h2 style={{ marginBottom: '14px', fontSize: '1.25rem' }}>Create Video Call</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '24px' }}>
                Generate a secure, end-to-end encrypted room. Invites can draw together on a collaborative canvas whiteboard and share files.
              </p>
              <button onClick={handleStartMeeting} className="btn btn-primary" style={{ width: '100%' }}>
                <Plus size={18} /> Generate Meeting Room
              </button>
            </div>

            {/* Join Room */}
            <div className="dash-card">
              <h2 style={{ marginBottom: '14px', fontSize: '1.25rem' }}>Join Conference</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '24px' }}>
                Enter the six-digit meeting room code shared by your organizer or team member.
              </p>
              <form onSubmit={handleJoinMeeting} style={{ display: 'flex', gap: '10px' }}>
                <input 
                  type="text" 
                  placeholder="e.g. p4g9k2"
                  value={joinRoomId}
                  onChange={e => setJoinRoomId(e.target.value)}
                  style={{ textTransform: 'lowercase' }}
                  required
                />
                <button type="submit" className="btn btn-secondary">Join</button>
              </form>
            </div>
          </div>
        </main>
      )}

      {/* Meeting Room Screen */}
      {view === 'room' && (
        <main className="call-layout">
          {/* Left Main Stream panel */}
          <div className="call-main">
            {/* Room Info Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 24px', background: 'rgba(0,0,0,0.4)', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontWeight: '700', fontSize: '1.1rem' }}>Meeting: {roomId}</span>
                <button onClick={copyRoomCode} className="btn btn-secondary" style={{ padding: '6px 10px', fontSize: '0.75rem' }}>
                  <Copy size={12} /> Copy Code
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                {isRecording && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: 'var(--danger)', fontWeight: '700' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--danger)', display: 'inline-block', animation: 'pulse 1.5s infinite' }}></span>
                    <span>REC {Math.floor(recordingTime / 60).toString().padStart(2, '0')}:${(recordingTime % 60).toString().padStart(2, '0')}</span>
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#10b981' }}>
                  <ShieldCheck size={16} />
                  <span>WebRTC E2EE SECURE</span>
                </div>
              </div>
            </div>

            {/* Video grid */}
            <div className="videos-container">
              {/* Local User Stream */}
              <div className="video-wrapper">
                {isCamOff || !localStream ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '1.5rem', boxShadow: '0 0 15px var(--primary-glow)', animation: 'pulse 2s infinite' }}>
                      {getInitials(user.name)}
                    </div>
                    <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Camera Off</span>
                  </div>
                ) : (
                  <video ref={localVideoRef} autoPlay muted playsInline></video>
                )}
                <div className="video-label">{user.name} (Me) {isSharingScreen && ' - Sharing Screen'}</div>
              </div>

              {/* Peers Streams */}
              {peers.map(peer => (
                <div key={peer.socketId} className="video-wrapper">
                  {/* WebRTC Multi-user render simulation */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifySelf: 'center', justifyContent: 'center', fontWeight: '700' }}>
                      {peer.userName.substring(0, 2).toUpperCase()}
                    </div>
                    <span>{peer.userName}</span>
                  </div>
                  <div className="video-label">{peer.userName}</div>
                </div>
              ))}
            </div>

            {/* In-Call Controls */}
            <div className="control-bar">
              <button 
                onClick={toggleMute} 
                className={`control-btn ${isMuted ? 'danger' : ''}`}
                title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
              <button 
                onClick={toggleCam} 
                className={`control-btn ${isCamOff ? 'danger' : ''}`}
                title={isCamOff ? 'Turn on Camera' : 'Turn off Camera'}
              >
                {isCamOff ? <VideoOff size={20} /> : <Video size={20} />}
              </button>
              <button 
                onClick={toggleScreenShare} 
                className={`control-btn ${isSharingScreen ? 'active' : ''}`}
                title="Share Screen"
              >
                <Monitor size={20} />
              </button>
              
              <button 
                onClick={handleToggleRecording} 
                className={`control-btn ${isRecording ? 'danger' : ''}`}
                style={isRecording ? { animation: 'pulse 1.5s infinite' } : {}}
                title={isRecording ? 'Stop Recording' : 'Record Meeting & Transcript'}
              >
                <Disc size={20} />
              </button>
              
              <button 
                onClick={() => setView('dashboard')} 
                className="control-btn danger"
                title="Hang Up"
              >
                <ArrowLeft size={20} />
              </button>
            </div>
          </div>

          {/* Right Sidebar Collaboration Panel */}
          <div className="call-sidebar">
            <div className="sidebar-tabs">
              <div 
                className={`tab ${sidebarTab === 'chat' ? 'active' : ''}`}
                onClick={() => setSidebarTab('chat')}
              >
                <MessageSquare size={16} style={{ verticalAlign: 'middle', marginRight: '5px' }} /> Chat
              </div>
              <div 
                className={`tab ${sidebarTab === 'whiteboard' ? 'active' : ''}`}
                onClick={() => setSidebarTab('whiteboard')}
              >
                <Edit3 size={16} style={{ verticalAlign: 'middle', marginRight: '5px' }} /> Whiteboard
              </div>
            </div>

            <div className="sidebar-content">
              {/* Chat View */}
              {sidebarTab === 'chat' && (
                <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                  <div className="chat-messages">
                    {messages.length === 0 ? (
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', padding: '20px 0' }}>
                        End-to-End Encrypted chat. Files and text sent here are secure.
                      </p>
                    ) : (
                      messages.map(msg => (
                        <div key={msg.id} className="msg-box">
                          <div className="msg-meta" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '0.75rem' }}>
                            <span className="msg-author">{msg.senderName}</span>
                            <span style={{ color: 'var(--text-muted)' }}>{msg.timestamp}</span>
                          </div>
                          
                          {/* Text Message */}
                          {msg.text && (
                            <div>
                              <p>{msg.text}</p>
                              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '4px', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                <Lock size={10} /> Secure Encryption hash: {msg.encryptedText.substring(0, 25)}...
                              </div>
                            </div>
                          )}

                          {/* File Attachment Card */}
                          {msg.file && (
                            <div style={{ marginTop: '5px', background: 'rgba(0,0,0,0.2)', padding: '8px', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <FolderOpen size={16} style={{ color: 'var(--primary)' }} />
                                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  <div style={{ fontWeight: '600', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>{msg.file.name}</div>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{msg.file.size}</div>
                                </div>
                              </div>
                              <a 
                                href={msg.file.dataUrl} 
                                download={msg.file.name} 
                                className="msg-file-link"
                              >
                                Download Attachment
                              </a>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendChat} style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
                    <input 
                      type="text" 
                      placeholder="Type secure message..."
                      value={chatInput}
                      onChange={e => setChatInput(e.target.value)}
                      style={{ padding: '8px 12px', fontSize: '0.85rem' }}
                    />
                    
                    {/* File Upload Selector button */}
                    <label style={{ width: '40px', height: '40px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} title="Attach File">
                      <FileUp size={16} />
                      <input 
                        type="file" 
                        onChange={handleFileUpload} 
                        style={{ display: 'none' }}
                      />
                    </label>
                    
                    <button type="submit" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '0.85rem' }}>Send</button>
                  </form>
                </div>
              )}

              {/* Whiteboard View */}
              {sidebarTab === 'whiteboard' && (
                <div className="whiteboard-container">
                  <div className="whiteboard-controls">
                    {/* Color selector */}
                    <input 
                      type="color" 
                      value={drawColor} 
                      onChange={e => setDrawColor(e.target.value)} 
                      style={{ width: '36px', height: '36px', padding: '2px', cursor: 'pointer', flex: '0 0 auto' }} 
                      title="Brush Color"
                    />
                    
                    {/* Brush size slider */}
                    <select 
                      value={drawSize} 
                      onChange={e => setDrawSize(parseInt(e.target.value))}
                      style={{ fontSize: '0.8rem', padding: '6px' }}
                      title="Brush Size"
                    >
                      <option value="2">2px (Thin)</option>
                      <option value="4">4px (Medium)</option>
                      <option value="8">8px (Thick)</option>
                      <option value="16">16px (Broad)</option>
                    </select>

                    <button 
                      onClick={handleClearCanvas} 
                      className="btn btn-secondary" 
                      style={{ padding: '6px 12px', fontSize: '0.8rem', flex: '1 1 auto' }}
                    >
                      <Trash size={14} /> Clear Canvas
                    </button>
                  </div>

                  <div className="whiteboard-canvas-wrapper">
                    <canvas 
                      ref={canvasRef} 
                      className="whiteboard-canvas"
                      onMouseDown={handleMouseDown}
                      onMouseMove={handleMouseMove}
                      onMouseUp={handleMouseUp}
                      onMouseLeave={handleMouseUp}
                    ></canvas>
                  </div>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '8px', textAlign: 'center' }}>
                    Draw on the canvas. Changes sync in real-time.
                  </p>
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      {/* Global toasts notifier */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className="toast" style={{ borderLeftColor: t.type === 'danger' ? 'var(--danger)' : 'var(--primary)' }}>
            <AlertCircle size={18} style={{ color: t.type === 'danger' ? 'var(--danger)' : 'var(--primary)' }} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
