# 汉字之路 · Vocabulario chino por temas (HSK2 → HSK5+) — App Android

App de estudio offline: **4000 palabras** en 24 temas y 86 subtemas, **2250 caracteres** con descomposición ideográfica y orden de trazos animado, **1457 verbos** con ficha propia y **320 puntos de gramática**. Todo en español.

## Contenido
| | |
|---|---|
| Vocabulario | 4000 palabras: HSK1-2 (297), HSK3 (298), HSK4 (598), HSK5+ (2807). Cada una con simplificado/tradicional, pinyin con tonos, categoría, traducción, ejemplo (chino + pinyin + español), nivel, tema/subtema y etiquetas. |
| Caracteres | 2250 caracteres: componentes con su significado, tipo (pictograma, ideograma, fonético-semántico) y por qué significan lo que significan, radical y nº de trazos. |
| Verbos | 1457 verbos: transitivo/intransitivo, separables (离合词), complementos de resultado/dirección frecuentes y patrones. |
| Gramática | 320 puntos en 17 temas: explicación, fórmula, ejemplos con pinyin, errores típicos de hispanohablantes y comparación con estructuras parecidas. |

## Instalar en Android
**Opción A — APK (recomendada).** No hace falta instalar nada en tu ordenador:
1. Crea un repositorio en GitHub y sube el contenido de esta carpeta (sin `node_modules`).
2. Pestaña **Actions** → «Compilar APK Android» se ejecuta sola (~5 min).
3. Descarga el artefacto `hanzi-ruta-apk`, descomprímelo y abre `app-debug.apk` en el móvil (permite «instalar apps de origen desconocido»).

**Opción B — Android Studio:** `npm install` → `npx cap sync android` → `npx cap open android` → ▶ Run (o `npm run apk`).

**Opción C — Sin compilar (PWA):** sirve la carpeta `www/` por HTTPS (p. ej. GitHub Pages) y en Chrome para Android pulsa «Añadir a pantalla de inicio». Funciona sin conexión.

**Audio:** usa el motor de voz de Android. Si no suena, instala una voz china: Ajustes › Sistema › Idioma › Salida de texto a voz › Google › Instalar datos de voz › 中文 (普通话).

