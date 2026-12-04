import type { User } from '@openfort/openfort-js'

export async function resolvePostAuthUser(
  updateUser: (user?: User) => Promise<User | null>,
  fallbackUser: User | undefined,
  settleStale: () => boolean
): Promise<{ user?: User; stale: boolean }> {
  const fetchedUser = await updateUser()
  if (settleStale()) return { stale: true }
  if (fetchedUser) return { user: fetchedUser, stale: false }
  if (!fallbackUser) return { user: undefined, stale: false }
  const published = (await updateUser(fallbackUser)) ?? fallbackUser
  if (settleStale()) return { stale: true }
  return { user: published, stale: false }
}
