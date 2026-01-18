import { useEffect, useState, useRef } from 'react';
import Stomp from 'stompjs';
import SockJS from 'sockjs-client';

const VoiceChat = ({ roomId, token, myId }) => {
  const [remoteStreams, setRemoteStreams] = useState([]);
  const [status, setStatus] = useState("마이크 권한 요청 중...");
  
  const localStreamRef = useRef(null);
  const pcsRef = useRef({}); 
  const stompClient = useRef(null);
  const iceCandidatesQueue = useRef({}); 

  const rtcConfig = {
    iceServers: [ { urls: "stun:stun.l.google.com:19302" } ]
  };

  useEffect(() => {
    if (!roomId || !token || !myId) {
        console.log("⚠️ [VoiceChat] 정보 부족으로 대기:", { roomId, token, myId });
        return;
    }

    navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      .then((stream) => {
        console.log("🎤 마이크 권한 획득 성공");
        localStreamRef.current = stream;
        connectSocket();
      })
      .catch((err) => {
        console.error("마이크 권한 실패:", err);
        setStatus("마이크 권한 필요 ❌");
      });

    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
      Object.values(pcsRef.current).forEach(pc => pc.close());
      if (stompClient.current) stompClient.current.disconnect();
    };
  }, [roomId, token, myId]);

  const connectSocket = () => {
    const socket = new SockJS('https://hsh-server.com/ws-stomp');
    const client = Stomp.over(socket);
    client.debug = null;

    client.connect({ Authorization: `Bearer ${token}` }, () => {
      setStatus(`음성 채팅 연결됨 (ID: ${myId}) 🟢`);
      stompClient.current = client;

      client.subscribe(`/sub/room/${roomId}`, async (msg) => {
        const signal = JSON.parse(msg.body);
        if (signal.sender === myId) return;
        if (signal.receiver !== myId && signal.type !== "JOIN") return;

        await handleSignal(signal);
      });

      sendSignal("JOIN", null, null);
    });
  };

  const handleSignal = async (signal) => {
    const { type, sender, data } = signal;

    try {
        switch (type) {
          case "JOIN":
            console.log(`👋 ${sender} 입장. (내가 먼저 건다)`);
            createPeerConnection(sender, true); 
            break;
    
          case "OFFER":
            console.log(`📞 ${sender}의 OFFER 수신.`);
            const pc = createPeerConnection(sender, false);
            
            // ★ [수정됨] 무조건 처리! (기존의 if stable 체크 삭제함)
            console.log("⚙️ [Receiver] Remote Description 설정 시작...");
            await pc.setRemoteDescription(new RTCSessionDescription(data));
            console.log("✅ [Receiver] Remote Description 설정 완료!");
            
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log("✅ [Receiver] Answer 생성 및 전송 완료");
            
            sendSignal("ANSWER", sender, answer);
            processIceQueue(sender, pc);
            break;
    
          case "ANSWER":
            console.log(`✅ ${sender}의 ANSWER 수신.`);
            const existingPc = pcsRef.current[sender];
            
            if (existingPc) {
              // ANSWER는 중복 처리 막는 게 맞음
              if (existingPc.signalingState === "stable") {
                console.log(`🚫 [Sender] 중복 ANSWER 무시.`);
                break; 
              }
              console.log("⚙️ [Sender] Remote Description (Answer) 설정 시작...");
              await existingPc.setRemoteDescription(new RTCSessionDescription(data));
              console.log("✅ [Sender] 연결 핸드쉐이크 완료 (State: stable)");
              
              processIceQueue(sender, existingPc);
            }
            break;
    
          case "ICE":
            const targetPc = pcsRef.current[sender];
            if (targetPc) {
              if (!targetPc.remoteDescription) {
                console.log(`🧊 ICE 대기열 추가: ${sender} (RemoteDescription 없음)`);
                if (!iceCandidatesQueue.current[sender]) {
                  iceCandidatesQueue.current[sender] = [];
                }
                iceCandidatesQueue.current[sender].push(data);
              } else {
                await targetPc.addIceCandidate(new RTCIceCandidate(data));
              }
            }
            break;
        }
    } catch (error) {
        console.error(`🚨 시그널링 처리 중 에러 발생 [Type: ${type}]:`, error);
    }
  };

  const processIceQueue = (sender, pc) => {
    const queue = iceCandidatesQueue.current[sender];
    if (queue) {
      console.log(`🧊 대기 중인 ICE ${queue.length}개 일괄 처리`);
      queue.forEach(candidate => {
        pc.addIceCandidate(new RTCIceCandidate(candidate));
      });
      delete iceCandidatesQueue.current[sender];
    }
  };

  const createPeerConnection = (targetId, isOffer) => {
    if (pcsRef.current[targetId]) {
      // 이미 안정적으로 연결된 상태면 재사용
      if (pcsRef.current[targetId].signalingState === "stable") {
         return pcsRef.current[targetId];
      }
      pcsRef.current[targetId].close();
    }

    console.log(`🛠️ PC 객체 생성: ${targetId} (isOffer: ${isOffer})`);
    const pc = new RTCPeerConnection(rtcConfig);
    pcsRef.current[targetId] = pc;

    pc.oniceconnectionstatechange = () => {
        console.log(`🔌 [상태변화] ${targetId}: ${pc.iceConnectionState}`);
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    pc.ontrack = (event) => {
      console.log(`🔊 [오디오 수신] ${targetId} 스트림 도착!`, event.streams[0]);
      setRemoteStreams(prev => {
        if (prev.find(s => s.id === targetId)) return prev;
        return [...prev, { id: targetId, stream: event.streams[0] }];
      });
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        // console.log(`🧊 [Local] ICE 발견 -> ${targetId}`); // 로그 너무 많으면 주석
        sendSignal("ICE", targetId, event.candidate);
      }
    };

    if (isOffer) {
      console.log(`📝 [Sender] OFFER 생성 시작...`);
      pc.createOffer()
        .then(offer => {
          console.log(`📝 [Sender] OFFER 생성 성공!`);
          pc.setLocalDescription(offer);
          console.log(`📤 [Sender] OFFER 전송 (To: ${targetId})`);
          sendSignal("OFFER", targetId, offer);
        })
        .catch(err => {
            console.error("🚨 OFFER 생성 실패:", err);
        });
    }

    return pc;
  };

  const sendSignal = (type, receiver, data) => {
    if (stompClient.current) {
      stompClient.current.send(`/pub/signal/${roomId}`, {}, JSON.stringify({
        type, roomId, sender: myId, receiver, data
      }));
    }
  };

  return (
    <div style={{ border: '2px solid green', padding: '10px', marginTop: '10px' }}>
      <h3>음성 회의 ({status})</h3>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        {remoteStreams.map(user => (
          <div key={user.id} style={{ padding: '5px 10px', borderRadius: '15px', border: '1px solid green' }}>
            User: <strong>{user.id}</strong>
            <audio autoPlay playsInline ref={audio => { if (audio && user.stream) audio.srcObject = user.stream; }} />
          </div>
        ))}
      </div>
    </div>
  );
};

export default VoiceChat;