## Manual de uso
- **Inicio**: repaso del día, racha, palabra del día y accesos rápidos.
- **Temas**: tarjetas de tema → filtra por subtema, nivel y estado (nuevas, débiles, aprendidas). Toca una palabra para ver su ficha completa (descomposición, ejemplo con audio 🔊, ficha verbal).
- **Buscador** (arriba): carácter (想), pinyin con o sin tonos (xiang, xiǎng, xiang3), español (pensar) o etiqueta (#salud, #separable, #hsk4, #chengyu).
- **Tarjetas (SRS, SM-2)**: toca para girar y puntúa **Otra vez / Difícil / Bien / Fácil**. Cada botón muestra en cuántos días volverá la tarjeta.
- **Repaso diario** ☀: se genera solo con lo vencido, lo fallado y lo que está a punto de olvidarse, más N palabras nuevas (Ajustes).
- **Test**: elección múltiple (significado ↔ carácter), escritura de pinyin, reconocimiento de caracteres y completar frases. Los fallos van al repaso.
- **Escritura**: orden de trazos animado y en miniaturas numeradas; «Escribir con corrección» comprueba orden y dirección de cada trazo; además, lienzo libre con cuadrícula 米字格 y plantilla.
- **Verbos**: filtra por transitividad, separables, nivel y tema.
- **Gramática**: filtra por nivel (HSK2–HSK5+) y tema, o escribe (把, comparación, resultado…).
- **Progreso**: aprendidas, dominadas, débiles, precisión, racha y actividad. **Exportar** guarda un JSON en Documentos y abre «Compartir»; **Importar** lo restaura.
- **Ajustes**: tema claro/oscuro (también con ☾), palabras nuevas por día, exigir tonos, velocidad de voz e importación de lotes JSON.
- Ritmo sugerido: 10–15 palabras nuevas/día + repaso completo + test corto + 1 punto de gramática ≈ 25 min.

## Estructura del proyecto
```
www/                    la app (HTML + CSS + JS, sin dependencias externas)
  index.html            interfaz y estilos
  js/app.js             lógica (comentada en español)
  js/hanzi-writer.min.js  animación y corrección de trazos (MIT)
  data/schema.js        ESQUEMA DOCUMENTADO + TEMAS + LOTES
  data/vocab.js         VOCAB (una palabra por línea)
  data/chars.js         CHARS (descomposición por carácter)
  data/grammar.js       GRAMMAR (puntos gramaticales)
  data/strokes.js       STROKE_DATA (trazos, carga bajo demanda)
android/                proyecto Android nativo (Capacitor 7)
.github/workflows/      compilación automática del APK
tools/                  fuentes editables y script que regenera data/*.js
```
Para ampliar contenido: añade líneas a `data/*.js`, usa `LOTES.push({...})` al final de `schema.js`, o Ajustes › Importar lote JSON. Valida con Ajustes › «Validar datos».

## Temas y subtemas
| Tema | Palabras | Subtemas |
|---|---|---|
| 👪 **Familia y relaciones** (家庭关系) | 107 | Miembros de la familia (35) · Pareja y boda (23) · Amistad y trato social (27) · Etapas de la vida (22) |
| 🧍 **Cuerpo y aspecto** (身体外貌) | 121 | Partes del cuerpo (52) · Aspecto físico (22) · Ropa y moda (32) · Gestos y sentidos (15) |
| 💗 **Emociones y carácter** (情感性格) | 346 | Emociones positivas (67) · Emociones negativas (101) · Carácter y virtudes (122) · Actitudes y comportamiento (56) |
| 🥟 **Comida y bebida** (饮食) | 99 | Alimentos (38) · Platos y cocina (25) · Sabores y texturas (18) · Restaurante y bebidas (18) |
| 🏠 **Casa y vida diaria** (家居生活) | 101 | Vivienda y muebles (34) · Objetos cotidianos (45) · Tareas y rutina (22) |
| 🛒 **Compras y dinero** (购物金钱) | 55 | Tiendas y compras (17) · Pago, precios y banca (38) |
| 💼 **Trabajo y empresa** (工作职场) | 177 | Oficina y tareas (77) · Profesiones (20) · Negocios y comercio (31) · Gestión y organización (49) |
| 🎓 **Educación y estudios** (教育学习) | 151 | Escuela y universidad (67) · Aprendizaje y lengua (60) · Conocimiento e investigación (24) |
| 🩺 **Salud y medicina** (健康医疗) | 97 | Enfermedad y síntomas (40) · Hospital y tratamiento (30) · Deporte y hábitos (27) |
| ✈️ **Viajes y transporte** (旅行交通) | 78 | Transporte y tráfico (41) · Turismo y alojamiento (25) · Orientación y lugares (12) |
| 🏙️ **Ciudad y espacio** (城市空间) | 58 | Edificios y servicios (26) · Espacio y posición (32) |
| 📱 **Tecnología y ciencia** (科技) | 143 | Dispositivos y máquinas (47) · Internet y comunicación (38) · Ciencia e ingeniería (58) |
| 🏔️ **Naturaleza y medio ambiente** (自然环境) | 172 | Clima y estaciones (38) · Geografía y paisaje (38) · Animales y plantas (37) · Materia y sustancias (36) · Ecología y energía (23) |
| 🏛️ **Sociedad y política** (社会政治) | 352 | Gobierno y política (101) · Ley y orden (120) · Sociedad y problemas sociales (59) · Militar e internacional (72) |
| 📈 **Economía y finanzas** (经济金融) | 89 | Mercado e industria (44) · Finanzas e inversión (45) |
| 🎭 **Cultura, arte y ocio** (文化娱乐) | 219 | Fiestas y tradiciones (21) · Arte, literatura y medios (99) · Ocio y deportes (50) · Historia, religión y filosofía (49) |
| ⏰ **Tiempo y cantidad** (时间数量) | 199 | Tiempo y fechas (87) · Números y medidas (62) · Clasificadores (50) |
| 🏃 **Verbos de movimiento y acción** (动作) | 135 | Desplazamiento (33) · Verbos direccionales (5) · Acciones con manos y cuerpo (97) |
| 🧠 **Verbos de estado y mente** (心理状态) | 109 | Procesos mentales (43) · Percepción (29) · Deseo y voluntad (22) · Existencia y cambio (15) |
| 💬 **Comunicación** (交流) | 187 | Hablar y expresar (103) · Interacción social (84) |
| 🧩 **Conceptos abstractos** (抽象概念) | 373 | Conceptos generales (138) · Acción y proceso (144) · Relación y lógica (91) |
| 🎨 **Cualidades y descripción** (形容) | 267 | Tamaño, forma y color (62) · Valoración (165) · Estado y grado (40) |
| 🔗 **Palabras gramaticales** (虚词) | 354 | Conjunciones (64) · Adverbios (190) · Preposiciones (34) · Partículas y pronombres (66) |
| 📜 **Chengyu y expresiones** (成语俗语) | 11 | Chengyu (10) · Expresiones y fórmulas (1) |

## Fuentes y licencias
- Lista de palabras y pinyin: *complete-hsk-vocabulary* (drkameleon, MIT), basada en CC-CEDICT. Traducciones, ejemplos, temas, fichas verbales y gramática: redactados para esta app.
- Descomposición y trazos: *Make Me a Hanzi* / *hanzi-writer-data* (Arphic Public License); explicaciones traducidas y adaptadas al español.
- *hanzi-writer* (MIT). Pinyin de ejemplos generado con *pypinyin* y revisado por reglas (sandhi de 一/不).
- Nota: las traducciones y ejemplos se generaron a gran escala; si detectas una errata, corrígela directamente en `data/vocab.js`.
