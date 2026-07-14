import { stopWebrtcSession } from './webrtcSession';
import { stopWebrtcMeshSession } from './webrtcMeshSession';

export async function stopAllCallMedia() {
  await Promise.all([
    stopWebrtcSession().catch(() => {}),
    stopWebrtcMeshSession().catch(() => {}),
  ]);
}

export default stopAllCallMedia;
