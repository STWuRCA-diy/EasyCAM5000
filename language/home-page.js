/*!
 * @file        language/home-page.js
 * @description Language switch and Polish text of the start page
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * The start page loads neither config.js nor the language packs, so its Polish text lives here,
 * keyed by the English in index.html. Text with no entry stays English. The choice is shared with
 * the apps through the 'cam-language' key; the first-visit rule mirrors
 * LanguageManager.firstVisitLocale.
 */
(function() {
  'use strict';

  const STORAGE_KEY = 'cam-language';
  const LOCALES = ['pl', 'en'];
  const ATTRIBUTES = ['title', 'aria-label', 'alt'];

  const PL = {
    // Header
    'Skip to Main Content': 'Przejdź do treści',
    'EasyCAM5000 Homepage': 'Strona startowa EasyCAM5000',
    'Toggle Navigation Menu': 'Pokaż/ukryj menu',
    'Main Navigation': 'Główne menu',
    'Language': 'Język',
    'Docs': 'Dokumentacja',
    'EasyTrace5000 Docs': 'Dokumentacja EasyTrace5000',
    'EasyShape5000 Docs': 'Dokumentacja EasyShape5000',
    'GitHub Repository (opens in a new tab)': 'Repozytorium GitHub (otwiera się w nowej karcie)',
    'Toggle Theme': 'Przełącz motyw',
    // Tools
    'EasyCAM5000 - Browser-Based CAM Tools for Makers': 'EasyCAM5000 - narzędzia CAM w przeglądarce',
    'Free, open-source manufacturing software that runs entirely in your browser. From PCB isolation routing to 4th-axis woodworking. Zero installations, definitely no accounts or cloud.': 'Darmowe, otwarte oprogramowanie produkcyjne: od frezowania PCB po obróbkę z czwartą osią. Bez kont i bez chmury.',
    'Launch EasyTrace5000 Workspace': 'Otwórz EasyTrace5000',
    'Launch EasyShape5000 Workspace': 'Otwórz EasyShape5000',
    'Launch EasyView5000 Workspace': 'Otwórz EasyView5000',
    'Live': 'Gotowe',
    'Coming Soon': 'Wkrótce',
    'A PCB CAM tool. Converts Gerber, Excellon and SVG into CNC G-code, or into laser-ready SVG/PNG for copper ablation and paste stencils. Client-side replacement for FlatCAM.': 'CAM dla PCB. Zamienia pliki Gerber, Excellon i SVG na G-code dla frezarki CNC albo na SVG/PNG dla lasera.',
    'A CNC router CAM tool for SVG and STL. Profile, pocket, drill and engrave, plus V-carving, 3D relief and 4th-axis rotary with a 3D toolpath view. An Alternative for Easel.': 'CAM dla frezarki CNC z plików SVG i STL: profile, kieszenie, wiercenie, grawerowanie, V-carving, relief 3D i czwarta oś.',
    'A G-code viewer and simulator. Plays a CNC program from any CAM back move by move in 3D, with arcs, canned cycles and rotary moves, and shows the material each tool removes.': 'Podgląd i symulator G-code. Odtwarza program ruch po ruchu w 3D i pokazuje materiał usuwany przez każde narzędzie.',
    'A reverse-engineering tool to get rough geometry back for G-code.': 'Odtwarzanie przybliżonej geometrii z G-code.',
    // EasyTrace5000
    'EasyTrace5000: PCB CAM Tool': 'EasyTrace5000: CAM do płytek PCB',
    'EasyTrace5000 is a free, open-source CAM tool purpose-built for PCB prototyping. It takes the standard fabrication files your EDA software exports - Gerber RS-274X copper layers, Excellon drill files, and SVG outlines - and generates what your machine needs to make the board.': 'EasyTrace5000 to darmowy, otwarty program CAM do prototypów PCB. Wczytuje standardowe pliki produkcyjne z programu do projektowania płytek: warstwy miedzi Gerber RS-274X, wiercenia Excellon i obrysy SVG, a potem tworzy to, czego maszyna potrzebuje do wykonania płytki.',
    'The EasyTrace5000 workspace with a loaded Gerber file and generated isolation toolpaths': 'Okno EasyTrace5000 z wczytanym plikiem Gerber i gotowymi ścieżkami izolacji',
    'EasyTrace5000 with a board loaded and isolation offsets generated': 'EasyTrace5000 z wczytaną płytką i wygenerowaną izolacją',
    'Five operations cover a board start to finish: multi-pass copper isolation, copper clearing, drilling with a per-diameter tool table, board cutout with holding tabs, and solder-paste stencils. You pick the machine per operation, so a single board can have its copper ablated by a laser, its holes and outline milled on a router, and its stencil cut on a drag knife - from one project and one set of files.': 'Pięć operacji prowadzi płytkę od początku do końca: izolacja miedzi w wielu przejściach, usuwanie miedzi, wiercenie z narzędziem dla każdej średnicy, wycinanie z mostkami i szablony do pasty lutowniczej. Maszynę wybierasz dla każdej operacji osobno, więc w jednym projekcie miedź może usunąć laser, otwory i obrys frezarka, a szablon nóż wleczony.',
    'Developed and tested against KiCad and EasyEDA output. Exporting Gerber with Protel file extensions lets drag-and-drop assign each file to the operation that expects it.': 'Program powstał i był testowany na plikach z KiCada i EasyEDA. Jeśli wyeksportujesz Gerbery z rozszerzeniami Protel, po upuszczeniu każdy plik sam trafi do właściwej operacji.',
    'Documentation': 'Dokumentacja',
    'CNC guide': 'Poradnik CNC',
    'Laser guide': 'Poradnik lasera',
    'Accessibility': 'Dostępność',
    // EasyShape5000
    'EasyShape5000: CNC Router CAM Tool': 'EasyShape5000: CAM do frezarki CNC',
    'EasyShape5000 is the router side of the suite. Import SVG artwork or an STL mesh, arrange and transform shapes on a scene graph, assign an operation to each one, and export G-code.': 'EasyShape5000 to część pakietu dla frezarek. Wczytaj rysunek SVG albo model STL, ułóż i przekształć kształty, przypisz każdemu operację i wyeksportuj G-code.',
    'The EasyShape5000 workspace with a loaded scene and generated toolpaths': 'Okno EasyShape5000 z wczytaną sceną i gotowymi ścieżkami',
    'EasyShape5000 with a scene loaded and operations assigned': 'EasyShape5000 z wczytaną sceną i przypisanymi operacjami',
    'Profile cutting with holding tabs, pocket clearing, drilling and centreline engraving handle flat work. V-carving, 3D relief from a mesh and 4th-axis rotary - continuous or indexed 3+1 - handle everything that is not flat, with a 3D view to check the toolpaths before you cut.': 'Do płaskich prac służą profile z mostkami, kieszenie, wiercenie i grawerowanie po linii. Do pozostałych V-carving, relief 3D z modelu i czwarta oś, ciągła albo indeksowana 3+1. Ścieżki sprawdzisz w widoku 3D przed cięciem.',
    'It shares the file parsers, the geometry engine and every post-processor with EasyTrace5000. What differs is the interface and the operation set.': 'Odczyt plików, silnik geometrii i postprocesory są wspólne z EasyTrace5000. Różni się interfejs i zestaw operacji.',
    'Workflow guide': 'Poradnik pracy',
    'Operations': 'Operacje',
    // EasyView5000
    'EasyView5000: G-code Viewer and Simulator': 'EasyView5000: podgląd i symulator G-code',
    "EasyView5000 plays a G-code program back the way a control runs it. Rapids, feeds, arcs and canned cycles are drawn in 3D and timed with the machine's acceleration, the program lines follow the current move, and the stock shows what each tool cuts away, from a block or a rotary blank.": 'EasyView5000 odtwarza program G-code tak, jak wykonuje go sterownik. Przejazdy, ruchy robocze, łuki i cykle stałe są rysowane w 3D w czasie liczonym z przyspieszeniem maszyny, linie programu podążają za bieżącym ruchem, a materiał pokazuje, co usuwa każde narzędzie.',
    'EasyView5000 simulating a 4th axis figure': 'EasyView5000 w trakcie symulacji figury z czwartą osią',
    "It reads programs from any CAM. Programs from EasyTrace5000 and EasyShape5000 carry their tools, stock and rotary setup, so they open ready to simulate; for others, the tools come from the program's comments or the Tool Details table.": 'Czyta programy z dowolnego CAM-u. Programy z EasyTrace5000 i EasyShape5000 zawierają narzędzia, materiał i ustawienia osi obrotowej, więc od razu są gotowe do symulacji. W pozostałych narzędzia pochodzą z komentarzy programu albo z tabeli narzędzi.',
    'Open EasyTrace5000': 'Otwórz EasyTrace5000',
    'Open EasyShape5000': 'Otwórz EasyShape5000',
    'Open EasyView5000': 'Otwórz EasyView5000',
    // Features
    'What Both CAM Apps Give You': 'Co dają obie aplikacje CAM',
    'A staged workflow': 'Praca etapami',
    'Set parameters, generate, look at the result, move on. Each step keeps its own layer you can show, hide and redo on its own - so changing a feed rate never costs you the geometry you already generated.': 'Ustaw parametry, wygeneruj, obejrzyj wynik i idź dalej. Każdy etap ma własną warstwę, którą można pokazać, ukryć i powtórzyć osobno, więc zmiana posuwu nie kasuje gotowej geometrii.',
    'Real arcs in the output': 'Prawdziwe łuki w G-code',
    'Curves are exported as': 'Krzywe są eksportowane jako łuki',
    'and': 'i',
    'arc commands rather than hundreds of tiny line segments. Smaller files, smoother motion, and no stuttering where your machine has to chew through a polygon approximation.': 'zamiast setek krótkich odcinków. Pliki są mniejsze, a ruch płynniejszy i bez szarpania.',
    'Tool changes and length offsets': 'Wymiana i długość narzędzi',
    'Automatic tool changes on posts that support them, with explicit, implicit or probe-based tool length compensation. Drill operations can assign a different bit and tool number to every hole size.': 'Automatyczna wymiana narzędzi tam, gdzie postprocesor ją obsługuje, z kompensacją długości podaną, domyślną albo z sondy. Przy wierceniu każda średnica otworu może mieć własne wiertło i numer narzędzia.',
    '3D and 4th-axis toolpaths': 'Ścieżki 3D i czwarta oś',
    "V-carving with true variable depth, relief surfacing from a mesh with the tool's real tip shape accounted for, and rotary machining in continuous or indexed 3+1 - previewed in 3D before you commit.": 'V-carving ze zmienną głębokością, relief z modelu liczony dla rzeczywistego kształtu końcówki oraz obróbka obrotowa, ciągła albo indeksowana 3+1. Wszystko z podglądem 3D.',
    'Keyboard operable': 'Obsługa z klawiatury',
    'Full keyboard navigation with focus zones, a navigable tree, focus-trapped dialogs and screen-reader announcements. Accessibility target is WCAG 2.1 Level AA.': 'Cały program można obsłużyć z klawiatury, a czytnik ekranu dostaje komunikaty. Celem jest zgodność z WCAG 2.1 na poziomie AA.',
    'Nothing leaves your machine': 'Nic nie opuszcza komputera',
    'Every file you open is processed in browser memory. No upload, no cloud processing, no account. Close the tab and nothing is left anywhere.': 'Każdy otwarty plik jest przetwarzany w pamięci przeglądarki. Bez wysyłania, bez chmury i bez konta.',
    // How it works
    'How They Works': 'Jak to działa',
    'The same three steps in both CAM apps, from design file to machine instructions.': 'Te same trzy kroki w obu aplikacjach CAM, od projektu do instrukcji dla maszyny.',
    '1 - Load and position': '1 - Wczytaj i ustaw',
    'Drop your files in. Set where the machine origin sits and how the work is placed, then configure the machine once: post-processor, clearance heights, feeds and speeds.': 'Upuść pliki. Ustaw punkt zerowy i położenie materiału, a potem raz skonfiguruj maszynę: postprocesor, wysokości bezpieczne, posuwy i obroty.',
    '2 - Set parameters and generate': '2 - Ustaw parametry i wygeneruj',
    "Pick a tool, set the operation's parameters, and generate. Look at what came out on the canvas, adjust, generate again. Nothing you do here is destructive.": 'Wybierz narzędzie, ustaw parametry operacji i wygeneruj. Obejrzyj wynik, popraw i wygeneruj ponownie. Niczego tu nie zepsujesz.',
    '3 - Toolpaths and export': '3 - Ścieżki i eksport',
    'Generate toolpaths, inspect them in 2D or 3D, then order your operations and export - G-code for a router, colour-coded SVG or PNG for a laser or knife.': 'Wygeneruj ścieżki, sprawdź je w 2D albo 3D, ustaw kolejność operacji i wyeksportuj: G-code dla frezarki, kolorowe SVG albo PNG dla lasera lub noża.',
    // Posts and documentation
    'Post-Processors': 'Postprocesory',
    'Twelve dialects ship with the suite, shared by both apps:': 'Pakiet ma dwanaście dialektów, wspólnych dla obu aplikacji:',
    'Each sets its own file extension, arc format and tool-change dialect.': 'Każdy ma własne rozszerzenie pliku, format łuków i sposób wymiany narzędzi.',
    'Documentation home': 'Strona główna dokumentacji',
    'CNC milling guide': 'Poradnik frezowania CNC',
    'Laser processing guide': 'Poradnik obróbki laserem',
    'Parameters': 'Parametry',
    'Accessibility & shortcuts': 'Dostępność i skróty',
    // Before you cut
    'Before You Cut': 'Zanim zaczniesz ciąć',
    'Check the output before you rely on it': 'Sprawdź wynik, zanim mu zaufasz',
    'This is hobbyist software written by one person. The post-processors are in use and working, but "controller X, firmware Y" covers a lot of ground - read the first program a new post produces, or run it in the air, before you put it near material.': 'To hobbystyczne oprogramowanie napisane przez jedną osobę. Postprocesory są używane i działają, ale sterowników i wersji oprogramowania jest bardzo dużo. Pierwszy program z nowego postprocesora przeczytaj albo puść w powietrzu, zanim zbliżysz narzędzie do materiału.',
    'The laser route, toolchanging and 4th axis are in beta stages; check exported files first.': 'Laser, wymiana narzędzi i czwarta oś są w fazie beta, więc najpierw sprawdź wyeksportowane pliki.',
    'Reporting what works on your machine': 'Informacja o tym, co działa na Twojej maszynie,',
    'is the single most useful contribution anyone can make - what works is as useful to hear as what does not.': 'to najcenniejsza pomoc. To, co działa, jest równie ważne jak to, co nie działa.',
    // Open source
    'Open Source': 'Otwarty kod',
    'EasyCAM5000 is licensed under the AGPLv3 and developed in the open by': 'EasyCAM5000 jest na licencji AGPLv3, a otwarcie rozwija go',
    '. The full source, the changelog and the issue tracker are on GitHub. Bug reports with a file attached - and confirmations that a post-processor works on your machine - are worth more than code right now.': '. Cały kod, lista zmian i zgłoszenia są na GitHubie. Zgłoszenia błędów z załączonym plikiem i potwierdzenia, że postprocesor działa na Twojej maszynie, są teraz cenniejsze niż kod.',
    'Repository': 'Repozytorium',
    'Changelog': 'Lista zmian',
    'Report a bug': 'Zgłoś błąd',
    'Discussions': 'Dyskusje',
    // Support
    'Support EasyCAM5000': 'Wesprzyj EasyCAM5000',
    'Support covers development time, hosting, and the test hardware needed to cover more machines directly instead of relying on user reports.': 'Wsparcie pokrywa czas pracy, hosting i sprzęt testowy, dzięki któremu można sprawdzać więcej maszyn bezpośrednio, a nie tylko na podstawie zgłoszeń.',
    'Support on Ko-fi': 'Wesprzyj na Ko-fi',
    "Visit Fab Lab Benfica's Fab Academy Page.": 'Strona Fab Academy w Fab Lab Benfica.',
    'Become a Sponsor': 'Zostań sponsorem',
    'Available Sponsor Slot 2. Contact us about sponsorship.': 'Wolne miejsce dla sponsora 2. Napisz w sprawie sponsoringu.',
    'Available Sponsor Slot 3. Contact us about sponsorship.': 'Wolne miejsce dla sponsora 3. Napisz w sprawie sponsoringu.',
    'Your Logo': 'Twoje logo',
    'Contact us about sponsorship →': 'Napisz w sprawie sponsoringu →',
    'Manufacturers and industry partners get visibility on the welcome screen and throughout the documentation': 'Producenci i partnerzy są widoczni na ekranie powitalnym i w całej dokumentacji',
    // Footer
    'Footer': 'Stopka',
    'Back to Top': 'Do góry',
    'by Eltryus': 'autor: Eltryus'
  };

  const read = () => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null; // Storage blocked
    }
  };
  const save = locale => {
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Storage blocked: the choice lasts for this page load only.
    }
  };

  /** Another language saved by an app shows this page in English, which has no other text. */
  function startLocale() {
    const saved = read();
    if (saved) return saved.split('-')[0] === 'pl' ? 'pl' : 'en';
    let locale = null;
    try {
      // Used before the switch existed, when the program was Polish only
      if (Object.keys(localStorage).some(key => /^easy\w+5000-settings$/.test(key))) locale = 'pl';
    } catch {
      // Storage blocked
    }
    locale ??= (navigator.languages ?? [navigator.language]).map(tag => tag.split('-')[0]).find(tag => LOCALES.includes(tag)) ?? 'en';
    save(locale);
    return locale;
  }

  // The English of every text and attribute, read once before anything is replaced.
  const sources = [];
  function collect() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.data.trim();
      if (!text || node.parentElement.closest('script, style, .language-switch')) continue;
      const [lead] = node.data.match(/^\s*/);
      const [trail] = node.data.match(/\s*$/);
      sources.push({ text: text.replace(/\s+/g, ' '), write: value => { node.data = lead + value + trail; } });
    }
    for (const attribute of ATTRIBUTES) {
      for (const el of document.body.querySelectorAll(`[${attribute}]`)) {
        if (el.dataset.locale) continue;
        sources.push({ text: el.getAttribute(attribute), write: value => el.setAttribute(attribute, value) });
      }
    }
  }

  function show(locale) {
    for (const { text, write } of sources) write(locale === 'pl' && Object.hasOwn(PL, text) ? PL[text] : text);
    document.documentElement.lang = locale;
    for (const button of document.querySelectorAll('.language-switch [data-locale]')) {
      button.setAttribute('aria-pressed', String(button.dataset.locale === locale));
    }
    window.easycamDesktop?.setLanguage?.(locale);
  }

  document.addEventListener('DOMContentLoaded', () => {
    collect();
    for (const button of document.querySelectorAll('.language-switch [data-locale]')) {
      button.addEventListener('click', () => {
        save(button.dataset.locale);
        show(button.dataset.locale);
      });
    }
    show(startLocale());
  });
})();
