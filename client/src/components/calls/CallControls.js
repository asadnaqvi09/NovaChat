import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { PhoneOff, Mic, MicOff, Video, VideoOff, Volume2 } from 'lucide-react-native';

function ControlButton({ onPress, bg, children, label }) {
  return (
    <Pressable onPress={onPress} className="items-center" accessibilityLabel={label}>
      <View
        className="h-14 w-14 items-center justify-center rounded-full"
        style={{ backgroundColor: bg }}
      >
        {children}
      </View>
    </Pressable>
  );
}

export default function CallControls({
  muted = false,
  cameraOff = false,
  speakerOn = true,
  showVideoToggle = false,
  onToggleMute,
  onToggleCamera,
  onToggleSpeaker,
  onEnd,
}) {
  return (
    <View className="w-full flex-row items-center justify-evenly px-4 pb-10 pt-4">
      <ControlButton
        label={muted ? 'Unmute' : 'Mute'}
        bg="rgba(255,255,255,0.14)"
        onPress={onToggleMute}
      >
        {muted ? <MicOff color="#F9FAFB" size={22} /> : <Mic color="#F9FAFB" size={22} />}
      </ControlButton>

      {showVideoToggle ? (
        <ControlButton
          label={cameraOff ? 'Camera on' : 'Camera off'}
          bg="rgba(255,255,255,0.14)"
          onPress={onToggleCamera}
        >
          {cameraOff ? (
            <VideoOff color="#F9FAFB" size={22} />
          ) : (
            <Video color="#F9FAFB" size={22} />
          )}
        </ControlButton>
      ) : null}

      <ControlButton
        label={speakerOn ? 'Speaker on' : 'Speaker off'}
        bg="rgba(255,255,255,0.14)"
        onPress={onToggleSpeaker}
      >
        <Volume2 color={speakerOn ? '#22C55E' : '#F9FAFB'} size={22} />
      </ControlButton>

      <ControlButton label="End call" bg="#EF4444" onPress={onEnd}>
        <PhoneOff color="#FFFFFF" size={22} />
      </ControlButton>
    </View>
  );
}
