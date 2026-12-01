import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './hooks/useSocket';
import { AppRoutes } from './routes/AppRoutes';

export function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <AppRoutes />
      </SocketProvider>
    </AuthProvider>
  );
}
