import { Action, CodeEntry, Icon, Item, Screen, Transfer, Workspace } from './PreviewScreen';
import { BrandFill } from './StackTile';

export function SignInScreens({
  selected,
  step,
  advance
}: {
  selected: string;
  step: number;
  advance: () => void;
}) {
  const provider = selected === 'Google' || selected === 'GitHub';
  return (
    <Screen step={step + 1}>
      <>
        <div className="text-center">
          <span className="mx-auto mb-2 grid size-9 place-items-center rounded-full bg-blue-100 text-sm font-medium text-blue-800">
            AM
          </span>
          <p className="font-semibold text-zinc-950">Sign in to Studio</p>
          <p className="mt-1 text-zinc-600">alex@example.com</p>
        </div>
        <Action onClick={advance}>Continue with {selected}</Action>
      </>
      {provider ? (
        <>
          <div className="flex items-center gap-2 font-medium">
            <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24">
              <BrandFill icon={selected === 'Google' ? 'google' : 'github'} />
            </svg>
            {selected} accounts
          </div>
          <Item icon="user" title="Alex Morgan" detail="alex@example.com" />
          <Action onClick={advance}>Continue as Alex</Action>
        </>
      ) : selected === 'PKCE' ? (
        <>
          <Transfer left="device" right="server" from="Client" to="Signet" />
          <Item icon="lock" title="Code challenge" detail="S256 · Verifier kept on device" />
        </>
      ) : selected === 'TOTP' ? (
        <>
          <Item icon="phone" title="Authenticator" detail="Studio · Alex Morgan" />
          <div className="text-center font-mono text-2xl tracking-widest">482 916</div>
          <Action onClick={advance}>Use this code</Action>
        </>
      ) : (
        <>
          <Item icon="user" title="Profile" detail="Name and profile image" />
          <Item icon="mail" title="Email address" detail="alex@example.com" />
          <Action onClick={advance}>Review access</Action>
        </>
      )}
      {selected === 'PKCE' ? (
        <>
          <Item icon="code" title="Redirect to app" detail="/callback?code=••••••" />
          <Transfer left="key" right="lock" from="Verifier" to="Token API" />
          <Action onClick={advance}>Exchange code</Action>
        </>
      ) : selected === 'TOTP' ? (
        <>
          <div className="text-center font-medium">Authenticator code</div>
          <CodeEntry />
          <Action onClick={advance}>Verify code</Action>
        </>
      ) : (
        <>
          <div className="font-medium">Allow Studio to read</div>
          <Item icon="user" title="Name and email">
            <Icon name="check" />
          </Item>
          <Action onClick={advance}>Allow access</Action>
        </>
      )}
      {selected === 'PKCE' ? (
        <>
          <Item icon="check" title="Access token" detail="Issued to Studio" />
          <Item icon="key" title="ID token" detail="Identity verified" />
        </>
      ) : selected === 'Consent' ? (
        <>
          <Item icon="check" title="Studio connected" detail="Alex Morgan" />
          <Item icon="lock" title="Approved scopes" detail="openid · profile · email" />
        </>
      ) : (
        <Workspace />
      )}
    </Screen>
  );
}
