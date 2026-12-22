import { Action, CodeEntry, Icon, Item, Screen, Transfer, Workspace } from './PreviewScreen';

interface Props {
  step: number;
  advance: () => void;
  production: boolean;
  running: boolean;
}

export function Sessions({ step, advance }: Props) {
  return (
    <Screen step={step} section="Sessions">
      <>
        <div className="text-center font-medium">Authenticator code</div>
        <CodeEntry />
        <Action onClick={advance}>Confirm sign-in</Action>
      </>
      <>
        <Item icon="device" title="Chrome on macOS" detail="Current session">
          <Icon name="check" />
        </Item>
        <Item icon="key" title="Refresh token" detail="Version 01 · Active" />
        <Action onClick={advance}>Refresh session</Action>
      </>
      <>
        <Transfer from="Token 01" to="Token 02" left="key" right="lock" />
        <Item icon="check" title="New token issued" detail="Token 01 is no longer valid." />
        <Action onClick={advance}>Simulate token reuse</Action>
      </>
      <>
        <Item icon="alert" title="Security alert" detail="A replaced token was used again." />
        <Item icon="lock" title="Chrome on macOS" detail="Signed out · Sign in again to continue" />
      </>
    </Screen>
  );
}

export function Verification({ step, advance, running }: Props) {
  return (
    <Screen step={step} section="Identity">
      <>
        <div className="font-medium">Email address</div>
        <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 shadow-xs">
          alex@example.com
        </div>
        <div className="font-medium">Password</div>
        <div className="flex items-center justify-between rounded-lg border border-blue-400 bg-white px-3 py-2 ring-2 ring-blue-100">
          <span className="tracking-widest">••••••••••</span>
          <Icon name="lock" />
        </div>
        <Action onClick={advance}>Sign in to Studio</Action>
      </>
      <>
        <Transfer from="Axum" to="Argon2id" left="server" right="lock" />
        <Item icon="code" title="Password verification" detail="Checking the stored hash">
          <span
            data-running={running}
            className="size-4 rounded-full border-2 border-blue-100 border-t-blue-600 motion-safe:data-[running=true]:animate-spin"
          />
        </Item>
      </>
      <>
        <Item icon="check" title="Identity verified" detail="Alex Morgan" />
        <Item icon="team" title="Studio" detail="Workspace member" />
        <Action onClick={advance}>Open workspace</Action>
      </>
      <Workspace />
    </Screen>
  );
}

export function Keys({ step, advance }: Props) {
  return (
    <Screen step={step} section="Signing keys">
      <>
        <Item icon="key" title="key_02" detail="ES256 · Current signing key" />
        <Item icon="lock" title="key_01" detail="Revoked" />
        <Action onClick={advance}>Publish new key</Action>
      </>
      <>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <Icon name="code" />
          Public JWKS
        </div>
        <pre className="rounded-lg bg-zinc-900 p-3 text-[11px] leading-5 whitespace-pre-wrap text-zinc-100">
          {'{ "keys": [\n  { "kid": "key_02" },\n  { "kid": "key_03" }\n] }'}
        </pre>
        <Action onClick={advance}>Switch to key_03</Action>
      </>
      <>
        <Transfer from="key_02" to="key_03" left="key" right="key" />
        <Item icon="check" title="Both keys verify tokens" detail="Only key_03 signs new tokens." />
        <Action onClick={advance}>Skip to token expiry</Action>
      </>
      <>
        <Item icon="check" title="key_03" detail="Active signing key" />
        <Item icon="lock" title="Rotation history" detail="key_02 retired after token expiry" />
      </>
    </Screen>
  );
}

export function Environment({ step, advance, production }: Props) {
  const workspace = production ? 'Studio' : 'Sandbox';
  return (
    <Screen step={step} section="Environments">
      <>
        <Item
          icon="code"
          title="/v1/client"
          detail={production ? 'Production key' : 'Development key'}
        />
        <Item icon="server" title="/v1/backend" detail={workspace} />
        <Item icon="team" title="/v1/control" detail="Roles and permissions" />
      </>
      <>
        <Transfer from="Client" to={workspace} left="device" right="server" />
        <Item
          icon="key"
          title={production ? 'Live key' : 'Test key'}
          detail="Environment selected"
        />
        <Action onClick={advance}>Load users</Action>
      </>
      <>
        <Item icon="user" title="Alex Morgan" detail={workspace} />
        <Item
          icon="lock"
          title={production ? 'Sandbox hidden' : 'Studio hidden'}
          detail="Separate user directory"
        />
        <Action onClick={advance}>Check role</Action>
      </>
      <Workspace name={workspace} role={production ? 'Member' : 'Developer'} />
    </Screen>
  );
}

export function Events({ step, advance }: Props) {
  return (
    <Screen step={step} section="Webhooks">
      <>
        <Item icon="user" title="Alex Morgan" detail="New user" />
        <Item icon="server" title="Event outbox" detail="user.created" />
        <Action onClick={advance}>Deliver webhook</Action>
      </>
      <>
        <Transfer from="Outbox" to="Endpoint" left="server" right="code" />
        <pre className="rounded-lg bg-zinc-900 p-3 font-mono text-[11px] leading-5 whitespace-pre-wrap text-zinc-100">
          {'POST /hooks\nHMAC-SHA256\n{ "type": "user.created" }'}
        </pre>
      </>
      <>
        <Item icon="alert" title="503 Service unavailable" detail="Retry limit reached" />
        <Item icon="server" title="Dead-letter queue" detail="1 pending event" />
        <Action onClick={advance}>Retry delivery</Action>
      </>
      <>
        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 font-medium">
            <span>Delivery history</span>
            <Icon name="server" />
          </div>
          {['Initial request', 'Last retry', 'Manual replay'].map((attempt, i) => (
            <div
              key={attempt}
              className="flex items-center justify-between border-b border-zinc-100 px-3 py-2.5 text-[11px] last:border-0"
            >
              <span>{attempt}</span>
              {i === 2 ? (
                <span className="flex items-center gap-1 font-mono text-emerald-700 motion-safe:translate-y-1 motion-safe:opacity-0 motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:group-data-[open=true]/screen:translate-y-0 motion-safe:group-data-[open=true]/screen:opacity-100 motion-safe:group-data-[open=true]/screen:delay-150">
                  <Icon name="check" />
                  200 OK
                </span>
              ) : (
                <span className="font-mono text-amber-700">503</span>
              )}
            </div>
          ))}
        </div>
      </>
    </Screen>
  );
}
