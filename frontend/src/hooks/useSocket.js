
import { useEffect, useState } from "react";
import { io } from "socket.io-client";

function useSocket() {
  const [socket, setSocket] = useState(null);
  const [syncStatus, setSyncStatus] = useState("disconnected");

  useEffect(() => {
    const newSocket = io(
  import.meta.env.VITE_SERVER_URL || window.location.origin,
  {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: Infinity,
      reconnectionDelayMax: 5000,
      transports: ["websocket", "polling"],
      timeout: 20000,
      forceNew: false,
      autoConnect: false,
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, []);

  return {
    socket,
    syncStatus,
    setSyncStatus,
  };
}

export default useSocket;
