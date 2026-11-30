# confid.cad — Native Cross-Platform B-Rep 3D CAD Studio

Нативное настольное 3D CAD-приложение (**Windows `.exe`/`.msi`, macOS `.dmg`, Linux `.deb`/`.AppImage`**), объединяющее скорость прямого моделирования **Plasticity** со строгостью параметрического дерева, таблицей формул `fx`, генераторами **ГОСТ / ISO** и чертежами **ЕСКД ГОСТ 2.104** в духе **Fusion 360**.

Полная архитектурная спецификация и дизайн-дирекшн (Unslop + React Bits): [`CAD_MASTER_PLAN.md`](CAD_MASTER_PLAN.md).

---

## Быстрая установка в 1 клик (все зависимости скачиваются сами)

### Windows 10 / 11 x64
```powershell
git clone https://github.com/danilka-revin/ploter_a1.git
cd ploter_a1
.\install-windows.cmd
```
Скрипт автоматически проверяет и при необходимости тихо устанавливает `Git`, `Node.js LTS`, `Rustup`, `C++ Build Tools` и `WebView2`, собирает нативный `.exe` и создаёт ярлык **confid.cad** на Рабочем столе.

### Linux (Ubuntu / Debian / Mint / Fedora / Arch)
```bash
git clone https://github.com/danilka-revin/ploter_a1.git
cd ploter_a1
bash install-linux.sh
```

### macOS (Apple Silicon & Intel)
```bash
git clone https://github.com/danilka-revin/ploter_a1.git
cd ploter_a1
bash install-macos.sh
```

---

## Структура монорепозитория

- `crates/cad-kernel-cpp` — C++20 вычислительный мост B-Rep метрологии (объём по теореме Остроградского-Гаусса, центр масс, замкнутость сетки, углы нависания `> 45°` и опциональная линковка системного OpenCascade OCCT).
- `crates/cad-solver` — Нативный Rust решатель 2D-ограничений эскизов (Levenberg-Marquardt), парсер формул и единиц измерения `fx` (`mm`, `cm`, `in`, `deg`) и граф параметрической истории (`ParametricDag`).
- `crates/cad-generators` — Машиностроительные генераторы по ГОСТ 23360 / DIN / ISO (эвольвентные шестерни со шпоночным пазом, резьбы и крепёж М2–М20).
- `crates/cad-desktop` — Нативная десктопная оболочка **Tauri v2** (безрамочное окно ОС, ассоциации файлов `.kcad`, `.step`, `.stp`, `.stl`, передача моделей в OrcaSlicer / Bambu Studio / PrusaSlicer, двойной модуль автообновления с GitHub).
- `apps/studio-ui` — Графическое ядро студии (OpenCascade B-Rep WebWorker, Three.js Z-up вьюпорт с GLSL шейдерами Zebra и Overhang, 2D-эскизник, генераторы ГОСТ/ISO, Render Studio и векторные 2D-чертежи HLR со штампом ЕСКД ГОСТ 2.104).
- `apps/download-site` — Отдельный промо-сайт загрузки нативных установщиков под Windows, macOS и Linux.
- `.github/workflows/release-desktop.yml` — Автоматическая матричная сборка релизных инсталляторов и манифеста OTA-обновлений `latest.json` в GitHub Releases.
