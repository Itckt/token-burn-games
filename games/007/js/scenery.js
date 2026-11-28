"use strict";

// Original vector studies, drawn from documented architectural features. These
// are deliberately separate from the measured plan geometry in geography.js.
// Clock Tower: AMO monument 43 (44 m masonry tower + 7 m lightning rod).
// Its ~7 m square frontage is consistent with CSDI Building OBJECTID 250731;
// the rotated ~10 m axis-aligned map bounding box is NOT its facade width.
// YMT Theatre / Red Brick Building: LCSD's venue history and location pages.
// The AAB's building appraisal 185 also documents its two storeys, Chinese
// roof tiles and ridge chimney. Facade proportions remain an illustration.
// Street-plate colour, bilingual order and rounded proportions refer to
// Highways Department drawing H2206D; no building-number ranges are invented.
// HKCC: Home Affairs Department's description of its distinctive sloped form.
// Its dusty-pink colour and surface grid are an illustration palette, not a
// claim to a surveyed material specification or sampled physical colour.
// Space Museum: its own introduction describes the egg-shaped exterior. The
// often-quoted 23 m dimension belongs to the INTERNAL projection dome, so it is
// not used as an exterior-shell measurement here.
// No photograph, tile image, map screenshot or external font is embedded.
var TwistScenery = (function () {
  const SCENES = Object.freeze(["tst", "ymt"]);
  const CLOCK_TOWER = Object.freeze({ bodyMetres: 44, rodMetres: 7,
    pixelsPerMetre: 8, bodyTop: 183, rodTop: 127, base: 535, frontagePixels: 56 });

  function clockHands(minutes) {
    if (!Number.isFinite(minutes)) throw new RangeError("Scene time must be finite minutes.");
    const time = ((minutes % 720) + 720) % 720;
    return { hour: time / 2, minute: (time % 60) * 6 };
  }

  const defs = `
    <defs>
      <linearGradient id="scenery-sky" x2="0" y2="1">
        <stop class="scene-sky-high" offset="0" stop-color="#91acb9"/>
        <stop class="scene-sky-low" offset="1" stop-color="#d4d6c7"/>
      </linearGradient>
      <linearGradient id="scenery-water" x2="0" y2="1">
        <stop class="scene-water-high" offset="0" stop-color="#719b9d"/>
        <stop class="scene-water-low" offset="1" stop-color="#315d6a"/>
      </linearGradient>
      <linearGradient id="scenery-paving" x2="0" y2="1">
        <stop class="scene-paving-high" offset="0" stop-color="#b4b9ae"/>
        <stop class="scene-paving-low" offset="1" stop-color="#687d7c"/>
      </linearGradient>
      <linearGradient id="scenery-reflection" x2="0" y2="1">
        <stop offset="0" stop-color="#d8d6b1" stop-opacity=".45"/>
        <stop offset="1" stop-color="#b7d6d0" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="scenery-focus">
        <stop offset="0" stop-color="#163b41" stop-opacity=".55"/>
        <stop offset=".65" stop-color="#18393d" stop-opacity=".2"/>
        <stop offset="1" stop-color="#17383d" stop-opacity="0"/>
      </radialGradient>
      <pattern id="scenery-brick" width="20" height="12" patternUnits="userSpaceOnUse">
        <rect class="scene-brick" width="20" height="12" fill="#a76750"/>
        <path d="M0 0H20M0 6H20M10 0V6M0 6V12M20 6V12" fill="none" stroke="#d4aa8a" stroke-opacity=".5" stroke-width=".7"/>
      </pattern>
      <pattern id="scenery-stone" width="20" height="16" patternUnits="userSpaceOnUse">
        <rect class="scene-stone" width="20" height="16" fill="#b2b5a7"/>
        <path d="M0 0H20M0 8H20M12 0V8M4 8V16" fill="none" stroke="#6f7973" stroke-opacity=".45" stroke-width=".8"/>
        <path d="M3 3h1M15 5h2M9 11h1M17 13h1" stroke="#edf0dd" stroke-opacity=".4"/>
      </pattern>
      <pattern id="scenery-pink-tiles" width="10" height="8" patternUnits="userSpaceOnUse">
        <rect class="scene-pink-tile" width="10" height="8" fill="#bc9e96"/>
        <path d="M0 0H10M0 0V8" fill="none" stroke="#e3c7b9" stroke-opacity=".55" stroke-width=".8"/>
      </pattern>
      <pattern id="scenery-roof-tiles" width="16" height="10" patternUnits="userSpaceOnUse">
        <rect class="scene-roof" width="16" height="10" fill="#59615c"/>
        <path d="M0 0Q4 5 8 0Q12 5 16 0M0 10Q4 5 8 10Q12 5 16 10" fill="none" stroke="#a5ac98" stroke-opacity=".34" stroke-width=".8"/>
      </pattern>
      <pattern id="scenery-rain-lines" width="126" height="92" patternUnits="userSpaceOnUse">
        <path d="m16 5-7 23m52-5-5 16m45 17-8 25M29 70l-5 17" stroke="#deebdf" stroke-width="1.1" stroke-opacity=".52"/>
      </pattern>
      <pattern id="scenery-shutters" width="6" height="7" patternUnits="userSpaceOnUse">
        <rect width="6" height="7" fill="#41564a"/>
        <path d="M0 2H6M0 5H6" stroke="#98a790" stroke-width="1" stroke-opacity=".65"/>
      </pattern>
    </defs>`;

  const sky = `
    <rect width="1200" height="620" fill="url(#scenery-sky)"/>
    <g class="scene-sun" fill="#f8e8bb"><circle cx="1026" cy="117" r="28"/></g>
    <g class="scene-moon" fill="#d5e0d5"><path d="M1035 88a28 28 0 1 0 13 49a25 25 0 0 1-13-49Z"/></g>
    <g class="scene-clouds" fill="#e9e7d6" opacity=".6">
      <path d="M-20 160c55-39 102-20 133-12c22-42 73-48 110-19c61-7 112 8 155 38H-20Z"/>
      <path d="M804 186c37-27 83-30 112-12c35-34 90-32 121-4c56-10 109 1 177 35H804Z"/>
      <path d="M392 87c28-18 59-20 82-8c27-19 55-14 77 1c29-5 53-1 78 15H392Z" opacity=".55"/>
    </g>
    <g class="scene-stars" fill="#e5e9d7" opacity=".6">
      <circle cx="308" cy="80" r="1.4"/><circle cx="657" cy="111" r="1.2"/>
      <circle cx="906" cy="56" r="1.1"/><circle cx="79" cy="198" r="1.2"/>
      <circle cx="1128" cy="239" r="1.3"/><circle cx="760" cy="63" r="1"/>
    </g>
    <rect class="scene-warmth" width="1200" height="620" fill="#eeb989" fill-opacity=".14" opacity="0"/>`;

  const weather = `
    <g class="scene-wet-sheen" fill="url(#scenery-reflection)">
      <path d="M132 538h87l35 80H95Z"/><path d="M844 542h202l79 78H771Z"/>
    </g>
    <rect class="scene-weather-haze" width="1200" height="620" fill="#acc3be" opacity="0"/>
    <rect class="scene-rain" width="1200" height="620" fill="url(#scenery-rain-lines)" opacity="0"/>
    <ellipse class="scene-focus-veil" cx="603" cy="352" rx="361" ry="276" fill="url(#scenery-focus)"/>`;

  function wrap(id, title, architecture) {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="scene-art scene-${id}" viewBox="0 0 1200 620" preserveAspectRatio="xMidYMax meet" focusable="false" aria-hidden="true">
      <title>${title}</title>${defs}${sky}${architecture}${weather}</svg>`;
  }

  const tst = wrap("tst", "尖沙咀海旁建築參考插畫：鐘樓、香港文化中心同香港太空館", `
    <g class="scene-architecture">
      <path class="scene-distant-ground" d="M0 445H1200V535H0Z" fill="#9cafa1"/>
      <g class="scene-cultural-centre" data-landmark="hkcc">
        <title>香港文化中心：斜面造型；粉色同分格係插畫用色</title>
        <path d="M371 478V428Q488 401 617 333L720 213L746 477Z" fill="url(#scenery-pink-tiles)"/>
        <path d="M720 213L813 258L840 477H746Z" class="scene-pink-shadow" fill="#947f7a"/>
        <path d="M742 478Q827 342 965 267L1116 402V478Z" fill="url(#scenery-pink-tiles)"/>
        <path d="M965 267L1047 299L1142 401L1116 402Z" class="scene-roof-edge" fill="#d1bab0"/>
        <path d="M371 478V460Q553 405 692 280L720 213M746 477Q840 348 965 267" fill="none" stroke="#ead0bf" stroke-opacity=".65" stroke-width="4"/>
        <path d="M371 478H1117V497H371Z" fill="#7b8781"/>
        <path d="M395 478V449M431 478V435M469 478V417M508 478V398M550 478V372" fill="none" class="scene-column" stroke="#dac7b3" stroke-width="9"/>
        <path d="M805 478V429M842 478V383M880 478V350M919 478V317M957 478V294" fill="none" class="scene-column" stroke="#d9c7b6" stroke-width="8"/>
        <path d="M1050 437h58v32h-58Z" class="scene-glazing" fill="#45646b"/>
        <path d="M1065 437v32m14-32v32m14-32v32" stroke="#a6b8ad" stroke-width="2"/>
      </g>
      <g class="scene-space-museum" data-landmark="space-museum">
        <title>香港太空館：蛋形外殼；不以內部球幕直徑代替外部尺寸</title>
        <path d="M938 459C936 400 971 357 1024 357C1076 357 1112 401 1110 459Z" class="scene-dome" fill="#d9d9ca"/>
        <path d="M938 459H1110V480H938Z" class="scene-dome-base" fill="#c0c6b9"/>
        <path d="M951 417H1095M944 436H1106M963 395H1084M983 375H1064M1024 357V459M1001 361Q983 407 987 459M1048 361Q1066 407 1062 459M979 372Q956 408 960 459M1070 372Q1093 408 1089 459" fill="none" stroke="#a3afa7" stroke-width=".8" opacity=".7"/>
        <path d="M969 461h114v19H969Z" class="scene-glazing" fill="#4e666b"/>
        <path d="M986 461v19m22-19v19m22-19v19m22-19v19m22-19v19" stroke="#b2c5bb"/>
      </g>
      <g class="scene-palm" stroke="#566b5b" fill="none" stroke-linecap="round">
        <path d="M305 490q7-53 0-99M1152 501q-4-57 2-97" stroke-width="9"/>
        <path d="M305 392q-38-31-64-13m64 13q-13-43-42-43m42 43q22-43 51-34m-51 34q38-18 59 1M1154 405q-34-29-58-11m58 11q-5-42-31-41m31 41q18-38 43-31m-43 31q31-13 53 4" stroke-width="8"/>
      </g>
      <g class="scene-clock-tower" data-landmark="clock-tower" data-body-height-m="44" data-rod-height-m="7">
        <title>前九廣鐵路鐘樓：44 米塔身、7 米避雷針；紅磚、花崗石及白色線腳</title>
        <path d="M198 301l20 10v224h-20Z" class="scene-brick-shadow" fill="#805448"/>
        <path d="M142 301h56v234h-56Z" fill="url(#scenery-brick)"/>
        <path d="M142 494h56v41h-56Z" fill="url(#scenery-stone)"/>
        <path d="M157 535v-22a13 13 0 0 1 26 0v22Z" class="scene-door" fill="#364c48"/>
        <path d="M155 535v-22a15 15 0 0 1 30 0v22" fill="none" class="scene-trim-stroke" stroke="#dbdac5" stroke-width="4"/>
        <path d="M134 492h71v7h-71ZM135 324h71v8h-71Z" class="scene-trim" fill="#dcd7c0"/>
        <path d="M142 243h56v81h-56Z" fill="url(#scenery-brick)"/>
        <path d="M198 243l20 11v70h-20Z" class="scene-brick-shadow" fill="#805448"/>
        <path d="M134 238h70v8h-70ZM132 231h76v7h-76Z" class="scene-trim" fill="#e3deca"/>
        <path d="M148 205l10-9h24l10 9v26h-44Z" fill="url(#scenery-brick)"/>
        <path d="M148 205q2-19 22-22q20 3 22 22Z" class="scene-dome-roof" fill="#7a8176"/>
        <path d="M145 204h50v4h-50Z" class="scene-trim" fill="#ddd9c3"/>
        <path d="M163 228v-12a7 7 0 0 1 14 0v12Z" class="scene-belfry" fill="#354843"/>
        <path d="M151 211v19m9-20v20m20-20v20m9-19v19" class="scene-trim-stroke" stroke="#e1dcc6" stroke-width="3"/>
        <path d="M145 226q-8-2-9 6m59-6q8-2 9 6" fill="none" class="scene-trim-stroke" stroke="#e1dcc6" stroke-width="4"/>
        <path d="M170 127v56" class="scene-lightning-rod" stroke="#64766e" stroke-width="2.4"/>
        <path d="M164 165h12m-10 8h8" stroke="#64766e" stroke-width="1.5"/>
        <circle class="scene-lamp-light" cx="170" cy="280" r="31" fill="#ffe0a0" fill-opacity=".18" opacity="0"/>
        <g transform="translate(170 280)">
          <circle r="24" class="scene-clock-rim" fill="#dfd9c4"/>
          <circle r="21.2" class="scene-clock-face" fill="#f0ecda" stroke="#778478" stroke-width=".8"/>
          <g class="scene-clock-ticks" stroke="#45514b" stroke-width="1.5">
            <path d="M0-18v3M0 15v3M-18 0h3M15 0h3"/>
            <path d="m9-15.59-1.5 2.6m-16.5 28.58 1.5-2.6M15.59-9l-2.6 1.5m-28.58 16.5 2.6-1.5M15.59 9l-2.6-1.5m-28.58-16.5 2.6 1.5M9 15.59l-1.5-2.6m-16.5-28.58 1.5 2.6"/>
          </g>
          <path id="scene-hour-hand" d="M0 2V-11" transform="rotate(@HOUR@)" stroke="#35463e" stroke-width="2.7" stroke-linecap="round"/>
          <path id="scene-minute-hand" d="M0 3V-17" transform="rotate(@MINUTE@)" stroke="#35463e" stroke-width="1.8" stroke-linecap="round"/>
          <circle r="2.4" fill="#35463e"/>
        </g>
        <path d="M160 380v-20a10 10 0 0 1 20 0v20Zm0 76v-20a10 10 0 0 1 20 0v20Z" class="scene-glazing" fill="#4d6158"/>
        <path d="M157 381h26m-26 76h26" class="scene-trim-stroke" stroke="#c8c7b1" stroke-width="3"/>
        <path d="M131 535h80v6h-80Z" fill="url(#scenery-stone)"/>
      </g>
      <path d="M0 535H1200V563H0Z" fill="url(#scenery-paving)"/>
      <path d="M0 551H1200M67 535l-5 28m97-28 4 28m98-28 8 28m97-28 10 28m97-28 12 28m97-28 14 28m97-28 16 28m97-28 18 28m97-28 20 28m97-28 22 28" stroke="#d0d2bf" stroke-width="1" opacity=".45"/>
      <path d="M0 563H1200V620H0Z" fill="url(#scenery-water)"/>
      <g class="scene-water-ripples" fill="none" stroke="#b4d3c9" stroke-width="2" opacity=".4">
        <path d="M15 585h78m37 13h124m56-14h71m490 11h103m57-15h88m-856 29h92m485 2h141"/>
      </g>
      <g class="scene-street-sign" transform="translate(35 462)">
        <path d="M13 46v89" stroke="#69766d" stroke-width="5"/>
        <rect x="0" y="0" width="185" height="49" rx="3.8" fill="#f6f5eb" stroke="#202824" stroke-width="1.6"/>
        <text class="scene-sign-en" x="92.5" y="19" text-anchor="middle" fill="#202824" font-size="14">Salisbury Road</text>
        <text class="scene-sign-zh" x="92.5" y="39" text-anchor="middle" fill="#202824" font-size="17" letter-spacing="2">梳士巴利道</text>
      </g>
    </g>`);

  const ymt = wrap("ymt", "油麻地窩打老道建築參考插畫：油麻地戲院同紅磚屋", `
    <g class="scene-architecture">
      <path class="scene-distant-ground" d="M0 452H1200V535H0Z" fill="#a9b5a1"/>
      <g class="scene-theatre" data-landmark="ymt-theatre">
        <title>油麻地戲院：中式斜屋頂、荷蘭式山牆、裝飾藝術立面同兩條面具門柱</title>
        <path d="M81 342L174 254L388 318V492H81Z" fill="url(#scenery-roof-tiles)"/>
        <path d="M174 254L221 246L411 308L388 318Z" class="scene-roof-highlight" fill="#7c8574"/>
        <path d="M81 342L174 254L388 318" fill="none" stroke="#b9bda8" stroke-width="5"/>
        <path d="M388 318l23-10v217h-23Z" class="scene-plaster-shadow" fill="#aa9f81"/>
        <path d="M79 347h309v178H79Z" class="scene-theatre-plaster" fill="#d6cbb0"/>
        <path d="M82 351v-30h16v-20q0-17 17-18h10v-19h18v19h10q17 1 17 18v20h17v30Z" class="scene-theatre-plaster" fill="#d6cbb0"/>
        <path d="M278 351v-30h16v-20q0-17 17-18h10v-19h18v19h10q17 1 17 18v20h17v30Z" class="scene-theatre-plaster" fill="#d6cbb0"/>
        <path d="M81 350v-29h17v-20q0-17 17-18h10v-19h18v19h10q17 1 17 18v20h17m91 0h16v-20q0-17 17-18h10v-19h18v19h10q17 1 17 18v20h17v29" fill="none" class="scene-trim-stroke" stroke="#eee5c9" stroke-width="5"/>
        <path d="M79 348h309v10H79Zm0 55h309v9H79Z" class="scene-theatre-trim" fill="#b6aa8b"/>
        <path d="M180 344v-24h105v24" fill="none" class="scene-theatre-trim-stroke" stroke="#b6aa8b" stroke-width="5"/>
        <path d="M191 340v-12h83v12" fill="none" class="scene-theatre-trim-stroke" stroke="#b6aa8b" stroke-width="3"/>
        <rect x="105" y="365" width="255" height="34" rx="1" class="scene-theatre-sign" fill="#c6b592"/>
        <text x="233" y="390" text-anchor="middle" class="scene-theatre-name" fill="#454f43" font-size="23" letter-spacing="8">油麻地戲院</text>
        <text x="233" y="425" text-anchor="middle" class="scene-theatre-en" fill="#626858" font-size="11" letter-spacing="2">YAU MA TEI THEATRE</text>
        <path d="M145 525v-85h175v85" class="scene-door" fill="#354b48"/>
        <path d="M161 525v-73h143v73" class="scene-glazing" fill="#657c73"/>
        <path class="scene-lamp-light" d="M166 444h133l17 84H150Z" fill="#e5cf8d" fill-opacity=".15" opacity="0"/>
        <path d="M180 452v73m35-73v73m35-73v73m35-73v73M161 474h143" stroke="#b3b8a4" stroke-width="3"/>
        <path d="M132 429h24v96h-24Zm178 0h24v96h-24Z" class="scene-pillar" fill="#e7dfc3"/>
        <path d="M129 425h30v7h-30Zm178 0h30v7h-30ZM128 520h32v7h-32Zm178 0h32v7h-32Z" class="scene-theatre-trim" fill="#b5ab91"/>
        <g class="scene-masks" fill="none" stroke="#727665" stroke-width="1.7" stroke-linecap="round">
          <path d="M136 444q8-9 16 0v14q-8 12-16 0Z"/><path d="m139 448 3-1m4 0 3 1m-10 8q5 7 10 0"/>
          <path d="M314 444q8-9 16 0v14q-8 12-16 0Z"/><path d="m317 449 3 1m4 0 3-1m-10 10q5-7 10 0"/>
        </g>
        <path d="M99 455h22v53H99Zm246 0h22v53h-22Z" class="scene-recess" fill="#b5ac91"/>
        <path d="M104 462h12v40h-12Zm246 0h12v40h-12Z" fill="url(#scenery-shutters)"/>
        <path d="M66 527h335v8H66Z" fill="url(#scenery-stone)"/>
      </g>
      <g class="scene-red-brick-house" data-landmark="red-brick-building">
        <title>紅磚屋：紅磚牆、拱形外廊、花崗石山牆壓頂同鑄鐵雨水管</title>
        <g class="scene-ridge-chimney">
          <path d="M1040 219h23v53l-23-6Z" fill="url(#scenery-brick)"/>
          <path d="M1063 219l9-4v54l-9 3Z" class="scene-brick-shadow" fill="#805344"/>
          <path d="M1037 214h28v7h-28Zm28 0 10-4v7l-10 4Z" fill="url(#scenery-stone)"/>
        </g>
        <path d="M843 325L917 254L1150 312V526H843Z" fill="url(#scenery-brick)"/>
        <path d="M917 254l50-18 219 60-36 16Z" fill="url(#scenery-roof-tiles)"/>
        <path d="M1150 312l36-16v230h-36Z" class="scene-brick-shadow" fill="#805344"/>
        <path d="M836 326l81-80 237 62m-317 18 7 8m303-26 11 8" fill="none" class="scene-stone-stroke" stroke="#c0c0a9" stroke-width="8" stroke-linejoin="round"/>
        <path d="M843 335h307v9H843Zm0 89h307v8H843Z" fill="url(#scenery-stone)"/>
        <path d="M844 489h306v37H844Z" fill="url(#scenery-stone)"/>
        <path d="M874 415v-35a24 24 0 0 1 48 0v35Zm78 0v-35a24 24 0 0 1 48 0v35Zm78 0v-35a24 24 0 0 1 48 0v35Z" class="scene-verandah" fill="#4e6155"/>
        <path d="M869 415v-35a29 29 0 0 1 58 0v35m20 0v-35a29 29 0 0 1 58 0v35m20 0v-35a29 29 0 0 1 58 0v35" fill="none" stroke="#bb9b7d" stroke-width="5"/>
        <path d="M883 414v-33a15 15 0 0 1 30 0v33Zm78 0v-33a15 15 0 0 1 30 0v33Zm78 0v-33a15 15 0 0 1 30 0v33Z" fill="url(#scenery-shutters)"/>
        <path d="M869 446h56v79h-56Zm79 0h56v79h-56Zm79 0h56v79h-56Z" class="scene-door" fill="#415448"/>
        <path d="M873 450h48v75h-48Zm79 0h48v75h-48Zm79 0h48v75h-48Z" fill="url(#scenery-shutters)"/>
        <path d="M881 454v69m34-69v69m45-69v69m34-69v69m45-69v69m34-69v69" stroke="#a6ab92" stroke-width="2"/>
        <path d="M1106 344v181" class="scene-iron" stroke="#3d4c43" stroke-width="6"/>
        <path d="M1095 342h22l-4 12h-14Z" class="scene-iron" fill="#3d4c43"/>
        <path d="M1102 412h8m-8 71h8" stroke="#d0b497" stroke-width="2"/>
        <path d="M898 328v-18a19 19 0 0 1 38 0v18Z" class="scene-recess" fill="#76584b"/>
        <path d="M906 328v-16a11 11 0 0 1 22 0v16Z" fill="url(#scenery-shutters)"/>
        <path d="M834 526h354v9H834Z" fill="url(#scenery-stone)"/>
      </g>
      <g class="scene-tree" fill="#617b60" opacity=".8">
        <path d="M749 536v-84" stroke="#687563" stroke-width="10"/>
        <path d="M702 454c-23-39 2-77 34-66c-1-42 56-50 71-15c45-5 64 46 29 65c1 33-38 48-58 22c-22 28-64 21-76-6Z"/>
      </g>
      <path d="M0 535H1200V575H0Z" fill="url(#scenery-paving)"/>
      <path d="M0 550H1200M0 573H1200M47 535l-14 38m103-38-9 38m103-38-4 38m103-38 0 38m103-38 5 38m103-38 9 38m103-38 14 38m103-38 18 38m103-38 23 38m103-38 27 38m103-38 31 38" stroke="#d6d4bd" stroke-width="1" opacity=".5"/>
      <path d="M0 575H1200V620H0Z" class="scene-asphalt" fill="#4f6569"/>
      <path d="M0 580H1200M0 585H1200" class="scene-kerb-lines" fill="none" stroke="#d2bc78" stroke-width="2.5" opacity=".8"/>
      <g class="scene-street-sign" transform="translate(30 462)">
        <path d="M13 46v111" stroke="#69766d" stroke-width="5"/>
        <rect x="0" y="0" width="185" height="49" rx="3.8" fill="#f6f5eb" stroke="#202824" stroke-width="1.6"/>
        <text class="scene-sign-en" x="92.5" y="19" text-anchor="middle" fill="#202824" font-size="14">Waterloo Road</text>
        <text class="scene-sign-zh" x="92.5" y="39" text-anchor="middle" fill="#202824" font-size="17" letter-spacing="2">窩打老道</text>
      </g>
    </g>`);

  const artwork = Object.freeze({ tst, ymt });
  function markup(sceneId, minutes = 720) {
    if (!SCENES.includes(sceneId)) throw new RangeError("Unknown scene.");
    const hands = clockHands(minutes);
    return artwork[sceneId].replace("@HOUR@", String(hands.hour)).replace("@MINUTE@", String(hands.minute));
  }

  return Object.freeze({ SCENES, CLOCK_TOWER, clockHands, markup });
})();

if (typeof module !== "undefined" && module.exports) module.exports = TwistScenery;
