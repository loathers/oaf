import { type JWTPayload, jwtVerify, SignJWT } from "jose";

import { config } from "../config.ts";

const ALGORITHM = "HS256";

function secret() {
  return new TextEncoder().encode(config.SALT);
}

export async function signToken(
  payload: JWTPayload,
  { expiresIn }: { expiresIn?: string } = {},
) {
  const jwt = new SignJWT(payload)
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuedAt();
  if (expiresIn) jwt.setExpirationTime(expiresIn);
  return await jwt.sign(secret());
}

/** Resolves to the token's payload, or null if it is invalid or expired */
export async function verifyToken<T extends JWTPayload>(token: string) {
  try {
    const { payload } = await jwtVerify<T>(token, secret(), {
      algorithms: [ALGORITHM],
    });
    return payload;
  } catch {
    return null;
  }
}
