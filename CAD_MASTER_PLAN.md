# KINETIC CAD — Master Architecture, Design Direction & Implementation Prompt (Native Desktop App + Download Site)

> **КРИТИЧЕСКОЕ ТРЕБОВАНИЕ №1 (НЕ ВЕБ-САЙТ, А НАТИВНОЕ ДЕСКТОПНОЕ ПРИЛОЖЕНИЕ):**
> Основной продукт — это **НЕ веб-сайт и НЕ облачная браузерная вкладка**, а **полноценное нативное настольное приложение (Native Desktop Application)** с компилируемым многопоточным ядром на **Rust + C++20 (OpenCascade / OCCT + 2D Geometric Constraint Solver)** и нативной десктопной оболочкой **Tauri v2**, собираемое в автономные установщики для **Windows 10/11 (`.exe` / `.msi`), macOS (`.dmg` Universal Apple Silicon & Intel) и Linux (`.deb` / `.AppImage`)**.
> Приложение работает **100% офлайн**, использует все ядра процессора (`rayon` / C++ `TBB`), имеет прямой доступ к файловой системе ОС, системным диалогам, ассоциациям файлов (`.kcad`, `.step`, `.stp`, `.iges`, `.stl`), кастомному безрамочному окну ОС и аппаратному GPU.
> Отдельно от десктопного приложения в монорепозитории создаётся **промо-сайт для скачивания установщиков (`apps/download-site`)**, откуда пользователь скачивает `.exe` / `.dmg` / `.AppImage`.

---

## 1. Концепция и Unslop Direction (Пять столпов продукта)

Дизайн-система строится строго по методологии **Unslop** (Damir Sokolovsky, CC BY 4.0) — нулевой толерантности к «AI-slop» (никаких фиолетово-синих градиентов, светящихся неоновых рамок, размытых цветных пятен на фоне, градиентного текста, эмодзи-иконок и крикливых слоганов):

1. **Product (Продукт):** Автономная нативная настольная B-Rep CAD-система (Windows, macOS, Linux) для инженеров, промышленных дизайнеров и конструкторов, сочетающая молниеносное прямое моделирование в духе *Plasticity* со строгим параметрическим деревом истории, размерными эскизами и чертежами по ГОСТ/ISO в духе *Fusion 360*.
2. **Character (Характер):** `exact, tactile, calm` (точный, тактильный, спокойный). Ощущение дорогого фрезерованного инструмента — цифрового микрометра Mitutoyo, станка DMG MORI или камеры Leica.
3. **World (Мир и материалы):** Фрезерованный матовый анодированный алюминий, воронёная инструментальная сталь и графит (в теме **Dark Graphite Studio**) + плотный инженерный ватман и тушь (в теме **Light Drafting Paper**).
4. **Moments (Точки визуального богатства):**
   - **Внутри нативного приложения:** Абсолютно тихий, не отвлекающий графитовый интерфейс окна, где вся глубина цвета и света сосредоточена исключительно на 3D-детали во вьюпорте (металл, фаски, блики MatCap/PBR, янтарная подсветка выбранных B-Rep рёбер, цветная штриховка разреза и диагностические карты кривизны/нависаний).
   - **На промо-сайте скачивания (`download-site`):** Широкая предметная сцена инженерного рабочего стола + живой демонстрационный превью-виджет узла редуктора и блок прямого автоопределения ОС пользователя (`Download for Windows x64 (.exe)` / `macOS (.dmg)` / `Linux (.AppImage)`).
5. **Signature (Фирменная деталь):**
   - Тактильные моноширинные **Keycaps** горячих клавиш (`F`, `C`, `E`, `Q`, `D`, `Space`) прямо в элементах интерфейса.
   - Живой курсорный **HUD-индикатор с микрометрической шкалой нониуса (Vernier Scrub HUD)** при выполнении любой 3D-операции — позволяет тянуть мышью с тактильным шагом `0.1 mm` или мгновенно ввести с клавиатуры формулу `width / 2 - 3.5`.

---

## 2. Нативная Архитектура Монорепозитория (Rust + C++20 OCCT + Tauri v2)

В отличие от браузерных CAD на медленном однопоточном WebAssembly, здесь геометрическое ядро компилируется **в машинный код целевой ОС (x86_64 / ARM64)** без ограничений памяти браузера (никакого лимита 2–4 ГБ WASM heap!):

