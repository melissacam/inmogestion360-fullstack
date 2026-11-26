import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked, type TemplateRef } from '@angular/core';
import { MatChipsModule } from '@angular/material/chips';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSortModule, type Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import type { Observable } from 'rxjs';
import type { Pagina } from '../../core/models';
import { Avisos, type ConsultaServidor, type Fila } from './comun';

export interface Columna {
  clave: string;
  titulo: string;
  valor?: (f: Fila) => unknown;
  tipo?: 'texto' | 'moneda' | 'fecha' | 'chip';
  /** Nombre del campo para `sort` en el servidor (si se puede ordenar). */
  orden?: string;
}

/**
 * Tabla de Angular Material con paginación y orden EN EL SERVIDOR (`?page&limit&sort`).
 * Se vuelve a cargar cuando cambian los filtros o el contador `recarga`.
 */
@Component({
  selector: 'bo-tabla',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatTableModule, MatPaginatorModule, MatSortModule, MatChipsModule, MatProgressBarModule, CurrencyPipe, DatePipe, NgTemplateOutlet],
  template: `
    @if (cargando()) {
      <mat-progress-bar mode="indeterminate" />
    }
    <div class="bo-tabla">
      <table mat-table [dataSource]="filas()" matSort (matSortChange)="ordenar($event)">
        @for (c of columnas(); track c.clave) {
          <ng-container [matColumnDef]="c.clave">
            @if (c.orden) {
              <th mat-header-cell *matHeaderCellDef [mat-sort-header]="c.orden">{{ c.titulo }}</th>
            } @else {
              <th mat-header-cell *matHeaderCellDef>{{ c.titulo }}</th>
            }
            <td mat-cell *matCellDef="let f">
              @switch (c.tipo) {
                @case ('moneda') {
                  {{ $any(valor(c, f)) | currency: 'USD' : 'symbol' : '1.2-2' }}
                }
                @case ('fecha') {
                  {{ valor(c, f) ? ($any(valor(c, f)) | date: 'dd/MM/yyyy') : '—' }}
                }
                @case ('chip') {
                  <mat-chip-set><mat-chip [class]="'estado estado--' + valor(c, f)" disableRipple>{{ valor(c, f) }}</mat-chip></mat-chip-set>
                }
                @default {
                  {{ valor(c, f) ?? '—' }}
                }
              }
            </td>
          </ng-container>
        }
        <ng-container matColumnDef="_acciones">
          <th mat-header-cell *matHeaderCellDef>Acciones</th>
          <td mat-cell *matCellDef="let f" class="bo-acciones">
            @if (acciones(); as t) {
              <ng-container [ngTemplateOutlet]="t" [ngTemplateOutletContext]="{ $implicit: f }" />
            }
          </td>
        </ng-container>
        <tr mat-header-row *matHeaderRowDef="claves()"></tr>
        <tr mat-row *matRowDef="let f; columns: claves()"></tr>
        <tr class="mat-row" *matNoDataRow>
          <td class="mat-cell bo-vacio" [attr.colspan]="claves().length">{{ cargando() ? 'Cargando…' : 'Sin resultados' }}</td>
        </tr>
      </table>
    </div>
    <mat-paginator [length]="total()" [pageIndex]="page() - 1" [pageSize]="limit()" [pageSizeOptions]="[5, 10, 25, 50]" (page)="paginar($event)" showFirstLastButtons />
  `,
})
export class TablaServidor {
  private readonly avisos = inject(Avisos);

  readonly columnas = input.required<Columna[]>();
  readonly cargar = input.required<(c: ConsultaServidor) => Observable<Pagina<Fila>>>();
  readonly filtros = input<object>({});
  readonly recarga = input(0);
  readonly acciones = input<TemplateRef<unknown> | null>(null);

  readonly filas = signal<Fila[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly limit = signal(10);
  readonly sort = signal<string | undefined>(undefined);
  readonly cargando = signal(false);

  readonly claves = () => [...this.columnas().map((c) => c.clave), ...(this.acciones() ? ['_acciones'] : [])];

  constructor() {
    // Si cambian los filtros se vuelve a la página 1.
    effect(() => {
      this.filtros();
      untracked(() => this.page.set(1));
    });
    effect(() => {
      const consulta: ConsultaServidor = { ...this.filtros(), page: this.page(), limit: this.limit(), sort: this.sort() };
      this.recarga();
      const cargar = this.cargar();
      untracked(() => {
        this.cargando.set(true);
        cargar(consulta).subscribe({
          next: (p) => {
            this.filas.set(p.data);
            this.total.set(p.meta.total);
            this.cargando.set(false);
          },
          error: (e) => {
            this.cargando.set(false);
            this.avisos.error(e);
          },
        });
      });
    });
  }

  valor(c: Columna, f: Fila): unknown {
    return c.valor ? c.valor(f) : f[c.clave];
  }

  paginar(e: PageEvent): void {
    this.limit.set(e.pageSize);
    this.page.set(e.pageIndex + 1);
  }

  ordenar(s: Sort): void {
    this.sort.set(s.direction ? `${s.active}:${s.direction}` : undefined);
    this.page.set(1);
  }
}
