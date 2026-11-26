import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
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
  imports: [RouterOutlet, Navbar, TabBar, ToastContainer, ConfirmDialog, Icon],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly datos = inject(DatosService);
  private readonly auth = inject(AuthService);

  constructor() {
    // Carga inicial (no bloquea el primer render) y recarga cada vez que cambia el usuario o su rol:
    // así nunca quedan en memoria datos de la sesión anterior.
    effect(() => {
      this.auth.usuario()?._id;
      this.auth.rol();
      untracked(() => void this.datos.reiniciar());
    });
  }

  protected reintentar(): void {
    void this.datos.cargarTodo(true);
  }
}
