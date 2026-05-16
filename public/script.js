const socket = io();

// --- UI Elements ---
const userListEl = document.getElementById('user-list');
const chatMessagesEl = document.getElementById('chat-messages');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const chatHeader = document.getElementById('chat-header');
const chatInputContainer = document.getElementById('chat-input-container');
const activeUserNameEl = document.getElementById('active-user-name');
const activeUserAvatarEl = document.getElementById('active-user-avatar');
const typingStatus = document.getElementById('typing-status');
const imageUpload = document.getElementById('image-upload');
const attachBtn = document.getElementById('attach-btn');

// Video Call Elements
const videoCallBtn = document.getElementById('video-call-btn');
const videoOverlay = document.getElementById('video-overlay');
const localVideo = document.getElementById('local-video');
const remoteVideo = document.getElementById('remote-video');
const endCallBtn = document.getElementById('end-call-btn');
const incomingCallModal = document.getElementById('incoming-call-modal');
const callerNameEl = document.getElementById('caller-name');
const acceptCallBtn = document.getElementById('accept-call');
const rejectCallBtn = document.getElementById('reject-call');

// --- State Management ---
let myUsername = "";
let myDP = "";
let currentChatUserId = null;
let typingTimeout = null;
let incomingCallData = null;

// WebRTC Configuration
let localStream;
let peerConnection;
const iceServers = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

// --- 1. FIXED: Only Name Prompt, No Photo Popup ---
function initApp() {
    // नाम पूछना (जब तक नाम न मिले, लूप चलेगा)
    let enteredName = prompt("कृपया अपना नाम दर्ज करें:");
    
    if (!enteredName || enteredName.trim() === "") {
        alert("नाम डालना अनिवार्य है!");
        return initApp(); // नाम नहीं तो दोबारा पूछो
    }

    myUsername = enteredName.trim();
    // नाम के आधार पर ऑटो DP बनाना
    myDP = `https://ui-avatars.com/api/?name=${encodeURIComponent(myUsername)}&background=random&color=fff`;
    
    startConnection();
}

function startConnection() {
    // सर्वर को डेटा भेजें
    socket.emit('new-user', { username: myUsername, dp: myDP });
    
    // UI पर अपना नाम दिखाएं
    const myNameDisplay = document.getElementById('my-name');
    if (myNameDisplay) myNameDisplay.innerText = myUsername;
}

// सबसे पहले ऐप शुरू करें
initApp();

// --- 2. Real-time User List ---
socket.on('update-users', (users) => {
    userListEl.innerHTML = '';
    for (let id in users) {
        if (id !== socket.id) {
            const li = document.createElement('li');
            li.setAttribute('data-id', id);
            li.innerHTML = `
                <div class="avatar-container" style="position:relative; display:flex; align-items:center;">
                    <img src="${users[id].dp}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;">
                    <span class="online-dot" style="position:absolute; bottom:0; left:30px; width:12px; height:12px; background:#2ecc71; border:2px solid #fff; border-radius:50%;"></span>
                    <div class="user-info" style="margin-left:12px;">
                        <strong>${users[id].username}</strong>
                        <small id="typing-${id}" style="color:#2ecc71; display:block; font-size:10px;"></small>
                    </div>
                </div>
            `;
            li.onclick = () => selectUser(id, users[id].username, users[id].dp);
            if(id === currentChatUserId) li.classList.add('active');
            userListEl.appendChild(li);
        }
    }
});

function selectUser(id, name, dp) {
    currentChatUserId = id;
    chatHeader.style.display = 'flex';
    chatInputContainer.style.display = 'flex';
    activeUserNameEl.innerText = name;
    activeUserAvatarEl.src = dp;
    chatMessagesEl.innerHTML = ''; 
    document.querySelectorAll('#user-list li').forEach(li => li.classList.remove('active'));
    const activeLi = document.querySelector(`li[data-id="${id}"]`);
    if(activeLi) activeLi.classList.add('active');
}

// --- 3. Messaging Logic ---
function sendMessage(type = 'text', content = null) {
    if (!currentChatUserId) return;
    const text = messageInput.value.trim();
    if (type === 'text' && !text) return;

    const msgData = { to: currentChatUserId, message: content || text, type: type };
    socket.emit('send-message', msgData);
    appendMessage(msgData.message, 'sent', type);
    if(type === 'text') messageInput.value = '';
}

