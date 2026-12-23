import { type JWTPayload, jwtVerify, SignJWT } from "jose";

const ALGORITHM = "HS256";

function encode(secret: string) {
  return new TextEncoder().encode(secret);
}

export async function signToken(
  secret: string,
  payload: JWTPayload,
  { expiresIn }: { expiresIn?: string } = {},
) {
  const jwt = new SignJWT(payload)
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuedAt();
  if (expiresIn) jwt.setExpirationTime(expiresIn);
  return await jwt.sign(encode(secret));
}

/** Resolves to the token's payload, or null if it is invalid or expired */
export async function verifyToken<T extends JWTPayload>(
  secret: string,
  token: string,
) {
  try {
    const { payload } = await jwtVerify<T>(token, encode(secret), {
      algorithms: [ALGORITHM],
    });
    return payload;
  } catch {
    return null;
  }
}