```text
ploter_a1/ (Kinetic CAD Monorepo)
├── crates/
│   ├── cad-kernel-cpp/          # C++20 статический/динамический слой над OpenCascade (OCCT 7.8)
│   │   ├── brep_ops.cpp         # Fillet (G1/G2), Chamfer, Shell, Loft, Sweep, Pipe, Draft, Split
│   │   ├── booleans.cpp         # Многопоточные BRepAlgoAPI_Fuse / Cut / Common + Keep Tools
│   │   ├── hlr_drawing.cpp      # HLRBRep_Algo (точное удаление невидимых линий для 2D чертежей)
│   │   ├── io_step_iges.cpp     # Нативный чтение/запись STEP (AP214/AP242 с цветами/именами), IGES, STL, 3MF, DXF
│   │   └── mesher.cpp           # Параллельная тесселяция BRepMesh_IncrementalMesh + маппинг TopoDS FaceID/EdgeID
│   │
│   ├── cad-solver/              # Нативный Rust 2D/3D решатель ограничений эскизов + Парсер формул (fx Parameters)
│   │   ├── constraint_solver.rs # Levenberg-Marquardt / Dogleg решатель (Coincident, Tangent, Parallel, Equal, Angle...)
│   │   ├── expr_engine.rs       # Вычислитель параметрических таблиц и единиц измерения (mm, cm, in, deg)
│   │   └── feature_dag.rs       # Параметрическое дерево истории (Timeline, Rollback Bar, Topological Naming)
│   │
│   ├── cad-generators/          # Инженерные генераторы ГОСТ / ISO на нативном B-Rep
│   │   ├── gears.rs             # Эвольвентные прямозубые/косозубые шестерни + шпоночный паз
│   │   ├── fasteners.rs         # Болты, винты DIN 912 / ГОСТ 11738, гайки, шайбы, резьбы М2–М20
│   │   ├── enclosures.rs        # Корпуса под печатные платы (стойки, вентиляционные пазы, крышки Snap-fit)
│   │   └── profiles.rs          # Станочный конструкционный профиль 2020 / 2040, фланцы, подшипники
│   │
│   └── cad-desktop/             # Главное нативное приложение Tauri v2 (src-tauri)
│       ├── main.rs              # Нативное окно ОС, кастомный Titlebar, нативное системное меню, файловые диалоги
│       ├── ipc_binary.rs        # Zero-copy бинарный протокол (Raw Byte Buffers) передачи мешей из Rust в GPU
│       └── hardware_space.rs    # Поддержка 3Dconnexion SpaceMouse / HID контроллеров и горячих клавиш ОС
│
├── apps/
│   ├── studio-ui/               # UI-слой десктопного окна (React 19 + TypeScript + Three.js WebGPU/WebGL2 + React Bits)
│   │   ├── shell/               # Безрамочный нативный Titlebar, Start Hub / Welcome Launcher, вкладки документов
│   │   ├── viewport/            # 60–144 FPS B-Rep рендерер (GLSL MatCap, Zebra, Section Hatch, Sub-shape Picking)
│   │   ├── workspaces/          # Model, 2D Sketch, ISO/GOST Library, Render Studio, 2D Drawing, 3D Print Check
│   │   └── components/          # Строгие Unslop компоненты + адаптированные React Bits примитивы
│   │
│   └── download-site/           # Отдельный промо-сайт продукта для скачивания установщиков (.exe / .dmg / .AppImage)
│
└── .github/workflows/
    └── release-desktop.yml      # Матричная сборка нативных инсталляторов Windows (.exe/.msi), macOS (.dmg), Linux (.deb/.AppImage)
```

### Ключевые преимущества именно нативного приложения перед веб-сайтом:
1. **Zero-Copy Binary IPC (`tauri::ipc::Response` с сырыми байтами):** Rust/C++ отдаёт массивы вершин, нормалей, острых рёбер и `FaceID/EdgeID` напрямую бинарным буфером в GPU без JSON-сериализации и без тормозов браузера.
2. **Многопоточность на всех ядрах CPU:** Тяжёлые скругления сотен рёбер, генерация резьбы М12 или булево вычитание массива отверстий выполняются параллельно в нативных потоках ОС.
3. **Настоящая интеграция с ОС:**
   - Кастомный нативный **Frameless Window Titlebar** (кнопки управления окном Windows/macOS/Linux, вкладки открытых `.kcad` / `.step` деталей как в Fusion 360 / Plasticity, индикатор несохранённых изменений `●`).
   - Ассоциация файлов в системе: двойной клик по `.step` или `.kcad` в Проводнике Windows / Finder открывает деталь прямо в программе.
   - Нативный **Start Hub / Welcome Launcher** при запуске `.exe` (недавние локальные файлы на диске с миниатюрами, быстрое создание детали/сборки/чертежа, шаблоны ГОСТ/ISO).
   - Автономное хранение проектов, пользовательских библиотек материалов и автобэкапов (Crash Recovery каждые 2 минуты) на локальном диске пользователя.

---

## 3. Визуальная система: Unslop (9 проходов) + React Bits в десктопном UI

### А. Манифест «Свежий индустриальный стиль с душой» (Anti-Legacy CAD & Tactile Craft)
Почему SolidWorks, Компас-3D, FreeCAD и даже местами старый Fusion выглядят «устаревшими и душными»? Потому что они облепляют экран тремя этажами серых 90-х ленточных панелей (Ribbons), крошечными цветными иконками 16×16 из эпохи Windows XP, модальными окошками с 40 вкладками и глухими таблицами.
Мы строим **свежую эстетику 2026+ уровня Teenage Engineering × Linear × Plasticity × Leica × Raycast**:

1. **Viewport-First (Воздух и парящие островки вместо глухих стен):**
   - 3D-сцена занимает **100% площади окна от края до края** (даже под боковыми панелями и нижним таймлайном!).
   - Все панели — это **парящие тактильные карточки (Floating Tactile Islands)** с отступом `8px` от краёв окна, матовой графитовой поверхностью (`#18181a` / `92%` плотность без дешёвого мыльного глассморфизма), внутренним верхним микро-бликом фаски `inset 0 1px 0 rgba(255,255,255,0.07)` (как грань фрезерованного анодированного блока!) и возможностью скрыть весь интерфейс одной клавишей `Tab` (`Zen Modeling Mode`).
