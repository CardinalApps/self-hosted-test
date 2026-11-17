/*
 * A sign-in this server turned down on purpose. Its message is fixed text meant for the person
 * signing in, so it is the only kind of error the sign-in endpoints repeat to an unauthenticated
 * caller. Any other error may carry database or library detail, and is answered generically.
 */
export class LoginRefusal extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LoginRefusal'
  }
}
