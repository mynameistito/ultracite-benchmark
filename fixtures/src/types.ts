export type User = {
  id: number
  name: string
  email: string
}

export function createUser(name: string, email: string): User {
  return {
    id: Math.random(),
    name: name,
    email: email,
  }
}

export function isAdmin(user: User): boolean {
  return user.email.endsWith("@admin.com")
}
