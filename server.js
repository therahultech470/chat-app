const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);

// Payload limit को 100MB तक बढ़ाया गया है ताकि DP और Photos आसानी से जा सकें
const io = new Server(server, {
    maxHttpBufferSize: 1e8, 
    cors: { origin: "*" }
});

app.use(express.static(path.join(__dirname, 'public')));

// activeUsers अब एक Object है जो id: {username, dp} स्टोर करेगा
let activeUsers = {};

io.on('connection', (socket) => {
    console.log('एक नया यूजर जुड़ा:', socket.id);

    // 1. जब नया यूजर लॉगिन करे (DP और नाम के साथ)
    socket.on('new-user', (userData) => {
        activeUsers[socket.id] = {
            username: userData.username,
            dp: userData.dp || `https://ui-avatars.com/api/?name=${userData.username}&background=random`
        };
        // सभी को अपडेटेड लिस्ट भेजें
        io.emit('update-users', activeUsers);
    });

    // 2. मैसेज हैंडलिंग (Text और Image)
    socket.on('send-message', (data) => {
        if (data.to && activeUsers[data.to]) {
            socket.to(data.to).emit('receive-message', {
                message: data.message,
                from: socket.id,
                senderName: activeUsers[socket.id].username,
                type: data.type,
                timestamp: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
            });
        }
    });

    // 3. टाइपिंग इंडिकेटर इवेंट्स
    socket.on('typing', (data) => {
        if(data.to) {
            socket.to(data.to).emit('user-typing', { from: socket.id });
        }
    });

    socket.on('stop-typing', (data) => {
        if(data.to) {
            socket.to(data.to).emit('user-stop-typing', { from: socket.id });
        }
    });

    // 4. WebRTC Video Call Signaling
    socket.on('call-user', (data) => {
        if(data.to && activeUsers[data.to]) {
            socket.to(data.to).emit('incoming-call', {
                offer: data.offer,
                from: socket.id,
                callerName: activeUsers[socket.id].username
            });
        }
    });

    socket.on('make-answer', (data) => {
        if(data.to) {
            socket.to(data.to).emit('call-answered', {
                answer: data.answer,
                from: socket.id
            });
        }
    });

    socket.on('ice-candidate', (data) => {
        if(data.to) {
            socket.to(data.to).emit('ice-candidate', {
                candidate: data.candidate,
                from: socket.id
            });
        }
    });

    socket.on('end-call', (data) => {
        if(data.to) {
            socket.to(data.to).emit('call-ended');
        }
    });

    // 5. डिस्कनेक्ट होने पर यूजर को लिस्ट से हटाएं
    socket.on('disconnect', () => {
        console.log('यूजर चला गया:', socket.id);
        delete activeUsers[socket.id];
        io.emit('update-users', activeUsers);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`सर्वर चल रहा है: http://localhost:${PORT}`);
});