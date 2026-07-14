import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  activeCall: null,
  incomingCall: null,
  callStatus: 'idle',
  muted: false,
  cameraOff: false,
  speakerOn: true,
  webrtcReady: false,
  peerSignals: [],
};

const callSlice = createSlice({
  name: 'call',
  initialState,
  reducers: {
    setIncomingCall(state, action) {
      state.incomingCall = action.payload;
      state.callStatus = 'ringing';
    },
    setActiveCall(state, action) {
      state.activeCall = action.payload;
      state.incomingCall = null;
      state.callStatus = action.payload ? 'connecting' : 'idle';
    },
    setCallStatus(state, action) {
      state.callStatus = action.payload;
    },
    setMuted(state, action) {
      state.muted = Boolean(action.payload);
    },
    setCameraOff(state, action) {
      state.cameraOff = Boolean(action.payload);
    },
    setSpeakerOn(state, action) {
      state.speakerOn = Boolean(action.payload);
    },
    setWebrtcReady(state, action) {
      state.webrtcReady = Boolean(action.payload);
    },
    pushPeerSignal(state, action) {
      state.peerSignals.push(action.payload);
      if (state.peerSignals.length > 40) {
        state.peerSignals = state.peerSignals.slice(-40);
      }
    },
    clearPeerSignals(state) {
      state.peerSignals = [];
    },
    clearCall(state) {
      state.activeCall = null;
      state.incomingCall = null;
      state.callStatus = 'idle';
      state.muted = false;
      state.cameraOff = false;
      state.speakerOn = true;
      state.peerSignals = [];
    },
  },
});

export const {
  setIncomingCall,
  setActiveCall,
  setCallStatus,
  setMuted,
  setCameraOff,
  setSpeakerOn,
  setWebrtcReady,
  pushPeerSignal,
  clearPeerSignals,
  clearCall,
} = callSlice.actions;

export default callSlice.reducer;