2. **Физика, микро-отклик и «живые руки» (Душа в каждой мелочи):**
   - **Аналоговая шкала нониуса (Vernier Scale Scrubbing):** Когда тянешь стрелку выдавливания или радиус фаски, рядом с курсором появляется не скучный `input`, а живая бегущая микрометрическая линейка с рисками (как на барабане микрометра или объективе камеры!), где каждое деление тикает визуальным импульсом при прохождении круглых миллиметров.
   - **Механические Keycaps с нажатием:** Хоткеи (`E`, `F`, `C`, `Q`, `Space`) нарисованы как аккуратные физические низкопрофильные клавиши (с нижней гранью `1px`). Когда ты нажимаешь реальную клавишу `F` на клавиатуре — соответствующий keycap на экране физически утапливается на `1px` вниз!
   - **Живой морфинг и фантомный предпросмотр (Ghost B-Rep Preview):** До нажатия `Enter` операция не просто ждёт — ты видишь полупрозрачный янтарный/изумрудный или рубиновый (при `Cut`) рентгеновский фантом будущей геометрии с живыми размерными стрелками прямо в 3D-пространстве.
   - **Опциональный деликатный тактильный звук (Subtle Mechanical UI Audio — выключается в 1 клик):** Едва слышные сухие щелчки микропереключателя при срабатывании объектной привязки (`Snap to Midpoint / Center`) и подтверждении булевой операции — как у приборов Teenage Engineering.
3. **Свежая подача самой 3D-сцены (Никакого серого пластилина из 2005 года):**
   - По умолчанию деталь рендерится с мягким студийным **Screen-Space Ambient Occlusion (SSAO)** в углублениях и отверстиях, антиалиасингом острых B-Rep рёбер с адаптивной толщиной (силуэт чуть плотнее `1.5px`, внутренние гладкие переходы касательности `0.75px` приглушены), бесконечно уходящей в туман координатной сеткой с аккуратными подписями шага (`1 mm / 10 mm / 100 mm`) и мягкой контактной тенью под деталью.
   - Кастомный компактный **3D Gizmo & Navigation Orb** в правом верхнем углу вместо топорного кубика со шрифтом Arial: точёная сфера/октаэдр с осями `X / Y / Z`, которая плавно доворачивает камеру по пружинной кривой без рывков.
4. **Контекстный умный инспектор вместо гигантских диалогов:**
   - Никаких огромных серых окон поверх модели. Выбрал операцию → рядом с моделью плавно вырастает компактная карточка **Context Pill / Command Card** ровно с 3–4 нужными параметрами, переключателями режима в виде тактильных сегментов и кнопками `OK (Enter)` / `Cancel (Esc)`.

---

### Б. Двойная тема (Dual Theme: Dark Graphite Studio & Light Drafting Paper)
Хром окна абсолютно спокойный, чтобы глаза инженера не уставали за 10 часов работы:

| Роль поверхности / текста | Dark Graphite Studio (По умолчанию) | Light Drafting Paper (Чертёжная тема) |
|---|---|---|
| Нативный Titlebar / Боковое дерево / Нижний Таймлайн | `#0f0f10` | `#efe9df` |
| Фон рабочей области / Start Hub | `#141415` | `#f7f4ee` |
| Плавающие инспекторы и модальные окна операций | `#19191b` | `#fdfbf7` |
| Поля ввода / Активные строки / Вторичные кнопки | `#232325` | `#e6dfd3` |
| Разделители (1px Hairline Border) | `rgba(237, 237, 237, 0.08)` | `rgba(31, 27, 22, 0.09)` |
| Основной текст | `#ededed` | `#1f1b16` |
| Вторичный текст | `#a1a1a6` | `#5e554a` |
| Приглушённый текст и контурные иконки (1.5px) | `#85858b` | `#7b7266` |
| Единственный акцент (Выбранная грань/ребро/инструмент) | `#f59e0b` (Precision Amber) | `#d97706` / `#1d4ed8` (Контраст ≥ 4.5:1) |
| Статусы решателя эскиза (Определён / Ошибка) | `#4cc38a` / `#e5484d` | `#16a34a` / `#dc2626` |

### Жёсткие правила Unslop для CAD-интерфейса:
- **Строгая сетка 4px:** Все отступы, высоты строк дерева (`28px` / `32px`), панели (`260px` слева, `280px` справа, `36px` нативный Titlebar, `44px` нижняя лента истории) выровнены по линейке.
- **Типографика:** `Geist` / `Inter` (веса `400` и `500`, sentence case без крикливого КАПСА) + моноширинный `JetBrains Mono` (`tabular-nums`) для всех координат `X / Y / Z`, размеров в мм, углов, формул и массы.
- **Адаптированные компоненты React Bits (`reactbits.dev`) внутри нативного окна:**
  1. **Floating Command Dock:** Компактный нижний док фильтрации топологии (`1` Вершины, `2` Рёбра, `3` Грани, `4` Твёрдые тела) и быстрых групп команд.
  2. **Option Wheel (Radial Pie Menu по `Space` / ПКМ):** Молниеносное круговое меню вокруг курсора в 3D-сцене — зависит от того, что выделено прямо сейчас (ребро → *Fillet / Chamfer / Loop Select*; грань → *Extrude / Push-Pull / Shell / New Sketch on Face*; два тела → *Union / Cut / Intersect*).
  3. **Elastic Slider & Scrub Field:** Инженерные числовые инпуты с зажатием мыши и плавной протяжкой значений с поддержкой модификаторов (`Shift` — грубо ×10, `Alt` — микрошаг `0.01 mm`).
  4. **Animated Command Palette (`Ctrl+K` / `Cmd+K`):** Мгновенный поиск любой CAD-операции, генератора ГОСТ или настройки на **русском и английском языках** (`EN / RU`).
  5. **Spotlight Cards (без неона, деликатный блик `4%`):** Для карточек шаблонов в нативном **Start Hub** и каталоге деталей ГОСТ/ISO.

