import { Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { ConnectionService } from '../../services/connection.service';
import { LanguageService } from '../../services/language.service';

@Component({
  selector: 'app-start-screen',
  imports: [TranslateModule],
  templateUrl: './start-screen.html',
  styleUrl: './start-screen.scss',
})
export class StartScreen {
  readonly connection = inject(ConnectionService);
  readonly language = inject(LanguageService);
}
