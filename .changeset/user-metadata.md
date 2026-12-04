---
'@openfort/react': minor
---

Added `user.metadata` to the user that `useUser` returns: the custom data your backend sets on the user with your secret key. Requires `@openfort/openfort-js` 2.8.0, which adds `metadata` to `User`. Email and password sign-in/sign-up, email OTP, phone OTP (sign-in and link), and guest sign-up now hydrate the user from `client.user.get()` after authentication (falling back to the auth-response user if `/me` transiently fails), and concurrent in-session `updateUser()` refreshes resolve to the latest user rather than returning `null`.