---

## 4. Гибридная парадигма: «Скорость Plasticity × Строгость Fusion 360»

Приложение устраняет вечный конфликт между быстрыми моделлерами и инженерными САПР:

1. **Прямое моделирование в 1 клавишу (Plasticity UX):**
   - Кликнул ребро → нажал `F` → потянул жёлтый 3D-манипулятор → C++/OCCT в реальном времени строит гладкое сопряжение (`G1` или `G2` Curvature Continuous); нажал `C` прямо в процессе — скругление мгновенно переключилось на фаску (`Chamfer`)!
   - Кликнул грань → нажал `E` (Extrude) или `Q` (Offset / Push-Pull Face) → потянул грань или отверстие, сразу меняя диаметр/высоту; если тело пересекает соседнюю деталь — автоматически подсвечивается режим `Cut` (красный фантом) или `Join` (зелёный/янтарный), плюс галочка **Keep Tools** как в Plasticity.
   - Горячие клавиши выделения цепочек рёбер (`Alt + Click` — Ring/Loop рёбер), скрытия (`H` / `Alt+H`), изоляции детали (`/`).

2. **Параметрическое дерево истории и Формулы (Fusion 360 Rigor):**
   - Внизу окна расположена лента **Parametric Feature Timeline** с ползунком отката времени (**Rollback Bar**). Каждая операция (даже сделанная быстрым хоткеем!) сохраняется как редактируемый шаг истории: `Sketch 1 → Extrude 1 → Fillet 1 → Hole M6 → Mirror 1`.
   - Двойной клик по любой иконке в таймлайне открывает её параметры — меняешь размер, и Rust/C++ граф пересчитывает всю деталь за миллисекунды.
   - Кнопка **Direct Mode (`⚡ Без истории`)** позволяет переключить документ или отдельное импортированное `.STEP`-тело в чистый прямой режим без дерева зависимостей.
   - **Окно параметров и формул (`fx Parameters` — чистый GUI без программирования):** Таблица пользовательских переменных (`length = 120 mm`, `wall = 4 mm`, `bolt_d = 6 mm`, `clearance = 0.2 mm`, `inner_w = length - wall * 2`). Любое поле ввода в программе принимает математические выражения и имена переменных.

---

## 5. Полный состав функциональных модулей десктопного приложения

### 1. Нативный экран запуска (`Start Hub` + Многовкладочное окно ОС)
- Открытие недавних файлов с локального диска (`.kcad`, `.step`, `.stl`, `.iges`) с сохранёнными превью, размером и датой изменения.
- Быстрое создание документа с выбором системы единиц (`mm / g / s` по ГОСТ/ISO или `inch / lb`) и стандарта чертежей (`ЕСКД ГОСТ` / `ISO`).
- Многовкладочный интерфейс в заголовке нативного окна (можно держать открытыми сразу несколько деталей и чертежей).
- Двуязычный интерфейс **EN / RU** в 1 клик (с профессиональными русскими терминами САПР: *Выдавливание, Вращение, По сечениям, По траектории, Сопряжение, Фаска, Оболочка, Уклон, Эскиз, Резьба*).

### 2. Воркспейс `MODEL` (Твердотельное и поверхностное B-Rep моделирование)
- **Примитивы:** Параллелепипед, Цилиндр, Сфера, Конус, Тор, Труба вдоль кривой (`Pipe`), Пружина/Спираль (`Helix / Coil`).
- **Операции по эскизам:** `Extrude` (`E` — в одну/обе стороны, симметрично, до выбранной грани `To Object`, с уклоном), `Revolve` (`V`), `Sweep` (`S` — по 3D-пути), `Loft` (`L` — по нескольким сечениям с направляющими).
- **Операции над топологией:** `Fillet` (`F` — постоянный и переменный радиус), `Chamfer` (`C` — равные катеты / катет и угол), `Shell` (`H` — тонкостенная оболочка с выбором удаляемых граней), `Draft` (литейный уклон), `Push/Pull Offset Face` (`Q`), `Delete Face & Heal` (удаление скруглений/отверстий на импортированных STEP-моделях с автозалечиванием!).
- **Булевы и разбиение:** `Union`, `Subtract / Cut` (с сохранением режущего тела *Keep Tools*), `Intersect`, `Split Body` и `Split Face` плоскостью или кривой.
- **Массивы и симметрия:** `Move / Copy / Rotate` с перестановкой Pivot-точки на любую привязку, `Mirror` (зеркало тел и фич), `Rectangular Pattern` (1D/2D массив), `Circular Pattern` (круговой массив вокруг любой цилиндрической грани или оси).
- **Вспомогательная геометрия:** Смещённая плоскость (`Offset Plane`), плоскость под углом к ребру, средняя плоскость (`Midplane` между двумя гранями), плоскость по 3 точкам, конструктивные оси и точки.

### 3. Воркспейс `2D SKETCH` (Параметрический решатель эскизов)
- Создание эскиза на любой плоской грани детали или базовой плоскости с автопроекцией силуэтов и рёбер (`Project Geometry — P`) и режимом разреза детали по плоскости эскиза (`Slice Graphics` как во Fusion 360!).
- **Геометрия:** Отрезок (`L`), осевая/вспомогательная линия (`X`), прямоугольники (по 2 точкам, из центра, по 3 точкам), окружности, дуги, многоугольники, пазы (`Straight & Arc Slot`), сплайны, скругление/фаска угла эскиза, обрезка (`Trim — T`), удлинение (`Extend`), эквидистанта контура (`Offset — O`).
- **Ограничения (Constraints):** Совпадение, Горизонтальность, Вертикальность, Перпендикулярность, Параллельность, Касательность, Равенство (`=`), Концентричность, Середина, Симметрия, Фиксация + умные размеры **Smart Dimension (`D`)** с формулами.

