# Design system — Autos Demo

Re-sincronizado el **2026-11-27** desde las fuentes reales del proyecto, para el rediseño
público (`odd/tasks/public-redesign.md`, T1). Solo se registran valores que existen en el
código: lo que no está acá no es un token del proyecto, y un artboard que necesite un valor
nuevo lo declara en `design/public-redesign/design.json`, no acá.

**Fuentes leídas**

| Fuente                    | Qué aporta                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/app/globals.css`     | la rampa neutra y los semánticos (`:root`), las sombras, el tracking, `--spacing`, los `@theme inline` |
| `src/site/demo/theme.css` | los dos tokens de identidad del tenant (`--brand`, `--brand-foreground`)                          |
| `src/app/layout.tsx`      | las familias reales que carga `next/font`, mapeadas a `--font-sans`, `--font-serif`, `--font-mono` |

La rampa es de un solo modo: `color-scheme: dark` en `globals.css`, sin bloque `.dark`.
Todo lo de abajo es la superficie pública; el panel de administración comparte los mismos
tokens pero tiene sus propias reglas de componente.

---

## Color

### Superficies

| Token              | Valor     | Uso                                                       | Fuente             |
| ------------------ | --------- | --------------------------------------------------------- | ------------------ |
| `--background`     | `#121212` | fondo de página                                           | `globals.css:137`  |
| `--ground`         | `#0b0b0b` | un escalón por debajo del fondo: la vidriera, los marcos  | `globals.css:174`  |
| `--card`           | `#141414` | superficie de panel                                       | `globals.css:140`  |
| `--popover`        | `#1c1c1c` | capa elevada (menús, overlay que flota)                   | `globals.css:142`  |
| `--secondary`      | `#1c1c1c` | superficie secundaria                                     | `globals.css:156`  |
| `--muted`          | `#1c1c1c` | fondo apagado                                             | `globals.css:159`  |
| `--accent`         | `#242424` | hover y superficie activa                                 | `globals.css:162`  |
| `--sidebar`        | `#1c1c1c` | raíl del panel (fuera de la superficie pública)           | `globals.css:194`  |

### Texto

| Token                 | Valor     | Uso                                  | Fuente             |
| --------------------- | --------- | ------------------------------------ | ------------------ |
| `--foreground`        | `#f5f5f5` | texto principal, tinta llena         | `globals.css:138`  |
| `--subtle-foreground` | `#c4c7c8` | cuerpo secundario                    | `globals.css:208`  |
| `--muted-foreground`  | `#a3a3a3` | etiquetas, metadatos, texto de apoyo | `globals.css:160`  |
| `--card-foreground`   | `#f5f5f5` | texto sobre `--card`                 | `globals.css:141`  |
| `--popover-foreground`| `#f5f5f5` | texto sobre `--popover`              | `globals.css:143`  |
| `--secondary-foreground` | `#f5f5f5` | texto sobre `--secondary`         | `globals.css:157`  |
| `--accent-foreground` | `#f5f5f5` | texto sobre `--accent`               | `globals.css:163`  |

### Acción

| Token                  | Valor     | Uso                                                       | Fuente                |
| ---------------------- | --------- | --------------------------------------------------------- | --------------------- |
| `--primary`            | `#f5f5f5` | el color de la acción del producto: lo que un click hace   | `globals.css:148`     |
| `--primary-foreground` | `#121212` | texto sobre `--primary`                                   | `globals.css:149`     |
| `--destructive`        | `#ff5c5c` | error / destructivo                                       | `globals.css:168`     |
| `--destructive-foreground` | `#000000` | texto sobre `--destructive`                           | `globals.css:169`     |

### Identidad del tenant (lo único que cambia por cliente)

| Token                | Valor     | Uso                                                                  | Fuente                       |
| -------------------- | --------- | -------------------------------------------------------------------- | ---------------------------- |
| `--brand`            | `#6ea8fe` | marca del cliente: wordmark, indicador activo y **la acción destacada** | `src/site/demo/theme.css:20` |
| `--brand-foreground` | `#121212` | texto sobre `--brand`                                                | `src/site/demo/theme.css:21` |

El par es de identidad, no de producto: `globals.css` no declara ninguno de los dos y los
mapea a Tailwind (`--color-brand`, `--color-brand-foreground`) en `@theme inline`
(`globals.css:255-256`). Cualquier artboard tiene que seguir funcionando con otro par.

