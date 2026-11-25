import { Redirect } from 'expo-router';
import { WorldDashboard } from '../../components/WorldDashboard';
import { useSession } from '../../state/SessionProvider';

export default function Growth() {
  const { mode } = useSession();
  return mode === 'api' ? <WorldDashboard growth /> : <Redirect href="/" />;
}
