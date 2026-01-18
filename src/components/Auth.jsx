import { useState } from 'react';
import client from '../api/client';

const Auth = ({ onLogin }) => {
  const [form, setForm] = useState({ loginId: '', password: '', nickname: '' });

  // 입력값 변경 처리
  const onChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  // 회원가입 요청
  const handleJoin = async () => {
    try {
      await client.post('/api/members/join', form);
      alert("가입 성공! 이제 로그인하세요.");
    } catch (e) {
      alert("가입 실패: " + (e.response?.data || e.message));
    }
  };

  // 로그인 요청
  const handleLogin = async () => {
    try {
      const res = await client.post('/api/members/login', {
        loginId: form.loginId,
        password: form.password
      });
      // 상위 컴포넌트(App.jsx)에 토큰 전달
      onLogin(res.data.token);
    } catch (e) {
      alert("로그인 실패: " + (e.response?.data || e.message));
    }
  };

  return (
    <div style={{ border: '1px solid black', padding: '10px', margin: '10px 0' }}>
      <h3>인증 (Auth)</h3>
      <div>
        <input name="loginId" placeholder="ID" onChange={onChange} />
        <input name="password" type="password" placeholder="PW" onChange={onChange} />
        <input name="nickname" placeholder="Nickname (가입시만)" onChange={onChange} />
      </div>
      <div style={{ marginTop: '5px' }}>
        <button onClick={handleLogin}>로그인</button>
        <button onClick={handleJoin} style={{ marginLeft: '10px' }}>회원가입</button>
      </div>
    </div>
  );
};

export default Auth;