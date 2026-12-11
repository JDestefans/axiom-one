import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider } from '../src/session';
import { useTheme } from '../src/ui';

export default function Layout() {
  const theme=useTheme();
  return <SessionProvider>
    <StatusBar style="auto" />
    <Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:theme.background}}}/>
  </SessionProvider>;
}
