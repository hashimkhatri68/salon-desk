import { Redirect } from 'expo-router';

/** Google sign-in returns to salondesk://auth-callback; the sign-in code reads the tokens, so just go home. */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
