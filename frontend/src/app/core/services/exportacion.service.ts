import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { ahoraEcuador } from '../utils/agenda';

export interface ColumnaCsv<T> {
  readonly titulo: string;
  readonly valor: (fila: T) => string | number | null | undefined;
}

/** BOM UTF-8: sin él, Excel en Windows abre el CSV como ANSI y rompe las tildes. */
const BOM = '﻿';
/** Excel con configuración regional en español usa «;» como separador de listas (la «,» es el decimal). */
const SEPARADOR = ';';

/**
 * Exportación de datos a archivos descargables (RF-09, extra): CSV para Excel en
 * español y JSON. El nombre lleva la fecha de Ecuador: `inmuebles_2026-11-18.csv`.
 */
@Injectable({ providedIn: 'root' })
export class ExportacionService {
  private readonly document = inject(DOCUMENT);

  /** Nombre de archivo con la fecha de hoy (hora de Ecuador). */
  nombreArchivo(base: string, extension: 'csv' | 'json'): string {
    return `${base}_${ahoraEcuador().fecha}.${extension}`;
  }

  /**
   * CSV con BOM, separador «;», fin de línea CRLF y campos entrecomillados cuando hace falta.
   * Los números decimales usan coma decimal (Excel en español los reconoce como número).
   */
  aCsv<T>(filas: readonly T[], columnas: readonly ColumnaCsv<T>[]): string {
    const celda = (v: string | number | null | undefined): string => {
      if (v === null || v === undefined) return '';
      if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ',');
      // Un texto que empieza por = + @ se interpretaría como fórmula en Excel: se neutraliza.
      const texto = /^[=+@]/.test(String(v)) ? `'${v}` : String(v);
      return /[;"\r\n]/.test(texto) || texto !== texto.trim() ? `"${texto.replace(/"/g, '""')}"` : texto;
    };
    const lineas = [columnas.map((c) => celda(c.titulo)).join(SEPARADOR), ...filas.map((f) => columnas.map((c) => celda(c.valor(f))).join(SEPARADOR))];
    return BOM + lineas.join('\r\n') + '\r\n';
  }

  descargarCsv<T>(base: string, filas: readonly T[], columnas: readonly ColumnaCsv<T>[]): string {
    const nombre = this.nombreArchivo(base, 'csv');
    this.descargar(nombre, this.aCsv(filas, columnas), 'text/csv;charset=utf-8');
    return nombre;
  }

  descargarJson(base: string, datos: unknown): string {
    const nombre = this.nombreArchivo(base, 'json');
    this.descargar(nombre, JSON.stringify(datos, null, 2), 'application/json;charset=utf-8');
    return nombre;
  }

  private descargar(nombre: string, contenido: string, tipo: string): void {
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    const a = this.document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.rel = 'noopener';
    this.document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
