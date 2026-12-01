import { useState } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { ArrowLeftIcon, Icon } from '@cardinalapps/branding/icon'
import { LocalSignIn } from '@cardinalapps/branding/sign-in'

export type CredentialsFormWords = {
  username: string,
  password: string,
  signIn: string,
  signingIn: string,
  usernameRequired: string,
  back: string,
}

export type CredentialsFormProps = {
  words: CredentialsFormWords,
  // A remembered account's username, already filled in.
  defaultUsername?: string,
  submitting?: boolean,
  // The server's refusal, whole.
  error?: string,
  onSubmit: (credentials: { username: string, password: string }) => void,
  onBack?: () => void,
}

/**
 * A local account's username and password, on branding's sign-in form. The one rule it enforces
 * itself is the server's: a username is required, and a password may be empty.
 */
export const CredentialsForm = ({ words, defaultUsername, submitting, error, onSubmit, onBack }: CredentialsFormProps) => {
  const [missingName, setMissingName] = useState(false)

  return (
    <div className="flex flex-col gap-s" data-testid="credentials-form">
      {onBack && (
        <Button intent="ghost" size="sm" className="self-start" onClick={onBack} data-testid="credentials-back">
          <Icon icon={ArrowLeftIcon} />
          {words.back}
        </Button>
      )}
      <LocalSignIn
        defaultName={defaultUsername}
        submitting={submitting}
        error={missingName ? words.usernameRequired : error}
        autoFocus
        words={{ username: words.username, password: words.password, signIn: words.signIn, signingIn: words.signingIn }}
        onSubmit={({ name, password }) => {
          const username = name.trim()
          setMissingName(!username)
          if (username) {
            onSubmit({ username, password })
          }
        }}
      />
    </div>
  )
}
