import { useSocketContext } from '../app/providers/SocketProvider';

export function useSocket() {
  return useSocketContext();
}

export default useSocket;
