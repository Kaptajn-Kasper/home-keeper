import { Component, inject } from '@angular/core';
import { StartScreen } from './screens/start/start-screen';
import { ConnectionService } from './services/connection.service';

@Component({
  selector: 'app-root',
  imports: [StartScreen],
  template: '<app-start-screen />',
})
export class App {
  constructor() {
    inject(ConnectionService).check();
  }
}
