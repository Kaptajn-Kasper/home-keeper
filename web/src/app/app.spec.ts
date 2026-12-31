import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { App } from './app';

describe('App', () => {
  it('tells when the server cannot be reached, and tries again', () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideTranslateService(), provideHttpClient(), provideHttpClientTesting()],
    });
    const server = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(App);
    const page = fixture.nativeElement as HTMLElement;

    server.expectOne('/api/health').error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(page.textContent).toContain('CONNECTION.FAILED');

    page.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    server.expectOne('/api/health').flush({ status: 'ok' });
    fixture.detectChanges();
    expect(page.textContent).not.toContain('CONNECTION.FAILED');
    expect(page.textContent).toContain('START.SOON');
  });
});