### Líneas

| Token           | Valor     | Uso                                                       | Fuente             |
| --------------- | --------- | --------------------------------------------------------- | ------------------ |
| `--border`      | `#2a2a2a` | línea que separa                                          | `globals.css:177`  |
| `--line-strong` | `#3a3a3a` | la línea que carga jerarquía: marco de foto, borde de panel | `globals.css:175`  |
| `--input`       | `#3d3d3d` | borde de campo                                            | `globals.css:178`  |
| `--ring`        | `#3b82f6` | anillo de foco                                            | `globals.css:183`  |

`--border` (1.28:1 sobre `--card`) y `--input` (1.9:1 sobre `--background`) están por debajo
del 3:1 que pide WCAG 1.4.11 para el borde de un control. Es una limitación registrada en
`globals.css`: la affordance accesible es el anillo de foco, que sí pasa (5.09:1). Por eso
ningún control del rediseño se apoya en `--border` para leerse.

### Estado

| Token          | Valor     | Uso                        | Fuente             |
| -------------- | --------- | -------------------------- | ------------------ |
| `--success`    | `#4ade80` | disponible / confirmado    | `globals.css:210`  |
| `--info`       | `#60a5fa` | informativo                | `globals.css:212`  |
| `--warning`    | `#fcd34d` | aviso                      | `globals.css:214`  |
| `--chart-1…5`  | ver fuente | series de datos           | `globals.css:186-190` |

### Contrastes medidos

Sobre `--background` `#121212`, `--ground` `#0b0b0b` y `--card` `#141414`:

| Par                                     | Sobre `#121212` | Sobre `#0b0b0b` | Sobre `#141414` |
| --------------------------------------- | --------------- | --------------- | --------------- |
| `--foreground` `#f5f5f5`                 | 17.18:1         | 18.05:1         | 16.90:1         |
| `--subtle-foreground` `#c4c7c8`          | 11.02:1         | 11.58:1         | 10.83:1         |
| `--muted-foreground` `#a3a3a3`           | 7.43:1          | 7.80:1          | 7.30:1          |
| `--brand` `#6ea8fe`                      | 7.76:1          | 8.15:1          | 7.63:1          |
| `--ring` `#3b82f6`                       | 5.09:1          | 5.35:1          | 5.01:1          |
| `--line-strong` `#3a3a3a`                | 1.62:1          | 1.73:1          | 1.59:1          |

Pares invertidos: `--brand-foreground` `#121212` sobre `--brand` = **7.76:1**;
`--primary-foreground` `#121212` sobre `--primary` = **17.18:1**.

---

## Tipografía

| Rol                      | Familia       | Stack (valor del token)                        | Fuente                                  |
| ------------------------ | ------------- | ---------------------------------------------- | --------------------------------------- |
| Sans (UI y titulares)    | **Afacad**    | `Afacad, ui-sans-serif, sans-serif, system-ui` | `globals.css:217`, `src/app/layout.tsx:28` |
| Serif (citas)            | **Adamina**   | `Adamina, ui-serif, serif`                     | `globals.css:218`, `src/app/layout.tsx:34` |
| Mono (código y datos)    | **Fira Code** | `Fira Code, ui-monospace, monospace`           | `globals.css:219`, `src/app/layout.tsx:39` |

Tracking global: `--tracking-normal: -0.025em` (`globals.css:240`), aplicado al `body` en la
capa base. Los artboards no pueden cargar fuentes externas, así que aproximan Afacad con el
stack grotesco del sistema (`--font-sans` del artboard) y dejan la inclusión real por
`next/font` para la implementación (T3).

**Pasos de tamaño en los artboards.** Cinco, uno por rol; los cuatro primeros son los clamps
del sistema de tipos elegido para el rediseño y el quinto es el tamaño de declaración:

| Paso    | Valor                                                        | Uso                            |
| ------- | ------------------------------------------------------------ | ------------------------------ |
| small   | `clamp(0.8125rem, 0.79rem + 0.1vw, 0.875rem)`                | etiquetas, metadatos, corridas |
| body    | `clamp(1.0625rem, 1rem + 0.25vw, 1.1875rem)`                 | texto corriente                |
| lead    | `clamp(1.25rem, 1.1rem + 0.7vw, 1.625rem)`                   | entradilla, nombre del auto    |
| head    | `clamp(2rem, 1.3rem + 3.2vw, 4rem)`                          | título de sección, precio      |
| display | `8vw` (6 a 9vw es el rango)                                  | la línea de declaración        |

