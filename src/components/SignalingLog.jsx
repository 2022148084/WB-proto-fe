import { useEffect, useState, useRef } from 'react';
import Stomp from 'stompjs';
import SockJS from 'sockjs-client';

const SignalingLog = ({ roomId, token, myId }) => {
  const [logs, setLogs] = useState([]);
  const stompClient = useRef(null);

  useEffect(() => {
    if (!roomId || !token) return;

    const socket = new SockJS('https://hsh-server.com/ws-stomp');
    const client = Stomp.over(socket);
    client.debug = null; // 콘솔 너무 시끄러우면 끄기

    client.connect({ Authorization: `Bearer ${token}` }, () => {
      // 1. 구독 시작
      client.subscribe(`/sub/room/${roomId}`, (msg) => {
        const signal = JSON.parse(msg.body);
        
        // 내가 보낸 건 로그에 안 찍음 (너무 많음)
        if (signal.sender === myId) return;

        // ★ [핵심 필터링] ★
        // 1. JOIN은 "전체 공지"니까 무조건 보여줌.
        // 2. 그 외(OFFER, ANSWER, ICE)는 "수신자가 나(myId)"일 때만 보여줌.
        // 3. 남의 1:1 대화는 무시함 (보안 및 로직 충돌 방지)
        if (signal.type !== "JOIN" && signal.receiver !== myId) {
          // 디버깅용으로 콘솔엔 남겨둠 (실제론 무시되는 것)
          console.log(`[필터링됨] ${signal.sender} -> ${signal.receiver} (난 ${myId})`);
          return;
        }

        // 로그 추가
        addLog(`[수신] ${signal.type} from ${signal.sender}`);
      });
    });

    stompClient.current = client;

    return () => {
      if (client.connected) client.disconnect();
    };
  }, [roomId, token, myId]);

  const addLog = (msg) => {
    // 최근 20개 로그만 보여주기 (메모리 관리)
    setLogs((prev) => [msg, ...prev].slice(0, 20));
  };

  // [테스트용] 특정 유저에게 귓속말(OFFER) 보내기
  const sendTestOffer = () => {
    const target = prompt("누구한테 OFFER를 쏠까요? (상대방 ID 입력)");
    if (!target) return;

    if (stompClient.current) {
      stompClient.current.send(`/pub/signal/${roomId}`, {}, JSON.stringify({
        type: "OFFER",
        roomId,
        sender: myId,
        receiver: target, // ★ 여기에 타겟 ID가 정확히 들어가야 함
        data: "DUMMY-SDP-DATA"
      }));
      addLog(`[전송] OFFER -> ${target}`);
    }
  };

  return (
    <div style={{ 
      padding: '10px', 
      background: '#222', 
      color: '#0f0', 
      height: '100%', 
      overflowY: 'auto', 
      fontFamily: 'monospace' 
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h4 style={{ margin: '0 0 10px 0' }}>Signal Log</h4>
        <button onClick={sendTestOffer} style={{ fontSize: '10px', cursor: 'pointer' }}>
          Test Offer
        </button>
      </div>
      
      <ul style={{ listStyle: 'none', padding: 0, fontSize: '12px', margin: 0 }}>
        {logs.length === 0 && <li style={{ color: '#666' }}>대기 중...</li>}
        {logs.map((log, i) => (
          <li key={i} style={{ borderBottom: '1px solid #333', padding: '2px 0' }}>
            {log}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SignalingLog;