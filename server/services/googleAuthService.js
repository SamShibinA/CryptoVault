import { OAuth2Client } from 'google-auth-library';

let oauthClient = null;

const getClient = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    const error = new Error('Google Sign-In is not configured on the server.');
    error.status = 500;
    throw error;
  }
  if (!oauthClient) {
    oauthClient = new OAuth2Client(clientId);
  }
  return { client: oauthClient, clientId };
};

export const verifyGoogleIdToken = async (idToken) => {
  if (!idToken || typeof idToken !== 'string') {
    const error = new Error('Google ID token is required.');
    error.status = 400;
    throw error;
  }

  const { client, clientId } = getClient();

  const ticket = await client.verifyIdToken({
    idToken,
    audience: clientId,
  });

  const payload = ticket.getPayload();

  if (!payload || !payload.sub || !payload.email) {
    const error = new Error('Invalid Google token payload.');
    error.status = 401;
    throw error;
  }

  if (!payload.email_verified) {
    const error = new Error('Google email address is not verified.');
    error.status = 401;
    throw error;
  }

  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    fullName: payload.name || payload.email.split('@')[0],
    avatar: payload.picture || '',
  };
};

