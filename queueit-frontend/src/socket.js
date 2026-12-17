import { useEffect } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api$/, '');

let socket = null;
const getSocket = () => {
  if (!socket) {
    socket = io(SOCKET_URL, { autoConnect: true, reconnection: true, transports: ['websocket', 'polling'] });
  }
  return socket;
};

// Joins a room for the lifetime of the component and listens for one event.
// Falls back gracefully — callers keep their own polling as a safety net.
export function useSocketRoom(room, event, handler) {
  useEffect(() => {
    if (!room) return undefined;
    const s = getSocket();
    const join = () => s.emit('join', room);
    s.on('connect', join);
    if (s.connected) join();
    if (event && handler) s.on(event, handler);
    return () => {
      s.off('connect', join);
      if (s.connected) s.emit('leave', room);
      if (event && handler) s.off(event, handler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, event]);
}

export default getSocket;
