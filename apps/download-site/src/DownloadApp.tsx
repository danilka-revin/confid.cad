import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Cpu, Download, FileSpreadsheet, GitBranch, Layers, Terminal } from 'lucide-react';

type DetectedOs = 'windows' | 'macos' | 'linux';

function detectClientOs(): DetectedOs {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('linux')) return 'linux';
  return 'windows';
}

const LiveMachinedPreview: React.FC = () => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'metal' | 'wire'>('metal');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth || 520, el.clientHeight || 380);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(34, (el.clientWidth || 520) / (el.clientHeight || 380), 0.1, 500);
    cam.position.set(6.5, 4.8, 7.2);
    cam.lookAt(0, 0.2, 0);

    scene.add(new THREE.HemisphereLight(0xfff8eb, 0x1c1a18, 1.1));
    const dir = new THREE.DirectionalLight(0xffffff, 1.8);
    dir.position.set(8, 12, 10);
    scene.add(dir);

    const group = new THREE.Group();
    const matAlu = new THREE.MeshStandardMaterial({
      color: 0x9aa0a8,
      metalness: 0.86,
      roughness: 0.26,
      wireframe: mode === 'wire',
    });
    const matBrass = new THREE.MeshStandardMaterial({
      color: 0xd4a853,
      metalness: 0.88,
      roughness: 0.24,
      wireframe: mode === 'wire',
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.6, 48), matAlu);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 1.6, 48), matAlu);
    boss.position.y = 0.8;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.18, 20, 48), matBrass);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.35;

    group.add(base, boss, ring);
    scene.add(group);

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      group.rotation.y += 0.0045;
      renderer.render(scene, cam);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
      el.innerHTML = '';
    };
  }, [mode]);

  return (
    <div className="relative rounded-[16px] bg-[#191816] border border-[var(--border-hairline)] overflow-hidden h-[380px]">
      <div ref={ref} className="w-full h-full" />
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[12px]">
        <span className="mono text-[var(--text-muted)]">CNC-Actuator-Assembly.step</span>
        <div className="flex gap-1">
          <button
            onClick={() => setMode('metal')}
            className={`h-7 px-2.5 rounded-[6px] mono text-[11px] ${
              mode === 'metal'
                ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-medium'
                : 'bg-[#24221f] text-[var(--text-secondary)]'
            }`}
          >
            Anodized
          </button>
          <button
            onClick={() => setMode('wire')}
            className={`h-7 px-2.5 rounded-[6px] mono text-[11px] ${
              mode === 'wire'
                ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-medium'
                : 'bg-[#24221f] text-[var(--text-secondary)]'
            }`}
          >
            Wireframe
          </button>
        </div>
      </div>
    </div>
  );
};

