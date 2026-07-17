import React from 'react';
import ThemeProvider from './ThemeProvider';
import SocketProvider from './SocketProvider';
import AppShell from '../../components/layout/AppShell';

export default function AppProviders({ children }) {
  return (
    <ThemeProvider>
      <AppShell>
        <SocketProvider>{children}</SocketProvider>
      </AppShell>
    </ThemeProvider>
  );
}
