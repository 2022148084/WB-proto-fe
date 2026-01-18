import { useState, useEffect } from 'react';
import Auth from './components/Auth';
import RoomList from './components/RoomList';
import Canvas from './components/Canvas';
import SignalingLog from './components/SignalingLog';
import VoiceChat from './components/VoiceChat';

// JWT 토큰에서 사용자 ID(sub)를 꺼내는 헬퍼 함수
const getUserIdFromToken = (token) => {
  if (!token) return null;
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    
    const parsed = JSON.parse(jsonPayload);
    
    // ★ [Step 2] 토큰 내용 콘솔에 찍어보기 (개발자 도구 확인용)
    console.log("🔍 JWT Payload:", parsed); 

    // 만약 parsed.sub가 없다면 로그를 보고 parsed.username 등으로 바꿔야 함
    return parsed.sub; 
  } catch (e) {
    console.error("토큰 파싱 실패:", e);
    return null;
  }
};

function App() {
  const [token, setToken] = useState(localStorage.getItem('accessToken'));
  const [myId, setMyId] = useState(null);
  const [roomId, setRoomId] = useState(null);

  useEffect(() => {
    if (token) {
      const userId = getUserIdFromToken(token);
      
      // ★ 아이디가 제대로 추출됐는지 확인
      if (!userId) console.error("⚠️ 토큰에서 ID 추출 실패! (sub 필드 없음?)");
      else console.log("✅ 로그인된 ID:", userId);

      setMyId(userId);
      localStorage.setItem('accessToken', token);
    } else {
      setMyId(null);
      localStorage.removeItem('accessToken');
    }
  }, [token]);

  const isLoggedIn = !!token;

  const handleLogout = () => {
    setToken(null);
    setRoomId(null);
    alert("로그아웃 되었습니다.");
  };

  return (
    <div style={{ padding: '10px', maxWidth: '1200px', margin: '0 auto' }}>
      <h1>BE테스팅용</h1>
      
      <div style={{padding: '10px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>
          상태: {isLoggedIn ? `🟢 로그인됨 (${myId})` : '🔴 미로그인'}
        </span>
        {isLoggedIn && (
          <button onClick={handleLogout} style={{ background: '#ff4444', color: 'white', border: 'none', padding: '5px 10px', cursor: 'pointer' }}>
            로그아웃
          </button>
        )}
      </div>

      <hr />

      {!isLoggedIn && (
        <Auth onLogin={(newToken) => setToken(newToken)} />
      )}

      {isLoggedIn && !roomId && (
        <RoomList onJoinRoom={(id) => setRoomId(id)} />
      )}

      {/* 3. 게임 룸 */}
      {roomId && myId && (
        <div style={{ border: '2px solid red', padding: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
            <h2>{roomId}번 방 입장 중</h2>
            <button onClick={() => setRoomId(null)} style={{ height: '40px' }}>
              방 나가기 (뒤로가기)
            </button>
          </div>

          {/* VoiceChat에는 잘 넘겨주고 계셨음 (OK) */}
          <VoiceChat roomId={roomId} token={token} myId={myId} />
          
          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
            <div style={{ border: '2px solid black' }}>
              <h3 style={{ margin: '5px' }}>필기 영역</h3>
              <Canvas roomId={roomId} token={token} myId={myId} />
            </div>

            <div style={{ border: '2px solid blue', width: '300px', flexGrow: 1 }}>
              <h3 style={{ margin: '5px' }}>시그널링 상태</h3>
              {/* 🔥 [수정 완료] 여기에 myId={myId}가 빠져 있었습니다! */}
              <SignalingLog roomId={roomId} token={token} myId={myId} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;