export const DownloadApp: React.FC = () => {
  const [os, setOs] = useState<DetectedOs>('windows');
  const [lang, setLang] = useState<'ru' | 'en'>('ru');

  useEffect(() => {
    setOs(detectClientOs());
  }, []);

  const releaseBase = 'https://github.com/danilka-revin/ploter_a1/releases/latest/download';
  const installers: Record<DetectedOs, { label: string; file: string; size: string }> = {
    windows: {
      label: lang === 'ru' ? 'Скачать для Windows 10/11 x64' : 'Download for Windows 10/11 x64',
      file: 'confid.cad_0.4.0_x64-setup.exe',
      size: '22.4 MB • NSIS Zero-Touch Installer',
    },
    macos: {
      label: lang === 'ru' ? 'Скачать для macOS Universal' : 'Download for macOS Universal',
      file: 'confid.cad_0.4.0_universal.dmg',
      size: '24.8 MB • Apple Silicon & Intel',
    },
    linux: {
      label: lang === 'ru' ? 'Скачать для Linux x86_64' : 'Download for Linux x86_64',
      file: 'confid.cad_0.4.0_amd64.AppImage',
      size: '26.1 MB • Portable AppImage / .deb',
    },
  };

  const primary = installers[os];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Quiet Navigation */}
      <header className="h-16 max-w-[1280px] w-full mx-auto px-6 flex items-center justify-between border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] mono text-[12px] font-semibold flex items-center justify-center">
            C
          </div>
          <span className="text-[15px] font-medium">confid.cad</span>
          <span className="mono text-[11px] text-[var(--text-muted)] px-2 py-0.5 rounded bg-[#24221f]">
            v0.4.0 Native
          </span>
        </div>

        <div className="flex items-center gap-4">
          <a
            href="https://github.com/danilka-revin/ploter_a1"
            target="_blank"
            rel="noreferrer"
            className="text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5"
          >
            <GitBranch size={14} />
            <span>GitHub Repository</span>
          </a>
          <button
            onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}
            className="h-8 px-2.5 rounded-[6px] bg-[#24221f] mono text-[12px] text-[var(--text-secondary)]"
          >
            {lang.toUpperCase()}
          </button>
        </div>
      </header>

      {/* Asymmetric Split Hero (Unslop Pass 6) */}
      <main className="max-w-[1280px] w-full mx-auto px-6 py-16 flex flex-col gap-20">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div className="mono text-[12px] text-[var(--accent)]">
              Rust + C++20 OpenCascade • Windows, macOS, Linux
            </div>
            <h1 className="text-[38px] leading-[44px] font-medium tracking-tight">
              {lang === 'ru'
                ? 'Нативная настольная 3D САПР со скоростью Plasticity и строгостью Fusion 360'
                : 'Native desktop B-Rep 3D CAD with direct speed and parametric rigor'}
            </h1>
            <p className="text-[16px] leading-[25px] text-[var(--text-secondary)]">
              {lang === 'ru'
                ? 'Никаких браузерных подписок и тормозов облака. Настоящее твердотельное ядро B-Rep, параметрическое дерево истории, таблица формул fx, генераторы ГОСТ/ISO и чертежи ЕСКД со встроенным автообновлением с GitHub.'
                : 'Standalone native desktop binaries with multi-threaded B-Rep booleans, G1/G2 fillets, 2D constrained sketches, ISO/GOST mechanical library, and HLR technical drawings.'}
            </p>

            {/* Primary OS Download CTA */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-1">
              <a
                href={`${releaseBase}/${primary.file}`}
                className="h-12 px-6 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] font-medium text-[14px] inline-flex items-center gap-2.5 hover:opacity-95"
              >
                <Download size={17} strokeWidth={1.8} />
                <span>{primary.label}</span>
              </a>

              <div className="flex items-center gap-1">
                {(['windows', 'macos', 'linux'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setOs(k)}
                    className={`h-9 px-3 rounded-[8px] text-[12px] capitalize ${
                      os === k
                        ? 'bg-[#24221f] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div className="mono text-[12px] text-[var(--text-muted)]">{primary.size}</div>
          </div>

          <div className="lg:col-span-6">
            <LiveMachinedPreview />
          </div>
        </section>

        {/* Zero-Touch Source Install Box */}
        <section className="rounded-[16px] bg-[#191816] border border-[var(--border-hairline)] p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[var(--accent)] text-[13px] mono">
              <Terminal size={15} />
              <span>Zero-Touch GitHub Bootstrap</span>
            </div>
            <h2 className="text-[22px] font-medium">
              {lang === 'ru'
                ? 'Установка из репозитория в одну команду — все зависимости скачаются сами'
                : 'One-command bootstrap — toolchains and libraries install automatically'}
            </h2>
            <p className="text-[14px] text-[var(--text-secondary)]">
              {lang === 'ru'
                ? 'Установщик сам проверит и тихо докачает Git, Node LTS, Rustup, C++ Build Tools и WebView2, соберёт нативный .exe и создаст ярлык на Рабочем столе.'
                : 'The bootstrap script detects and installs missing compilers/runtimes silently, compiles the native app, and creates an OS desktop launcher.'}
            </p>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-3 mono text-[12px]">
            <div className="rounded-[10px] bg-[#12110f] border border-[var(--border-hairline)] p-4">
              <div className="text-[var(--text-muted)] mb-1"># Windows 10 / 11 PowerShell / CMD</div>
              <div className="text-[var(--text-primary)]">
                git clone https://github.com/danilka-revin/ploter_a1.git && cd ploter_a1 && .\install-windows.cmd
              </div>
            </div>
            <div className="rounded-[10px] bg-[#12110f] border border-[var(--border-hairline)] p-4">
              <div className="text-[var(--text-muted)] mb-1"># Ubuntu / Debian / Fedora / Arch</div>
              <div className="text-[var(--text-primary)]">
                git clone https://github.com/danilka-revin/ploter_a1.git && cd ploter_a1 && bash install-linux.sh
              </div>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5 pb-12">
          {[
            {
              icon: Cpu,
              title: lang === 'ru' ? 'Ядро Rust + C++20 OpenCascade' : 'Rust + C++20 B-Rep Core',
              desc:
                lang === 'ru'
                  ? 'Честная твердотельная топология, скругления, фаски, оболочки, булевы с сохранением инструмента и STEP AP214.'
                  : 'True solid topology, fillets, chamfers, shells, Keep-Tool booleans, and native STEP AP214 exchange.',
            },
            {
              icon: Layers,
              title: lang === 'ru' ? 'Прямые хоткеи + Дерево истории' : 'Direct Hotkeys + Timeline',
              desc:
                lang === 'ru'
                  ? 'Мгновенные клавиши E / F / C / Q / Space с микрометрическим нониусом у курсора и полным откатом Rollback Bar.'
                  : 'Single-key operations with live micrometer vernier scrubbing and non-destructive feature rollback.',
            },
            {
              icon: FileSpreadsheet,
              title: lang === 'ru' ? 'Генераторы ГОСТ и Чертежи ЕСКД' : 'GOST / ISO Library & HLR',
              desc:
                lang === 'ru'
                  ? 'Шестерни со шпоночным пазом ГОСТ 23360, крепёж М3–М12, корпуса плат и векторные чертежи DXF/SVG.'
                  : 'Involute gears, DIN/GOST fasteners, PCB enclosures, 3D print overhang checks, and DXF/SVG drawings.',
            },
          ].map((card, idx) => {
            const Icon = card.icon;
            return (
              <div
                key={idx}
                className="rounded-[12px] bg-[#191816] border border-[var(--border-hairline)] p-6 flex flex-col gap-3"
              >
                <Icon size={20} strokeWidth={1.5} className="text-[var(--accent)]" />
                <h3 className="text-[16px] font-medium">{card.title}</h3>
                <p className="text-[13px] leading-[20px] text-[var(--text-secondary)]">
                  {card.desc}
                </p>
                <div className="pt-2 flex items-center gap-1.5 text-[12px] text-[#4cc38a] mono">
                  <Check size={13} />
                  <span>Included in v0.4.0</span>
                </div>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
};
