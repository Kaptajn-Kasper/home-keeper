import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ERROR_CODES, type Me } from '@home-keeper/shared';
import { provideTranslateService } from '@ngx-translate/core';
import da from '../assets/i18n/da.json';
import en from '../assets/i18n/en.json';
import { App } from './app';

describe('App', () => {
  const ME: Me = { id: 'a', name: 'Anna', language: 'en', recoveryCodesLeft: 8, homes: [] };

  function start() {
    localStorage.clear();
    window.scrollTo = () => {}; // jsdom has none
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideTranslateService(), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(App);
    const page = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };
    return { server: TestBed.inject(HttpTestingController), page, settle };
  }

  it('tells when the server cannot be reached, and tries again', async () => {
    const { server, page, settle } = start();
    server.expectOne('/api/me').error(new ProgressEvent('error'));
    await settle();
    expect(page.textContent).toContain('ERROR.offline');

    page.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    server.expectOne('/api/me').flush({ error: 'signed-out' }, { status: 401, statusText: '' });
    await settle();
    expect(page.textContent).toContain('WELCOME.SIGN_IN');
  });

  it("uses the person's own language", async () => {
    const { server, page, settle } = start();
    server.expectOne('/api/me').flush(ME);
    await settle();
    expect(page.textContent).toContain('HOME.NONE_TITLE');
    expect(document.documentElement.lang).toBe('en');
  });
});

describe('texts', () => {
  const keys = (texts: object) =>
    Object.entries(texts).flatMap(([group, t]) => Object.keys(t).map((k) => `${group}.${k}`));

  it('are the same in both languages, and explain every error', () => {
    expect(keys(da)).toEqual(keys(en));
    for (const code of ERROR_CODES) expect(da.ERROR[code]).toBeTruthy();
  });
});
