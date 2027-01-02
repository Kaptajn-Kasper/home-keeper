import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { Me, NewHome, RecoveryCodes, SignUp } from '@home-keeper/shared';
import { ApiService, Failure } from './api.service';
import { LanguageService } from './language.service';
import { PasskeyService } from './passkey.service';
import { StorageService } from './storage.service';

const HOME_KEY = 'home-keeper-home';

export type ScreenState =
  | 'loading' | 'offline' | 'codes' | 'invitation' | 'welcome' | 'account' | 'home';

export type Tab = 'now' | 'year' | 'people';

/** Who is signed in, and what they should see. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(ApiService);
  private readonly passkeys = inject(PasskeyService);
  private readonly language = inject(LanguageService);
  private readonly storage = inject(StorageService);

  private readonly connection = signal<'loading' | 'offline' | 'ok'>('loading');
  private readonly chosenHome = signal(this.storage.read(HOME_KEY));

  readonly me = signal<Me | null>(null);
  /** Secret from an invitation link. It stays in the address until used, so a reload keeps it. */
  readonly invitation = signal(readInvitation());
  /** New recovery codes, until the person has saved them. */
  readonly recoveryCodes = signal<string[]>([]);
  readonly accountOpen = signal(false);
  readonly tab = signal<Tab>('now');
  /** Signed in with a recovery code, so probably in need of a new passkey. */
  readonly recovered = signal(false);

  /** One home is shown at a time, for people with more than one. */
  readonly home = computed(() => {
    const homes = this.me()?.homes ?? [];
    return homes.find((h) => h.id === this.chosenHome()) ?? homes.at(0);
  });

  readonly screen = computed<ScreenState>(() => {
    if (this.connection() !== 'ok') return this.connection() as 'loading' | 'offline';
    if (this.recoveryCodes().length > 0) return 'codes';
    if (this.invitation()) return 'invitation';
    if (!this.me()) return 'welcome';
    return this.accountOpen() ? 'account' : 'home';
  });

  /** Whether there is something before what is shown: the home before the account, and “Now” before the other tabs. */
  readonly canGoBack = computed(
    () => this.screen() === 'account' || (this.screen() === 'home' && this.tab() !== 'now')
  );

  constructor() {
    window.addEventListener('hashchange', () => this.invitation.set(readInvitation()));
    effect(() => {
      if (this.api.signedOut() > 0) untracked(() => this.forget());
    });
  }

  async load(): Promise<void> {
    this.connection.set('loading');
    try {
      this.enter(await this.api.send<Me>('GET', '/me'));
    } catch (e) {
      const signedOut = e instanceof Failure && e.problem === 'signed-out';
      this.connection.set(signedOut ? 'ok' : 'offline');
    }
  }

  async signUp(name: string, home?: NewHome): Promise<void> {
    const { recoveryCodes } = await this.passkeys.create<RecoveryCodes>('/auth/sign-up', {
      invitation: this.invitation(), name, language: this.language.current(), home,
    } satisfies SignUp);
    this.recoveryCodes.set(recoveryCodes);
    this.dropInvitation();
    await this.refresh();
  }

  async signIn(): Promise<void> {
    this.enter(await this.passkeys.use<Me>('/auth/sign-in'));
  }

  async recover(code: string): Promise<void> {
    this.enter(await this.api.send<Me>('POST', '/auth/recover', { code }));
    this.recovered.set(true);
    this.accountOpen.set(true);
  }

  async acceptInvitation(home?: NewHome): Promise<void> {
    const before = new Set(this.me()?.homes.map((h) => h.id));
    const me = await this.api.send<Me>('POST', '/invitations/accept', { invitation: this.invitation(), home });
    this.me.set(me);
    this.chooseHome(me.homes.find((h) => !before.has(h.id))!.id);
    // With a code there is no passkey on this device yet, and the account is where to make one
    this.accountOpen.set(this.recovered());
    this.tab.set('now');
    this.dropInvitation();
  }

  goBack(): void {
    if (this.accountOpen()) this.accountOpen.set(false);
    else this.tab.set('now');
  }

  dropInvitation(): void {
    history.replaceState(null, '', '/');
    this.invitation.set('');
  }

  chooseHome(id: string): void {
    this.chosenHome.set(id);
    this.storage.write(HOME_KEY, id);
  }

  async refresh(): Promise<void> {
    this.me.set(await this.api.send<Me>('GET', '/me'));
  }

  async toggleLanguage(): Promise<void> {
    this.language.toggle();
    if (!this.me()) return;
    this.me.set(await this.api.send<Me>('PATCH', '/me', { language: this.language.current() }));
  }

  async signOut(): Promise<void> {
    await this.api.send('POST', '/auth/sign-out');
    this.forget();
  }

  /** What to do when nobody is signed in any more. */
  forget(): void {
    this.me.set(null);
    this.accountOpen.set(false);
    this.tab.set('now');
    this.recovered.set(false);
  }

  private enter(me: Me): void {
    this.me.set(me);
    if (me.language !== this.language.current()) this.language.toggle();
    this.connection.set('ok');
  }
}

function readInvitation(): string {
  return location.pathname === '/invitation' ? location.hash.slice(1) : '';
}