### 4. Воркспейс `ISO / ГОСТ LIBRARY` (Инженерные генераторы)
- **Зубчатые передачи:** Прямозубые, косозубые цилиндрические шестерни и зубчатые рейки (модуль `m`, число зубьев `Z`, угол профиля `20°`, ступица, отверстие и шпоночный паз по ГОСТ 23360 / DIN 6885).
- **Мастер резьбы и крепежа (М1.6 — М24):** Нарезание честной 3D-геометрии метрической резьбы ISO на валах и в отверстиях (с автоматическим допуском под 3D-печать!), генератор винтов DIN 912 / ГОСТ 11738, потайных DIN 7991, болтов и гаек DIN 933/934, шайб, плюс мастер отверстий с цековкой (*Counterbore*) и зенковкой (*Countersink*).
- **Корпуса РЭА (PCB Enclosures):** Параметрический генератор разборных корпусов под печатные платы (стойки под винты, четверть/защёлка по периметру крышки, вентиляционные решётки, вырезы под разъёмы USB-C / RJ45 / питание, проушины крепления на стену / DIN-рейку).
- **Станочные компоненты:** Профили `2020`, `2040`, `4040` V-Slot / T-Slot, подшипники качения (`608`, `6000`, `6200`, линейные `LM8UU`), валы и муфты.

### 5. Воркспейс `INSPECT & 3D PRINT CHECK` (Метрология и подготовка к печати)
- **Точные измерения (`I`):** Минимальное расстояние между любыми гранями, осями цилиндров, рёбрами и вершинами с раскладкой `ΔX, ΔY, ΔZ`, измерение углов, диаметров и площадей.
- **Масса и материалы:** Встроенный справочник плотностей (*Алюминий Д16Т / АМг6 / 6061, Сталь 45 / 12Х18Н10Т, Титан ВТ6, Латунь Л63, Медь, PLA, PETG, ABS, Nylon PA12*) → точный объём, масса и 3D-маркер Центра Масс (`CoG`).
- **Анализ поверхностей и разрезы:** Секущая плоскость со штриховкой по металлу/пластику (`Section Analysis`), полосы кривизны `Zebra Stripes`, анализ углов литейного уклона.
- **Проверка под 3D-печать:** Контроль замкнутости тела (`Manifold Check`), подсветка опасных нависаний `> 45°` и тонких стенок, кнопка `Уложить гранью на стол (Lay Flat)`, пресеты габаритов популярных 3D-принтеров и прямой экспорт в `STL / 3MF` (плюс кнопка «Открыть напрямую в Bambu Studio / OrcaSlicer / PrusaSlicer» через системный вызов ОС!).

### 6. Воркспейс `RENDER STUDIO` и `2D DRAWING` (Чертежи ЕСКД ГОСТ / ISO)
- **Render Studio:** Студийные MatCap-шейдеры в стиле Plasticity + физические PBR-материалы (анодированный металл, шлифованная сталь, карбон, матовый пластик, поликарбонат), настройка HDRI-освещения, контактных теней, глубины резкости и сохранение рендера в 4K PNG на диск.
- **2D Чертёж (ГОСТ / ISO):** Генерация векторных ортогональных видов и разрезов через нативный **OpenCascade HLR**, рамка и основная надпись (штамп по **ГОСТ 2.104 ЕСКД** или **ISO 7200** с автозаполнением названия детали, материала, массы и масштаба!), нанесение размеров, осевых линий и экспорт в **DXF** (для ЧПУ/лазера/плоттера), **SVG** и **PDF**.

### 7. Отдельный промо-сайт скачивания (`apps/download-site`)
- Построен строго по канонам **Unslop** для лендингов: предметная инженерная сцена в первом экране, интерактивный 3D-узел, автоопределение ОС посетителя и кнопки скачивания нативных сборок (`KineticCAD-Setup-x64.exe`, `KineticCAD-Universal.dmg`, `KineticCAD-x86_64.AppImage`), таблица сравнения возможностей и системных требований.

### 8. Установка в 1 клик (Zero-Touch Bootstrap) и Автообновление с GitHub
Пользователь или инженер не должен руками ставить компиляторы, SDK, WebView2, искать библиотеки по сайтам или собирать проект вручную:

1. **Двойной контур автообновления с GitHub прямо внутри программы:**
   - **Бинарный OTA-апдейтер с GitHub Releases (`tauri-plugin-updater`):** При запуске и в фоне приложение проверяет `latest.json` в релизах репозитория `danilka-revin/ploter_a1` на GitHub. Если вышла новая версия — в статус-баре и Titlebar аккуратно загорается спокойная капсула `Update v0.X available` (с просмотром списка изменений Changelog, прогресс-баром скачивания, проверкой цифровой подписи и перезапуском в 1 клик с автовосстановлением открытых вкладок деталей!).
   - **Git-Branch Self-Updater (для клонированной из GitHub рабочей папки):** Если приложение запущено локально через `run-windows.cmd` / `run.sh` из git-клона, прямо в меню `Система → Обновить из GitHub (main)` доступна проверка новых коммитов в `origin/main`, автоматический `git pull --ff-only`, докачка изменившихся пакетов, пересборка нативного бинарника и горячий перезапуск окна.

