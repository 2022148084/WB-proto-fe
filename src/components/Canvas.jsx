import { useRef, useEffect, useState } from 'react';
import Stomp from 'stompjs';
import SockJS from 'sockjs-client';

const Canvas = ({ roomId, token, myId }) => {
  const canvasRef = useRef(null);
  const [stompClient, setStompClient] = useState(null);
  const isDrawing = useRef(false);
  const contextRef = useRef(null);
  
  // 내 마지막 위치 (로컬 그리기용)
  const lastPosition = useRef({ x: 0, y: 0 }); 

  // ★ Stroke ID 관리용 Ref 추가
  const currentStrokeId = useRef(null); // 내 현재 획 ID
  const remoteLastStrokeIds = useRef({}); // 남들의 획 ID 기억장소

  // 1. 캔버스 초기화
  useEffect(() => {
    const canvas = canvasRef.current;
    const dpr = window.devicePixelRatio || 1; 

    const displayWidth = 800;
    const displayHeight = 600;

    canvas.width = displayWidth * dpr;
    canvas.height = displayHeight * dpr;

    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr); 

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "black";
    ctx.lineWidth = 2;
    contextRef.current = ctx;
  }, []);

  // 2. 웹소켓 연결
  useEffect(() => {
    if (!roomId || !token) return;

    const socket = new SockJS('https://hsh-server.com/ws-stomp');
    const client = Stomp.over(socket);
    client.debug = null; 

    client.connect({ Authorization: `Bearer ${token}` }, () => {
      client.subscribe(`/sub/rooms/${roomId}/stroke`, (msg) => {
        const stroke = JSON.parse(msg.body);
        if (stroke.sender === myId) return;
        drawRemoteStroke(stroke);
      });
    });

    setStompClient(client);

    return () => {
      if (client.connected) client.disconnect();
    };
  }, [roomId, token, myId]);

  // --- 3. 로컬 그리기 ---
  const startDrawing = ({ nativeEvent }) => {
    // [에러 수정] 붓(Context)이 없으면 시작하지 않음
    if (!contextRef.current) return;

    const { offsetX, offsetY } = nativeEvent;
    isDrawing.current = true;
    lastPosition.current = { x: offsetX, y: offsetY };
    
    // ★ [Stroke ID] 그리기 시작할 때 고유 ID 생성 (랜덤 문자열)
    currentStrokeId.current = `stroke-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    sendStroke("START", offsetX, offsetY);
  };

  const draw = ({ nativeEvent }) => {
    // [에러 수정] 그리는 중이 아니거나, 붓이 없으면 리턴
    if (!isDrawing.current || !contextRef.current) return;
    
    const { offsetX, offsetY } = nativeEvent;
    const ctx = contextRef.current;

    ctx.beginPath();
    ctx.moveTo(lastPosition.current.x, lastPosition.current.y);
    ctx.lineTo(offsetX, offsetY);
    ctx.stroke();

    lastPosition.current = { x: offsetX, y: offsetY };
    sendStroke("MOVE", offsetX, offsetY);
  };

  const finishDrawing = () => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    sendStroke("END", 0, 0); 
  };

  const sendStroke = (type, x, y) => {
    if (stompClient && stompClient.connected) {
      const payload = {
        type, x, y,
        color: "black",
        lineWidth: 2,
        sender: myId,
        strokeId: currentStrokeId.current // ★ 모든 패킷에 족보(ID) 탑재
      };
      stompClient.send(`/pub/stroke/${roomId}`, {}, JSON.stringify(payload));
    }
  };

  // --- 4. 원격 그리기 (ID 기반 완벽 방어) ---
  const drawRemoteStroke = (stroke) => {
    // [에러 수정] 붓이 없으면 무시
    if (!contextRef.current) return;

    const ctx = contextRef.current;
    const { type, x, y, color, lineWidth, sender, strokeId } = stroke;

    const originalColor = ctx.strokeStyle;
    const originalWidth = ctx.lineWidth;

    ctx.strokeStyle = color || 'black';
    ctx.lineWidth = lineWidth || 2;

    // ★ [핵심 로직] ID가 바뀌었으면 무조건 선을 끊고 새로 시작
    // (START 패킷이 유실되어도, ID가 다르면 알아서 점프함)
    if (remoteLastStrokeIds.current[sender] !== strokeId) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      remoteLastStrokeIds.current[sender] = strokeId; // 새 ID 기억
    } 
    else {
      // ID가 같으면 계속 이어 그리기
      if (type === "MOVE") {
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }

    // END가 오면 ID 기억 삭제 (메모리 관리)
    if (type === "END") {
      delete remoteLastStrokeIds.current[sender];
    }

    ctx.strokeStyle = originalColor;
    ctx.lineWidth = originalWidth;
  };

  return (
    <div style={{ border: '1px solid #000', width: '800px', height: '600px', background: '#fff' }}>
      <canvas
        ref={canvasRef}
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={finishDrawing}
        onMouseLeave={finishDrawing}
        style={{ width: '100%', height: '100%', cursor: 'crosshair' }}
      />
    </div>
  );
};

export default Canvas;