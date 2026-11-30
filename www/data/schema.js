/* =========================================================================
   汉字之路 · ESQUEMA DE DATOS  (data/schema.js)
   -------------------------------------------------------------------------
   Todo el contenido está en constantes JS separadas de la lógica (js/app.js).
   Orden de carga (index.html): schema.js → vocab.js → chars.js → grammar.js
   y, bajo demanda en el modo Escritura, strokes.js.

   1) TEMAS (este archivo)
      [{ id, nombre, zh, icono, desc, subtemas:[{ id, nombre }] }]

   2) VOCAB (vocab.js) · una palabra por línea. Claves cortas:
      s     (oblig.) caracteres simplificados                     "想"
      t     tradicional, SOLO si difiere                          "覺得"
      p     (oblig.) pinyin con marcas de tono (forma de diccionario)
      pos   (oblig.) categorías: n sustantivo · v verbo · adj adjetivo · adv adverbio
            conj conjunción · prep preposición · cl clasificador · pron pronombre
            num numeral · part partícula · expr expresión/chengyu
      es    (oblig.) traducción al español
      lvl   (oblig.) 2 | 3 | 4 | 5   (2 = HSK1-2 · 5 = HSK5 o superior)
      tema, sub  ids de TEMAS y de su subtema
      tags  etiquetas para buscar/filtrar (en el buscador: #etiqueta)
      ex    ejemplo: [chino, pinyin, español]
      nota  (opcional) explicación extra (uso, matices, falsos amigos…)
      cl    (opcional) clasificadores habituales del sustantivo
      v     (solo verbos) { tr: "t"|"i"|"t/i", sep: true si es separable (离合词),
            comp: "complementos direccionales/de resultado frecuentes",
            pat: ["patrón gramatical típico", …] }

   3) CHARS (chars.js) · descomposición por carácter (no se repite en cada palabra):
      "想": ["相 «mutuo; mirar» + 心 «corazón»", "explicación de por qué significa lo que significa", nº de trazos]

   4) GRAMMAR (grammar.js)
      [{ id, n: nombre, lvl, tema, exp: explicación, f: fórmula,
         ex: [[chino, pinyin, español], …], err: [errores típicos], cmp: comparación }]
      temas: aspecto · complementos · comparacion · estructuras · conectores · modales
             adverbios · particulas · negacion · preguntas · cantidad · tiempo
             preposiciones · enfasis · formal · fonetica · discurso

   5) STROKE_DATA (strokes.js) · { "字": { strokes:[path SVG…], medians:[…] } }
      Datos de Make Me a Hanzi / hanzi-writer-data (licencia Arphic Public License).

   CÓMO AMPLIAR
   a) Añade objetos a los arrays de cada archivo (una palabra = una línea), o
   b) añade al final de este archivo:
        LOTES.push({ temas:[…], vocab:[…], chars:{…}, grammar:[…] });
      (una palabra se identifica por s + pinyin sin tonos: reenviarla la corrige), o
   c) sin tocar archivos: Ajustes → «Importar lote JSON» (se guarda en el dispositivo).
   Comprueba el contenido con Ajustes → «Validar datos» o, en consola, ZH.validar().
   ========================================================================= */

