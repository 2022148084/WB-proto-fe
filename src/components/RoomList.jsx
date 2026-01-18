import { useState, useEffect } from 'react';
import client from '../api/client';

const RoomList = ({ onJoinRoom }) => {
  const [rooms, setRooms] = useState([]);
  const [title, setTitle] = useState('');

  // 방 목록 불러오기
  const fetchRooms = async () => {
    try {
      const res = await client.get('/api/rooms');
      setRooms(res.data);
    } catch (e) {
      alert("방 목록 로드 실패");
    }
  };

  // 처음 렌더링될 때 목록 가져옴
  useEffect(() => {
    fetchRooms();
  }, []);

  // 방 만들기
  const createRoom = async () => {
    if (!title) return;
    try {
      await client.post('/api/rooms', { title });
      setTitle('');
      fetchRooms(); // 목록 갱신
    } catch (e) {
      alert("방 생성 실패");
    }
  };

  return (
    <div style={{ border: '1px solid green', padding: '10px' }}>
      <h3>대기실 (Room List)</h3>
      
      {/* 방 생성기 */}
      <div style={{ marginBottom: '10px' }}>
        <input 
          placeholder="방 제목 입력" 
          value={title} 
          onChange={(e) => setTitle(e.target.value)} 
        />
        <button onClick={createRoom}>방 만들기</button>
        <button onClick={fetchRooms}>새로고침</button>
      </div>

      {/* 방 목록 리스트 */}
      <ul>
        {rooms.map((room) => (
          <li key={room.roomId} style={{ marginBottom: '5px' }}>
            <span>[{room.roomId}번] {room.title} (방장: {room.hostNickname}) </span>
            <button onClick={() => onJoinRoom(room.roomId)}>입장하기</button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default RoomList;