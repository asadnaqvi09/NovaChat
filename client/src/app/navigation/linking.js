export const linking = {
  prefixes: ['novachat://', 'https://novachat.app'],
  config: {
    screens: {
      HomeTabs: {
        screens: {
          Chats: 'chats',
          Status: 'status',
          Calls: 'calls',
        },
      },
      Chat: 'chat/:chatId',
      StatusViewer: 'status/:userId',
      CallStack: {
        screens: {
          IncomingCall: 'call/:callId',
        },
      },
      Settings: 'settings',
    },
  },
};
