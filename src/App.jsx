import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

const ICE_SERVERS = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

function App() {
  const [messages, setMessages] = useState([]);
  const [socketId, setSocketId] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [inCall, setInCall] = useState(false);

  const socketRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimeout = useRef(null);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);

  // ---------------- SOCKET SETUP ----------------
  useEffect(() => {
    const socket = io("https://backend-chat-app-i170.onrender.com", {
      transports: ["websocket"],
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setSocketId(socket.id);
    });

    socket.on("message", (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    // ✅ TYPING LISTENERS
    socket.on("typing", (fromId) => {
      if (fromId !== socket.id) setIsTyping(true);
    });

    socket.on("stop_typing", () => {
      setIsTyping(false);
    });

    // -------- WEBRTC SIGNALING --------
    socket.on("offer", handleReceiveOffer);
    socket.on("answer", handleReceiveAnswer);
    socket.on("ice-candidate", handleReceiveIce);

    return () => socket.disconnect();
  }, []);

  // ---------------- CHAT ----------------
  const sendMessage = () => {
    const text = inputRef.current.value;
    if (!text.trim()) return;

    socketRef.current.emit("message", { text, id: socketId });
    socketRef.current.emit("stop_typing");

    inputRef.current.value = "";
  };

  const handleTyping = () => {
    socketRef.current.emit("typing", socketId);

    clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      socketRef.current.emit("stop_typing");
    }, 800);
  };

  // ---------------- WEBRTC ----------------
  const startCall = async () => {
    setInCall(true);

    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });

    localVideoRef.current.srcObject = stream;
    localStreamRef.current = stream;

    const peer = new RTCPeerConnection(ICE_SERVERS);
    peerRef.current = peer;

    stream.getTracks().forEach((track) =>
      peer.addTrack(track, stream)
    );

    peer.ontrack = (e) => {
      remoteVideoRef.current.srcObject = e.streams[0];
    };

    peer.onicecandidate = (e) => {
      if (e.candidate) {
        socketRef.current.emit("ice-candidate", e.candidate);
      }
    };

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);

    socketRef.current.emit("offer", offer);
  };

  const handleReceiveOffer = async (offer) => {
    setInCall(true);

    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });

    localVideoRef.current.srcObject = stream;
    localStreamRef.current = stream;

    const peer = new RTCPeerConnection(ICE_SERVERS);
    peerRef.current = peer;

    stream.getTracks().forEach((track) =>
      peer.addTrack(track, stream)
    );

    peer.ontrack = (e) => {
      remoteVideoRef.current.srcObject = e.streams[0];
    };

    peer.onicecandidate = (e) => {
      if (e.candidate) {
        socketRef.current.emit("ice-candidate", e.candidate);
      }
    };

    await peer.setRemoteDescription(offer);
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);

    socketRef.current.emit("answer", answer);
  };

  const handleReceiveAnswer = async (answer) => {
    await peerRef.current.setRemoteDescription(answer);
  };

  const handleReceiveIce = async (candidate) => {
    try {
      await peerRef.current.addIceCandidate(candidate);
    } catch (err) {
      console.error("ICE error", err);
    }
  };

  const endCall = () => {
    peerRef.current?.close();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    setInCall(false);
  };

  // ---------------- UI ----------------
  return (
    <div className="flex flex-col h-screen bg-base-200">

      <div className="navbar bg-base-100 shadow">
        <h1 className="text-lg font-semibold">💬 Chat + Video Call</h1>
        <button className="btn btn-sm btn-success ml-auto" onClick={startCall}>
          📞 Call
        </button>
      </div>

      {/* Video */}
      {inCall && (
        <div className="grid grid-cols-2 gap-2 p-2 bg-black">
          <video ref={localVideoRef} autoPlay muted className="rounded" />
          <video ref={remoteVideoRef} autoPlay className="rounded" />
          <button
            className="btn btn-error col-span-2"
            onClick={endCall}
          >
            End Call
          </button>
        </div>
      )}

      {/* Chat */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`chat ${
              msg.id === socketId ? "chat-end" : "chat-start"
            }`}
          >
            <div className="chat-bubble chat-bubble-primary">
              {msg.text}
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="chat chat-start">
            <div className="chat-bubble opacity-70">
              typing...
            </div>
          </div>
        )}
      </div>

      <div className="p-3 bg-base-100 border-t flex gap-2">
        <input
          ref={inputRef}
          className="input input-bordered w-full"
          placeholder="Type a message..."
          onChange={handleTyping}
          onKeyDown={(e) => e.key === "Enter" && sendMessage()}
        />
        <button className="btn btn-primary" onClick={sendMessage}>
          Send
        </button>
      </div>
    </div>
  );
}

export default App;
