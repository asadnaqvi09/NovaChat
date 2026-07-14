import React from 'react';
import ThemeProvider from './ThemeProvider';
import SocketProvider from './SocketProvider';

export default function AppProviders({ children }) {
  return (
    <ThemeProvider>
      <SocketProvider>{children}</SocketProvider>
    </ThemeProvider>
  );
}
