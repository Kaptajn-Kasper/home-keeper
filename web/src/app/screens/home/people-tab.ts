import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import type { Home, NewInvitation } from '@home-keeper/shared';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { HomeFields } from '../../components/home-fields';
import { Problem } from '../../components/problem';
import { Action } from '../../services/action';
import { ApiService } from '../../services/api.service';
import { SessionService } from '../../services/session.service';
import { ShareService } from '../../services/share.service';

type Person = Home['people'][number];
type Invitation = Home['invitations'][number];

/** Who lives in the home, and its settings. */
@Component({
  selector: 'app-people-tab',
  imports: [DatePipe, HomeFields, Problem, TranslateModule],
  templateUrl: './people-tab.html',
})
export class PeopleTab {
  private readonly api = inject(ApiService);
  private readonly share = inject(ShareService);
  private readonly translate = inject(TranslateService);
  readonly session = inject(SessionService);

  readonly action = new Action();
  private readonly loaded = signal<Home | null>(null);
  /** Null until loaded. An answer about a home that is no longer shown is ignored. */
  readonly home = computed(() => (this.isShown(this.loaded()) ? this.loaded() : null));
  /** The newest, until another home is shown. */
  readonly invitation = signal<{ id: string; link: string } | null>(null);
  readonly copied = signal(false);
  private readonly fields = viewChild(HomeFields);

  constructor() {
    let shown: string | undefined;
    effect(() => {
      const id = this.session.home()?.id;
      if (id === shown) return;
      shown = id;
      untracked(() => {
        this.loaded.set(null);
        this.invitation.set(null);
        if (id) void this.load(id);
      });
    });
  }

  private async load(id: string): Promise<void> {
    await this.action.load(
      () => this.api.send<Home>('GET', `/homes/${id}`),
      () => this.isShown({ id }),
      (home) => this.loaded.set(home)
    );
  }

  invite(home: Home): void {
    void this.action.run(async () => {
      const { id, invitation } = await this.api.send<NewInvitation>('POST', `/homes/${home.id}/invitations`);
      if (!this.isShown(home)) return;
      this.copied.set(false);
      this.invitation.set({ id, link: `${location.origin}/invitation#${invitation}` });
      await this.load(home.id);
    });
  }

  cancel(home: Home, { id }: Invitation): void {
    void this.action.run(async () => {
      this.show(await this.api.send<Home>('DELETE', `/homes/${home.id}/invitations/${id}`));
      if (this.invitation()?.id === id) this.invitation.set(null);
    });
  }

  async copyLink(): Promise<void> {
    this.copied.set(await this.share.copy(this.invitation()!.link));
  }

  save(event: Event, home: Home): void {
    event.preventDefault();
    void this.action.run(async () => {
      this.show(await this.api.send<Home>('PATCH', `/homes/${home.id}`, this.fields()!.value()));
      await this.session.refresh();
    });
  }

  makeOwner(home: Home, person: Person): void {
    if (!this.confirm('HOME.CONFIRM_OWNER', person.name)) return;
    void this.action.run(async () => {
      this.show(await this.api.send<Home>('PUT', `/homes/${home.id}/owner`, { person: person.id }));
      await this.session.refresh();
    });
  }

  remove(home: Home, person: Person): void {
    if (!this.confirm('HOME.CONFIRM_REMOVE', person.name)) return;
    void this.action.run(async () => {
      await this.api.send('DELETE', `/homes/${home.id}/people/${person.id}`);
      this.show({ ...home, people: home.people.filter((p) => p.id !== person.id) });
    });
  }

  leave(home: Home): void {
    if (!this.confirm('HOME.CONFIRM_LEAVE', home.name)) return;
    void this.action.run(async () => {
      await this.api.send('DELETE', `/homes/${home.id}/people/${this.session.me()!.id}`);
      await this.session.refresh();
    });
  }

  delete(home: Home): void {
    if (!this.confirm('HOME.CONFIRM_DELETE', home.name)) return;
    void this.action.run(async () => {
      await this.api.send('DELETE', `/homes/${home.id}`);
      await this.session.refresh();
    });
  }

  private isShown(home: { id: string } | null): boolean {
    return home?.id === this.session.home()?.id;
  }

  private show(home: Home): void {
    if (this.isShown(home)) this.loaded.set(home);
  }

  private confirm(question: string, name: string): boolean {
    return window.confirm(this.translate.instant(question, { name }));
  }
}