Pesos en uso: 600 para titulares con tracking negativo y leading 0.95; 400 para texto con
leading 1.5 y tracking -0.005em.

## Espaciado

`--spacing: 0.25rem` (`globals.css:241`): escala de 4px. Los artboards usan múltiplos de
4px de esa misma escala y nada fuera de ella.

## Radio

`--radius: 0.5rem` (`globals.css:220`), consumido por Tailwind como `rounded-sm|md|lg|xl`
(`globals.css:295-298`). La superficie pública lo pisa a **0**: la página del auto ya apaga
los radios con `[&_a]:rounded-none` (`src/app/[tenant]/autos/[slug]/page.tsx:196`) y la ficha
del panel ya es `rounded-none` (`src/components/cars/car-detail/car-detail-specs.tsx:77`).
El rediseño público no toca `--radius` global: el panel de administración conserva su radio.

## Sombra

| Token                          | Valor                                                                | Fuente             |
| ------------------------------ | -------------------------------------------------------------------- | ------------------ |
| `--shadow-2xs`, `--shadow-xs`  | `0 0.2rem 0.5rem 0 hsl(0 0% 0% / 0.2)`                               | `globals.css:227-228` |
| `--shadow-sm`, `--shadow`      | `0 0.2rem 0.5rem 0 hsl(0 0% 0% / 0.4), 0 1px 2px -1px hsl(0 0% 0% / 0.4)` | `globals.css:229-232` |
| `--shadow-md` … `--shadow-xl`  | los mismos dos pasos con el offset creciendo de 2px a 8px            | `globals.css:233-238` |
| `--shadow-2xl`                 | `0 0.2rem 0.5rem 0 hsl(0 0% 0% / 0.75)`                              | `globals.css:239`  |

Las sombras llevan offset y blur, nunca un halo. En la superficie pública se usan solo en lo
que de verdad flota: el panel que aparece encima de la página y el botón flotante de
WhatsApp, que ya existe (`src/app/(landing)/components/ui/WhatsAppFloatButton.tsx`).

## Reglas de componente

| Componente         | Regla                                                                                                    | Fuente                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Botón de acción    | una sola forma por página: alto 44 a 56px, texto en `--primary-foreground` sobre `--primary`, esquinas rectas | `src/components/ui/button.tsx`, `src/app/(landing)/components/Reviews.tsx` |
| Botón de marca     | `--brand` de relleno con `--brand-foreground`; una vez por pantalla, del tamaño de una miniatura          | `src/site/demo/theme.css`                                     |
| Foco               | `outline` con `--ring`, `outline-offset: 2px`, inmediato, sobre `:focus-visible`                           | `globals.css:183`, `globals.css:319` (`outline-ring/50`)        |
| Tarjeta            | `--card` con `--border` y sin sombra                                                                      | `src/components/ui/card.tsx`                                  |
| Precio             | `Intl.NumberFormat("es-AR")` con `minimumFractionDigits: 0`                                              | `src/components/cars/car-detail/car-detail-specs.tsx:34-41`    |
| Kilometraje        | `Intl.NumberFormat("es-AR")` + ` km`                                                                     | `src/components/cars/car-detail/car-detail-specs.tsx:30-32`    |
| Ficha de un auto   | h1 = `car.title`, precio grande sobre la etiqueta de entrega, specs en grilla, WhatsApp                      | `src/components/cars/car-detail/car-detail-specs.tsx:88-113`   |

## Lo que los artboards agregan (derivado, no un token nuevo)

Los cuatro artboards de `design/public-redesign/` no declaran ningún color que no venga de
las tablas de arriba. Lo único que agregan es derivado y se traduce sin pérdida a Tailwind 4:

| Valor del artboard                    | De dónde sale                                                          |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `--brand-hover`                       | `color-mix(in oklab, var(--brand) 86%, var(--ground))`                 |
| `--brand-active`                      | `color-mix(in oklab, var(--brand) 72%, var(--ground))`                 |
| `box-shadow: var(--shadow-lg)`        | `--shadow-lg` de `globals.css:235`, solo en el panel que flota          |
| `--step-display: 8vw`                 | el paso de declaración del sistema de tipos del rediseño (6 a 9vw)      |
| `--frame-h`, `--thumb-h`, `--sheet-w` | medidas de composición de cada página, no tokens                        |
