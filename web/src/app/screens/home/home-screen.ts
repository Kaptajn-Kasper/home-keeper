import { Component, effect, inject, signal, untracked, viewChild } from '@angular/core';
import type { Home, NewInvitation } from '@home-keeper/shared';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Header } from '../../components/header';
import { HomeFields } from '../../components/home-fields';
import { Problem } from '../../components/problem';
import { Action } from '../../services/action';
import { ApiService } from '../../services/api.service';
import { SessionService } from '../../services/session.service';
import { ShareService } from '../../services/share.service';

type Person = Home['people'][number];

@Component({
  selector: 'app-home-screen',
  imports: [Header, HomeFields, Problem, TranslateModule],
  templateUrl: './home-screen.html',
  styleUrl: './home-screen.scss',
})
export class HomeScreen {
  private readonly api = inject(ApiService);
  private readonly share = inject(ShareService);
  private readonly translate = inject(TranslateService);
  readonly session = inject(SessionService);

  readonly action = new Action();
  readonly home = signal<Home | null>(null);
  readonly invitationLink = signal('');
  readonly copied = signal(false);
  private readonly fields = viewChild(HomeFields);

  constructor() {
    let shown: string | undefined;
    effect(() => {
      const id = this.session.home()?.id;
      if (id === shown) return;
      shown = id;
      untracked(() => {
        this.home.set(null);
        this.invitationLink.set('');
        if (id) void this.action.run(async () => this.home.set(await this.api.send<Home>('GET', `/homes/${id}`)));
      });
    });
  }

  invite(home: Home): void {
    void this.action.run(async () => {
      const { invitation } = await this.api.send<NewInvitation>('POST', `/homes/${home.id}/invitations`);
      this.copied.set(false);
      this.invitationLink.set(`${location.origin}/invitation#${invitation}`);
    });
  }

  async copyLink(): Promise<void> {
    this.copied.set(await this.share.copy(this.invitationLink()));
  }

  save(event: Event, home: Home): void {
    event.preventDefault();
    void this.action.run(async () => {
      this.home.set(await this.api.send<Home>('PATCH', `/homes/${home.id}`, this.fields()!.value()));
      await this.session.refresh();
    });
  }

  makeOwner(home: Home, person: Person): void {
    if (!this.confirm('HOME.CONFIRM_OWNER', person.name)) return;
    void this.action.run(async () => {
      this.home.set(await this.api.send<Home>('PUT', `/homes/${home.id}/owner`, { person: person.id }));
      await this.session.refresh();
    });
  }

  remove(home: Home, person: Person): void {
    if (!this.confirm('HOME.CONFIRM_REMOVE', person.name)) return;
    void this.action.run(async () => {
      await this.api.send('DELETE', `/homes/${home.id}/people/${person.id}`);
      this.home.set({ ...home, people: home.people.filter((p) => p.id !== person.id) });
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

  private confirm(question: string, name: string): boolean {
    return window.confirm(this.translate.instant(question, { name }));
  }
}
