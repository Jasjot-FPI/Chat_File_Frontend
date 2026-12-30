import { ForgotPasswordForm } from '../../components/auth/ForgotPasswordForm';
import { pageMetadata } from '../../constants/metadata';

export const metadata = pageMetadata.forgotPassword;

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
