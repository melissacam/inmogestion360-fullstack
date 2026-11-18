import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DatosService } from './core/state/datos.service';
import { Navbar } from './shared/layout/navbar/navbar';
import { TabBar } from './shared/layout/tab-bar/tab-bar';
import { ConfirmDialog } from './shared/ui/confirm-dialog/confirm-dialog';
import { Icon } from './shared/ui/icon/icon';
import { ToastContainer } from './shared/ui/toast-container/toast-container';

/** Shell de la aplicación: fondo, navegación, contenido, toasts y diálogo de confirmación. */
@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Navbar, TabBar, ToastContainer, ConfirmDialog, Icon, DatePipe],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly datos = inject(DatosService);

  constructor() {
    // Carga inicial de todas las colecciones (no bloquea el primer render).
    void this.datos.cargarTodo();
  }

  protected reintentar(): void {
    void this.datos.cargarTodo(true);
  }
}
