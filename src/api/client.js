import axios from 'axios';

// 백엔드 주소 (로컬)
const baseURL = 'https://hsh-server.com';

const client = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// [핵심] 요청 낚아채서 토큰 집어넣기 (Interceptor)
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default client;