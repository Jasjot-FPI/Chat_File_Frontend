import { LoginForm } from '../../components/auth/LoginForm';
import { pageMetadata } from '../../constants/metadata';

export const metadata = pageMetadata.login;

export default function LoginPage() {
  return <LoginForm />;
}