2. **Установка с минимальным вмешательством («Скачал / запустил один скрипт — всё поставилось само»):**
   - **Для готовых релизов (End-User Zero-Setup):**
     - **Windows 10/11:** Автономный NSIS-установщик `KineticCAD-Setup-x64.exe` — сам тихо проверяет и докачивает `Microsoft Edge WebView2 Runtime` и `VC++ Redistributable` (если их нет на чистой Windows), прописывает ассоциации `.kcad / .step / .stp / .stl` и создаёт ярлык на Рабочем столе и в меню «Пуск».
     - **Linux:** Самодостаточный `AppImage` (не требует установки вообще) + `.deb` пакет, автоматически подтягивающий системные зависимости `apt`.
     - **macOS:** Универсальный `.dmg` (Apple Silicon + Intel) с перетаскиванием в `Applications`.
   - **Для установки прямо из GitHub-репозитория в 1 клик (Bootstrap-установщики в корне проекта):**
     - `install-windows.cmd` + `install-windows.ps1` (запускается двойным кликом в Windows без возни с политиками PowerShell): сам проверяет наличие и при отсутствии **автоматически скачивает и тихо ставит** через `winget` / прямые официальные дистрибутивы `Git`, `Node.js LTS`, `Rustup (cargo/rustc)`, `MSVC C++ Build Tools` и `WebView2`, сам подтягивает все зависимости (`npm` + `cargo` + предсобранные/вендорные бинарники CAD-ядра), собирает нативный `.exe`, создаёт ярлык на Рабочем столе и скрипт быстрого запуска `run-windows.cmd`.
     - `install-linux.sh` (Ubuntu / Debian / Mint / Fedora / Arch): сам определяет пакетный менеджер (`apt` / `dnf` / `pacman`), ставит системные пакеты (`libwebkit2gtk-4.1-dev`, `build-essential`, `cmake`, `curl`, `pkg-config`), ставит `Node.js LTS` и `Rustup` без ручной настройки `PATH`, собирает нативный бинарник и регистрирует `.desktop`-ярлык в меню приложений ОС.
     - `install-macos.sh`: автоматически проверяет Xcode Command Line Tools, `Node.js` и `Rustup`, собирает `.app` бандл и кладёт ярлык.

---

## 6. Мастер-Промпт для реализации (Copy-Paste Ready Blueprint)