sendBtn.addEventListener('click', () => sendMessage('text'));
messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage('text');
    else {
        socket.emit('typing', { to: currentChatUserId });
        clearTimeout(typingTimeout);
        typingTimeout = setTimeout(() => socket.emit('stop-typing', { to: currentChatUserId }), 2000);
    }
});

// Image Upload
attachBtn.addEventListener('click', () => imageUpload.click());
imageUpload.addEventListener('change', function() {
    const file = this.files[0];
    if(file) {
        const reader = new FileReader();
        reader.onload = (e) => sendMessage('image', e.target.result);
        reader.readAsDataURL(file);
    }
});

// Receive Message
socket.on('receive-message', (data) => {
    if (data.from === currentChatUserId) {
        appendMessage(data.message, 'received', data.type, data.timestamp);
    } else {
        alert(`${data.senderName} का संदेश आया है!`);
    }
});

// Typing Effects
socket.on('user-typing', (data) => {
    const el = document.getElementById(`typing-${data.from}`);
    if(el) el.innerText = "typing...";
});

socket.on('user-stop-typing', (data) => {
    const el = document.getElementById(`typing-${data.from}`);
    if(el) el.innerText = "";
});

function appendMessage(message, senderType, type = 'text', time = null) {
    const msgDiv = document.createElement('div');
    msgDiv.classList.add('message', senderType);
    const timeStr = time || new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    const tick = senderType === 'sent' ? '<span style="color:#34b7f1; margin-left:5px;">✓✓</span>' : '';

    if (type === 'image') {
        msgDiv.innerHTML = `<img src="${message}" style="max-width:200px; border-radius:10px;"><br><span class="time">${timeStr} ${tick}</span>`;
    } else {
        msgDiv.innerHTML = `<p>${message}</p><span class="time">${timeStr} ${tick}</span>`;
    }
    chatMessagesEl.appendChild(msgDiv);
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

// --- 4. WebRTC Video Call Logic ---
async function setupLocalStream() {
    try {
        localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localVideo.srcObject = localStream;
    } catch (err) { alert("Camera access denied!"); }
}

function createPeerConnection() {
    peerConnection = new RTCPeerConnection(iceServers);
    localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));
    peerConnection.ontrack = (event) => remoteVideo.srcObject = event.streams[0];
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) socket.emit('ice-candidate', { to: currentChatUserId, candidate: event.candidate });
    };
}

videoCallBtn.addEventListener('click', async () => {
    if (!currentChatUserId) return;
    videoOverlay.style.display = 'flex';
    await setupLocalStream();
    createPeerConnection();
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    socket.emit('call-user', { to: currentChatUserId, offer: offer });
});

socket.on('incoming-call', (data) => {
    incomingCallData = data;
    callerNameEl.innerText = `${data.callerName} is calling...`;
    incomingCallModal.style.display = 'block';
});

acceptCallBtn.addEventListener('click', async () => {
    incomingCallModal.style.display = 'none';
    videoOverlay.style.display = 'flex';
    currentChatUserId = incomingCallData.from;
    await setupLocalStream();
    createPeerConnection();
    await peerConnection.setRemoteDescription(new RTCSessionDescription(incomingCallData.offer));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);
    socket.emit('make-answer', { to: incomingCallData.from, answer: answer });
});

rejectCallBtn.addEventListener('click', () => {
    incomingCallModal.style.display = 'none';
    socket.emit('end-call', { to: incomingCallData.from });
});

socket.on('call-answered', (data) => {
    peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
});

socket.on('ice-candidate', (data) => {
    if (peerConnection) peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
});

function endCall() {
    videoOverlay.style.display = 'none';
    if (peerConnection) peerConnection.close();
    if (localStream) localStream.getTracks().forEach(t => t.stop());
    remoteVideo.srcObject = null;
}

endCallBtn.addEventListener('click', () => {
    socket.emit('end-call', { to: currentChatUserId });
    endCall();
});

socket.on('call-ended', () => {
    endCall();
    alert("Call Ended");
});