const TEMAS = [
{"id":"fam","nombre":"Familia y relaciones","zh":"家庭关系","icono":"👪","desc":"Miembros de la familia, pareja, amistad y etapas de la vida.","subtemas":[{"id":"mi","nombre":"Miembros de la familia"},{"id":"pa","nombre":"Pareja y boda"},{"id":"am","nombre":"Amistad y trato social"},{"id":"vi","nombre":"Etapas de la vida"}]},
{"id":"cue","nombre":"Cuerpo y aspecto","zh":"身体外貌","icono":"🧍","desc":"Partes del cuerpo, aspecto físico, ropa, gestos y sentidos.","subtemas":[{"id":"pa","nombre":"Partes del cuerpo"},{"id":"as","nombre":"Aspecto físico"},{"id":"ro","nombre":"Ropa y moda"},{"id":"ge","nombre":"Gestos y sentidos"}]},
{"id":"emo","nombre":"Emociones y carácter","zh":"情感性格","icono":"💗","desc":"Sentimientos positivos y negativos, carácter y actitudes.","subtemas":[{"id":"po","nombre":"Emociones positivas"},{"id":"ne","nombre":"Emociones negativas"},{"id":"ca","nombre":"Carácter y virtudes"},{"id":"ac","nombre":"Actitudes y comportamiento"}]},
{"id":"com","nombre":"Comida y bebida","zh":"饮食","icono":"🥟","desc":"Alimentos, platos, sabores, cocina y restaurante.","subtemas":[{"id":"al","nombre":"Alimentos"},{"id":"pl","nombre":"Platos y cocina"},{"id":"sa","nombre":"Sabores y texturas"},{"id":"re","nombre":"Restaurante y bebidas"}]},
{"id":"cas","nombre":"Casa y vida diaria","zh":"家居生活","icono":"🏠","desc":"Vivienda, objetos cotidianos, tareas y rutina.","subtemas":[{"id":"vi","nombre":"Vivienda y muebles"},{"id":"ob","nombre":"Objetos cotidianos"},{"id":"ta","nombre":"Tareas y rutina"}]},
{"id":"din","nombre":"Compras y dinero","zh":"购物金钱","icono":"🛒","desc":"Tiendas, precios, pago y banca personal.","subtemas":[{"id":"ti","nombre":"Tiendas y compras"},{"id":"pa","nombre":"Pago, precios y banca"}]},
{"id":"tra","nombre":"Trabajo y empresa","zh":"工作职场","icono":"💼","desc":"Oficina, profesiones, negocios y gestión.","subtemas":[{"id":"of","nombre":"Oficina y tareas"},{"id":"pr","nombre":"Profesiones"},{"id":"ne","nombre":"Negocios y comercio"},{"id":"ge","nombre":"Gestión y organización"}]},
{"id":"edu","nombre":"Educación y estudios","zh":"教育学习","icono":"🎓","desc":"Escuela, aprendizaje, lengua e investigación.","subtemas":[{"id":"es","nombre":"Escuela y universidad"},{"id":"ap","nombre":"Aprendizaje y lengua"},{"id":"in","nombre":"Conocimiento e investigación"}]},
{"id":"sal","nombre":"Salud y medicina","zh":"健康医疗","icono":"🩺","desc":"Síntomas, hospital, tratamiento, deporte y hábitos.","subtemas":[{"id":"en","nombre":"Enfermedad y síntomas"},{"id":"ho","nombre":"Hospital y tratamiento"},{"id":"de","nombre":"Deporte y hábitos"}]},
{"id":"via","nombre":"Viajes y transporte","zh":"旅行交通","icono":"✈️","desc":"Transporte, turismo, alojamiento y orientación.","subtemas":[{"id":"tr","nombre":"Transporte y tráfico"},{"id":"tu","nombre":"Turismo y alojamiento"},{"id":"or","nombre":"Orientación y lugares"}]},
{"id":"ciu","nombre":"Ciudad y espacio","zh":"城市空间","icono":"🏙️","desc":"Edificios, servicios públicos, posición y dirección.","subtemas":[{"id":"ed","nombre":"Edificios y servicios"},{"id":"es","nombre":"Espacio y posición"}]},
{"id":"tec","nombre":"Tecnología y ciencia","zh":"科技","icono":"📱","desc":"Dispositivos, internet, ciencia e industria.","subtemas":[{"id":"di","nombre":"Dispositivos y máquinas"},{"id":"in","nombre":"Internet y comunicación"},{"id":"ci","nombre":"Ciencia e ingeniería"}]},
{"id":"nat","nombre":"Naturaleza y medio ambiente","zh":"自然环境","icono":"🏔️","desc":"Clima, geografía, animales, plantas, materia y ecología.","subtemas":[{"id":"cl","nombre":"Clima y estaciones"},{"id":"ge","nombre":"Geografía y paisaje"},{"id":"an","nombre":"Animales y plantas"},{"id":"ma","nombre":"Materia y sustancias"},{"id":"ec","nombre":"Ecología y energía"}]},
{"id":"soc","nombre":"Sociedad y política","zh":"社会政治","icono":"🏛️","desc":"Gobierno, ley, problemas sociales y relaciones internacionales.","subtemas":[{"id":"go","nombre":"Gobierno y política"},{"id":"le","nombre":"Ley y orden"},{"id":"pr","nombre":"Sociedad y problemas sociales"},{"id":"mi","nombre":"Militar e internacional"}]},
{"id":"eco","nombre":"Economía y finanzas","zh":"经济金融","icono":"📈","desc":"Mercado, industria, producción y finanzas.","subtemas":[{"id":"me","nombre":"Mercado e industria"},{"id":"fi","nombre":"Finanzas e inversión"}]},
{"id":"cul","nombre":"Cultura, arte y ocio","zh":"文化娱乐","icono":"🎭","desc":"Fiestas, arte, medios, ocio, deporte e historia.","subtemas":[{"id":"fe","nombre":"Fiestas y tradiciones"},{"id":"ar","nombre":"Arte, literatura y medios"},{"id":"oc","nombre":"Ocio y deportes"},{"id":"hi","nombre":"Historia, religión y filosofía"}]},
{"id":"tie","nombre":"Tiempo y cantidad","zh":"时间数量","icono":"⏰","desc":"Fechas, frecuencia, números, medidas y clasificadores.","subtemas":[{"id":"ti","nombre":"Tiempo y fechas"},{"id":"nu","nombre":"Números y medidas"},{"id":"cl","nombre":"Clasificadores"}]},
{"id":"mov","nombre":"Verbos de movimiento y acción","zh":"动作","icono":"🏃","desc":"Desplazamientos, direccionales y acciones con manos y cuerpo.","subtemas":[{"id":"de","nombre":"Desplazamiento"},{"id":"di","nombre":"Verbos direccionales"},{"id":"ma","nombre":"Acciones con manos y cuerpo"}]},
{"id":"est","nombre":"Verbos de estado y mente","zh":"心理状态","icono":"🧠","desc":"Pensar, percibir, desear, existir y cambiar.","subtemas":[{"id":"me","nombre":"Procesos mentales"},{"id":"pe","nombre":"Percepción"},{"id":"de","nombre":"Deseo y voluntad"},{"id":"ca","nombre":"Existencia y cambio"}]},
{"id":"cmn","nombre":"Comunicación","zh":"交流","icono":"💬","desc":"Hablar, expresar, pedir, prometer, ayudar.","subtemas":[{"id":"ha","nombre":"Hablar y expresar"},{"id":"in","nombre":"Interacción social"}]},
{"id":"abs","nombre":"Conceptos abstractos","zh":"抽象概念","icono":"🧩","desc":"Nociones generales y verbos de proceso del registro formal.","subtemas":[{"id":"ge","nombre":"Conceptos generales"},{"id":"ac","nombre":"Acción y proceso"},{"id":"re","nombre":"Relación y lógica"}]},
{"id":"adj","nombre":"Cualidades y descripción","zh":"形容","icono":"🎨","desc":"Tamaño, forma, color, valoración e intensidad.","subtemas":[{"id":"ta","nombre":"Tamaño, forma y color"},{"id":"va","nombre":"Valoración"},{"id":"gr","nombre":"Estado y grado"}]},
{"id":"gra","nombre":"Palabras gramaticales","zh":"虚词","icono":"🔗","desc":"Conjunciones, adverbios, preposiciones, partículas y pronombres.","subtemas":[{"id":"cj","nombre":"Conjunciones"},{"id":"ad","nombre":"Adverbios"},{"id":"pr","nombre":"Preposiciones"},{"id":"pa","nombre":"Partículas y pronombres"}]},
{"id":"exp","nombre":"Chengyu y expresiones","zh":"成语俗语","icono":"📜","desc":"Chengyu frecuentes y expresiones hechas.","subtemas":[{"id":"ch","nombre":"Chengyu"},{"id":"ex","nombre":"Expresiones y fórmulas"}]}
];

/* Compatibilidad: secuencias de trazos escritas a mano (opcional, el modo Escritura
   usa STROKE_DATA). Formato: { "人": "撇 捺" } */
const STROKES = {};

/* Lotes adicionales (ver «CÓMO AMPLIAR»). */
const LOTES = [];