```markdown
# MASTER IMPLEMENTATION PROMPT: KINETIC CAD — Native Cross-Platform Desktop B-Rep CAD (Rust + C++20 OpenCascade + Tauri v2)

CRITICAL REQUIREMENT: DO NOT build a web-only SaaS or browser-bound toy. Build a REAL NATIVE DESKTOP APPLICATION compiled to standalone installers for Windows (.exe / .msi), macOS (.dmg Universal), and Linux (.deb / .AppImage) using a Rust + C++20 OpenCascade (OCCT) multi-threaded backend and a Tauri v2 frameless native desktop shell, accompanied by a separate `apps/download-site` product page for downloading the native installers.

## 1. Native System Architecture & Monorepo Layout
Replace the existing repository contents cleanly with a structured workspace:
- `crates/cad-kernel` & `crates/cad-solver` (Rust + C++20 FFI / OCCT):
  - Native multi-threaded B-Rep solid & surface kernel (Primitives, Extrude, Revolve, Sweep, Loft, Variable/Constant Fillet G1/G2, Chamfer, Shell, Draft, Offset/Push-Pull Face, Delete-and-Heal Face, Split Body, Boolean Fuse/Cut/Common with Keep-Tools, Linear/Circular Patterns, Mirror).
  - Native 2D geometric constraint solver (Levenberg-Marquardt) + `fx` parametric expression evaluator supporting units (`mm`, `cm`, `in`, `deg`) and cross-feature variable references.
  - Parametric Feature DAG Evaluator with persistent topological naming, Rollback Bar support, and toggleable Direct Mode (history-free Plasticity workflow).
  - Native OpenCascade HLR (`HLRBRep_Algo`) hidden-line removal engine for exact 2D technical drawings, plus native STEP (AP214/AP242), IGES, Binary/ASCII STL, 3MF, OBJ, DXF, and SVG file importers/exporters, and native `.kcad` project files with local crash-recovery autosave.
  - Zero-copy binary IPC (`tauri::ipc::Response` raw byte buffers) streaming triangulated face buffers, sharp/smooth B-Rep edge polylines, and topological `FaceID / EdgeID / VertexID` lookup tables directly to the GPU viewport.
- `crates/cad-desktop` (`src-tauri` — Tauri v2 Native Shell):
  - Custom frameless OS window with native window controls, multi-document tabs, dirty-state indicators, native OS file dialogs, OS file-type associations (`.kcad`, `.step`, `.stp`, `.stl`), and external slicer handoff ("Send to OrcaSlicer / PrusaSlicer / Bambu Studio").
  - Native offline Start Hub / Welcome Launcher displaying recent local files from disk, unit/standard presets (GOST ESKD / ISO), and mechanical starter assemblies.
- `apps/studio-ui` (Desktop Window UI — React 19, TypeScript, Tailwind v4, Three.js WebGPU/WebGL2):
  - High-refresh-rate (60–144 FPS) B-Rep viewport with sub-shape picking (Vertex/Edge/Face/Body), custom crease/silhouette shaders, MatCap & Zebra GLSL shaders, Section Plane with cross-hatching, interactive 3D gizmos (Move/Rotate, Extrude arrow, live Fillet/Chamfer drag handle), interactive 3D ViewCube, and mouse navigation presets (Plasticity, Fusion 360, Blender, Trackpad).
- `apps/download-site`:
  - Standalone product showcase and installer download website detecting Windows / macOS / Linux and presenting live 3D engineering previews.
- `.github/workflows/release-desktop.yml` & Zero-Touch Install / GitHub Auto-Updater:
  - Cross-platform CI/CD pipeline compiling native binaries, installers (`.exe` NSIS with silent WebView2/VC++ bootstrapper, `.msi`, `.dmg` Universal, `.deb`, `.AppImage`), and `latest.json` updater manifests published automatically to GitHub Releases.
  - **Built-in Dual GitHub Auto-Updater:**
    1. Native OTA binary updater (`tauri-plugin-updater`) polling `danilka-revin/ploter_a1` GitHub Releases on startup/on-demand, displaying a quiet titlebar update pill with changelog, progress bar, signature verification, and 1-click restart with session/tab restoration.
    2. Git-clone self-updater (`Update from GitHub main` inside Settings/System menu) for source installations: checks `origin/main` commit status, runs `git pull --ff-only`, fetches any new dependencies, rebuilds incrementally, and relaunches the app.
  - **Zero-Touch One-Command Bootstrap Installers in Repo Root:**
    - `install-windows.cmd` + `install-windows.ps1` (ExecutionPolicy-safe double-click installer): automatically detects, downloads, and silently installs missing toolchains/runtimes (`Git`, `Node.js LTS`, `Rustup`, `MSVC Build Tools`, `WebView2`, prebuilt OCCT/CAD native libs), compiles the native `.exe`, and creates Desktop/Start Menu shortcuts + `run-windows.cmd`.
    - `install-linux.sh` & `install-macos.sh`: auto-detects OS package manager (`apt`/`dnf`/`pacman`/`brew`), installs required native libraries (`webkit2gtk-4.1`, `build-essential`, `cmake`, `pkg-config`), bootstraps `Rustup` and `Node.js LTS` automatically, builds the native desktop binary, and registers OS `.desktop` / `.app` launcher entries + `run.sh`.

## 2. Strict Unslop Design System + Anti-Legacy Tactile Soul + Curated React Bits
Follow Damir Sokolovsky's Unslop methodology rigorously while crafting a fresh, soulful 2026 industrial aesthetic (inspired by Teenage Engineering, Linear, Plasticity, Leica, and Raycast — zero dated 1990s CAD ribbons, zero Windows XP colorful mini-icons, zero bloated modal dialogs):
- **Viewport-First Floating Architecture:** The 3D viewport spans 100% edge-to-edge of the window. Sidebars, the feature timeline, and toolbars float as precision-machined tactile islands (`8px` inset from window edges, subtle top anodized bevel `inset 0 1px 0 rgba(255,255,255,0.07)`), collapsible instantly via `Tab` (Zen Mode).
- **Soulful Micro-Craft & Tactile Physics:**
  - **Live Vernier Scale Scrub HUD:** Dragging any dimension/handle displays an animated micrometer ruler tick-scale right beside the cursor that visually ticks on whole millimeters while accepting instant math expressions.
  - **Depressible Mechanical Keycaps:** Keyboard shortcut badges (`E`, `F`, `C`, `Q`, `Space`) physically depress `1px` in real time when the user presses the corresponding hardware key.
  - **Ghost B-Rep Preview:** Active operations render translucent amber (`Join` / `New`) or ruby (`Cut`) X-ray solid previews with live 3D leader-line dimensions before committing.
  - **Optional Micro-Acoustic Feedback (toggleable):** Subtle, dry mechanical ticks via WebAudio/Native Audio on geometric snaps (Midpoint, Center, Tangent) and feature commits.
  - **Studio-Grade Default Viewport:** Built-in SSAO cavity shading, soft ground contact shadow, infinite distance-fading metric grid with step labels (`1mm / 10mm / 100mm`), silhouette-weighted B-Rep crease edges, and a precision-machined 3D Navigation Orb/ViewCube.
- **Zero AI Slop:** No purple/blue gradients, no neon glows, no blurred background blobs, no gradient text, no emoji labels, no uppercase wide-tracked headers, no exclamation marks or hype copy.
- **Dual Theme Tokens:**
  - *Dark Graphite Studio:* `#0f0f10` chrome/titlebar, `#141415` surround, `#19191b` floating islands, `#232325` tactile controls, `rgba(237,237,237,0.08)` 1px hairlines, `#ededed` / `#a1a1a6` / `#85858b` text ramp, Precision Amber `#f59e0b` single functional accent.
  - *Light Drafting Paper:* `#efe9df` chrome, `#f7f4ee` surround, `#fdfbf7` floating islands, `#e6dfd3` controls, `rgba(31,27,22,0.09)` hairlines, `#1f1b16` / `#5e554a` / `#7b7266` text ramp, high-contrast drafting accent (>=4.5:1).
- **Typography, Grid & Icons:** 4px spacing grid everywhere; `Geist`/`Inter` (400/500 weights, sentence case) + `JetBrains Mono` (`tabular-nums`) for all coordinates, dimensions, tolerances, formulas, and keycap badges; `lucide-react` + custom precision CAD SVG icons at 16px / 1.5px stroke.
- **React Bits Primitives (Tactile & Disciplined):**
  - **Floating Command Dock** (bottom topology filter `1-4` + primary tool groups), **Radial Option Wheel** (`Space` / RMB contextual pie menu), **Elastic Scrub Input** fields, **Animated Command Palette** (`Ctrl/Cmd+K`), and subtle **Spotlight Cards** in the Start Hub and ISO/GOST Library.
- **Bilingual EN / RU:** Instant switch between English and accurate Russian CAD terminology (ЕСКД / машиностроительные термины).

## 3. Complete Engineering Workspaces Inside the Desktop App
1. **Start Hub (Launcher)** — Recent local disk projects, quick templates, unit & standard setup.
2. **Model & 2D Sketch** — Direct Plasticity-speed hotkeys + Fusion 360 Parametric Timeline with Rollback Bar, `fx Parameters` formula table (GUI-only, no coding required), full 2D constrained sketcher with Slice Graphics and Smart Dimensions.
3. **ISO / GOST Mechanical Library** — Native parametric generators for Involute Spur/Helical Gears with keyways, Metric Threads & Fasteners (M1.6–M24 DIN/GOST bolts, nuts, counterbore/countersink holes), PCB Enclosures, and 2020/2040 Aluminum Extrusions + Bearings.
4. **Inspect & 3D Print Check** — Exact B-Rep Measure tool (`I`), Material & Mass/CoG calculator, Section Plane, Zebra Stripes, Manifold validator, Overhang >45° heatmap, Lay-Flat-on-Bed, and direct OS handoff to desktop slicers.
5. **Render Studio & 2D Technical Drawing** — MatCap/PBR studio renderer with 4K local disk export + OpenCascade HLR multi-view 2D Drawings with GOST 2.104 (ЕСКД) & ISO 7200 title blocks, dimensions, centerlines, and native DXF / SVG / PDF export.
```

---

## 7. Поэтапный план разработки (Roadmap)

### Этап 1 — Очистка репозитория и нативный каркас Монорепо (`Tauri v2 + Rust/C++ + Workspace`)
- Полная замена старого BMS-кода чистой структурой монорепозитория (`crates/*` для Rust/C++ ядра и десктопной оболочки Tauri v2 + `apps/studio-ui` и `apps/download-site`).
- Настройка кастомного безрамочного десктопного окна (Frameless Titlebar с вкладками документов, нативными меню, горячими клавишами ОС и файловыми диалогами сохранения/открытия на диске), темы `Dark Graphite` + `Light Drafting` и локализации `EN / RU`.

### Этап 2 — Нативное многопоточное B-Rep CAD ядро, Решатель эскизов и Движок формул `fx`
- Реализация в `crates/cad-kernel` и `crates/cad-solver` твердотельного B-Rep конвейера (связка Rust + C++ OpenCascade / аналитический B-Rep), бинарного zero-copy IPC-протокола передачи мешей/топологии, решателя 2D-ограничений и параметрического графа истории (**Timeline + Rollback + Direct Mode**).

### Этап 3 — Высокочастотный 3D-вьюпорт, Хоткеи Plasticity и Примитивы React Bits
- Сборка десктопного 3D-вьюпорта с топологическим выбором вершин/рёбер/граней/тел, 3D-манипуляторами реального времени (`Extrude`, `Fillet`, `Chamfer`, `Push/Pull`, `Move/Rotate`), **ViewCube**, курсорным нониусом **Vernier Scrub HUD**, нижним **Floating Dock** и круговым **Radial Option Wheel** по `Space`.

### Этап 4 — 2D Эскизник, Библиотека ГОСТ / ISO и Инженерная инспекция
- Подключение полноценного режима 2D-эскиза на гранях с `Slice Graphics` и умными размерами `D`.
- Внедрение генераторов шестерён, резьбы и крепежа М2–М20, корпусов под платы (PCB) и станочных профилей, а также инструментов `Measure`, расчёта массы/Центра Масс, `Section Analysis`, `Zebra` и `3D Print Check` (с отправкой файла во внешний слайсер).

### Этап 5 — Render Studio, 2D Чертежи по ГОСТ/ISO и Файловый ввод-вывод (`STEP / STL / DXF`)
- Реализация студийного рендера в локальный 4K PNG и генератора 2D-чертежей со штампом **ЕСКД ГОСТ 2.104 / ISO 7200** и выгрузкой в `DXF / SVG / PDF`.
- Подключение нативного чтения/записи `.kcad`, `.step`, `.stl`, `.obj`, `.dxf` напрямую в файловую систему компьютера.

### Этап 6 — Автообновление с GitHub, Установка в 1 клик (Zero-Touch), Сайт скачивания и Unslop Redline
- Встраивание двойного модуля **автообновления из GitHub** (`tauri-plugin-updater` по релизам GitHub + самообновление из ветки `main` с автовосстановлением открытых вкладок).
- Написание полностью автоматических установщиков `install-windows.cmd` / `install-windows.ps1`, `install-linux.sh`, `install-macos.sh` (сами скачивают и ставят недостающие компиляторы/рантаймы/зависимости, собирают нативное приложение и вешают ярлык на Рабочий стол) + настройка `.github/workflows/release-desktop.yml` для публикации готовых `.exe / .dmg / .AppImage` и манифеста `latest.json`.
- Сборка промо-сайта `apps/download-site` и финальный прогон всех 9 проходов **Unslop** (ритм 4px, типографика, тактильные анимации, контраст обеих тем, отсутствие визуального мусора).
